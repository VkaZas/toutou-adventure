import type { Rng } from '../core/rng';
import { BLESSINGS } from '../data/blessings';
import { UPGRADES, upgradesFor } from '../data/upgrades';
import { DUOS } from '../data/duos';
import type { BlessingDef, SourceId } from '../data/blessingTypes';

export interface Offer {
  blessing: BlessingDef;
  rarity: 0 | 1 | 2;
  source: SourceId | 'duo' | 'generic';
  /** 该来源尚未结缘：选中将占一个结缘位（UI 画"❤ 新结缘"角标 + 剩 1 位时轻确认） */
  isNewSource: boolean;
  /** 升阶二选一卡（图标镀金，继承基技能稀有度） */
  isUpgrade: boolean;
}

export interface LevelUpRoll {
  offers: Offer[];
  canDecline: boolean;
}

const BASE_BOND_SLOTS = 3;
const MAX_BOND_SLOTS = 4; // 跨部门借调契约（spec §5.7）
const OWNED_WEIGHT = 1.5;
const ATTR_WEIGHT = 1 / 3;
const RARITY_WEIGHTS: [number, number, number] = [0.62, 0.28, 0.1];

/** 全部可授予定义（基技能 + 升阶 + 双重）；护符不在此表 */
const DEF_BY_ID = new Map<string, BlessingDef>(
  [...BLESSINGS, ...UPGRADES, ...DUOS].map((b) => [b.id, b]),
);

// 池枯竭时的安慰选项（GameScene 对这些 id 做特殊处理，不入 owned）
const CONSOLATIONS: BlessingDef[] = [
  { id: 'consolationGold', god: 'generic', kind: 'modifier', nameZh: '小费罐', desc: '立刻获得 25 金币', icon: 'ic_gold', maxLevel: 99, levelValues: Array(99).fill(25), rarityScale: [1, 1, 1], statMods: {} },
  { id: 'consolationHeal', god: 'generic', kind: 'modifier', nameZh: '深呼吸', desc: '回复 30% 生命', icon: 'ic_heal', maxLevel: 99, levelValues: Array(99).fill(0.3), rarityScale: [1, 1, 1], statMods: {} },
  { id: 'consolationMagnet', god: 'generic', kind: 'modifier', nameZh: '磁力钱包', desc: '吸取全场金币', icon: 'ic_magnet', maxLevel: 99, levelValues: Array(99).fill(1), rarityScale: [1, 1, 1], statMods: {} },
];

/**
 * 奖池 v2（spec §5.1/§5.5/§5.6/§5.7）：
 * - 混合出卡：三选一可跨来源；未结缘来源卡带 isNewSource 角标数据
 * - 5 选 3 结缘：结缘满后只出已结缘来源 + 通用 + duo；grantContractSlot() 扩到 4
 * - 升阶保底：技能满 3 级 → 下次 roll 必出两个 upgradeOf 分支（互斥二选一）+ 第三张正常卡
 * - duo 保底：两来源各 ≥2 技能解锁双重祝福，下次 roll 必含（沿用前作 pity 思路）
 * - 初始池 = 非 unlockable 技能；解锁 id 由构造参数 unlockedIds 注入（UnlockRegistry 产出）
 * - hidden 技能除非解锁绝不进池；charm 护符绝不进池（佩戴系统处理）
 * - 婉拒 = 属性小卡，不消耗结缘位；已持有权重 ×1.5、属性卡 ×1/3、满级移出
 */
export class BlessingPool {
  owned = new Map<string, number>(); // id → level
  bondedSources: SourceId[] = [];
  private ownedRarity = new Map<string, 0 | 1 | 2>();
  private bondSlots = BASE_BOND_SLOTS;
  private duoPity: string[] = [];
  private takenDuos = new Set<string>();
  /** 已满 3 级待升阶的基技能 id（保底通道，直至选走一支） */
  private upgradePity: string[] = [];
  /** 已完成升阶抉择的基技能（另一分支永久移出） */
  private upgradedBases = new Set<string>();
  private unlocked: Set<string>;

  constructor(private rng: Rng, unlockedIds: string[] = []) {
    this.unlocked = new Set(unlockedIds);
  }

  get slots(): number {
    return this.bondSlots;
  }

  /** 跨部门借调契约：结缘位 3 → 4 */
  grantContractSlot(): void {
    this.bondSlots = MAX_BOND_SLOTS;
  }

  /** 直接授予（宝箱/契约传奇卡/DFCI/测试） */
  grant(id: string, levels: number): void {
    const def = DEF_BY_ID.get(id);
    if (!def) throw new Error(`unknown blessing ${id}`);
    const cur = this.owned.get(id) ?? 0;
    this.owned.set(id, Math.min(def.maxLevel, cur + levels));
    this.afterAcquire(def);
  }

  take(o: Offer): void {
    const def = o.blessing;
    if (def.id.startsWith('consolation')) return; // 安慰选项不入 owned
    const cur = this.owned.get(def.id) ?? 0;
    this.owned.set(def.id, Math.min(def.maxLevel, cur + 1));
    this.ownedRarity.set(def.id, o.rarity);
    this.afterAcquire(def);
  }

  /** 婉拒整轮：随机一张未满级属性小卡，不消耗结缘位 */
  decline(): Offer {
    const attrs = BLESSINGS.filter(
      (b) =>
        b.god === 'generic' &&
        b.id.startsWith('attr') &&
        this.gateOpen(b) &&
        this.notMaxed(b),
    );
    const pick = attrs.length > 0 ? this.rng.pick(attrs) : CONSOLATIONS[0];
    const offer = this.makeOffer(pick, this.rollRarity(), false);
    this.take(offer);
    return offer;
  }

  rollLevelUp(): LevelUpRoll {
    const offers: Offer[] = [];
    this.refreshDuoUnlocks();

    // 升阶保底通道：两个分支各占一张（互斥二选一），第三张走正常候选
    while (this.upgradePity.length > 0) {
      const baseId = this.upgradePity[0];
      const branches = upgradesFor(baseId).filter((u) => !this.owned.has(u.id));
      if (this.upgradedBases.has(baseId) || branches.length < 2) {
        this.upgradePity.shift(); // 失效条目（已抉择/数据缺分支）
        continue;
      }
      const inherit = this.ownedRarity.get(baseId) ?? 0;
      for (const b of branches) offers.push(this.makeOffer(b, inherit, true));
      break;
    }

    // duo 保底：解锁后必含（升阶占位时顺延到下一轮）
    if (offers.length === 0 && this.duoPity.length > 0) {
      const duo = DEF_BY_ID.get(this.duoPity[0])!;
      offers.push(this.makeOffer(duo, 2, false));
    }

    // 常规候选：跨来源混合加权抽取（不放回）
    const candidates = this.candidates();
    const want = 3 - offers.length;
    for (let i = 0; i < want && candidates.length > 0; i++) {
      const total = candidates.reduce((s, c) => s + c.weight, 0);
      let roll = this.rng.next() * total;
      let idx = 0;
      for (let j = 0; j < candidates.length; j++) {
        roll -= candidates[j].weight;
        if (roll <= 0) {
          idx = j;
          break;
        }
      }
      const picked = candidates.splice(idx, 1)[0];
      const rarity = picked.def.legendary ? 2 : this.rollRarity();
      offers.push(this.makeOffer(picked.def, rarity, false));
    }

    // 池枯竭：安慰选项补齐
    while (offers.length < 3) {
      offers.push(this.makeOffer(CONSOLATIONS[offers.length % CONSOLATIONS.length], 0, false));
    }
    return { offers, canDecline: true };
  }

  reroll(): LevelUpRoll {
    return this.rollLevelUp();
  }

  /** 已解锁但未取走的双重祝福（两来源各 ≥2 条技能） */
  availableDuos(): BlessingDef[] {
    return DUOS.filter((d) => {
      if (!d.duoPair || this.takenDuos.has(d.id) || this.owned.has(d.id)) return false;
      const [a, b] = d.duoPair;
      return this.countSourceBlessings(a) >= 2 && this.countSourceBlessings(b) >= 2;
    });
  }

  countSourceBlessings(source: SourceId): number {
    let n = 0;
    for (const [id] of this.owned) {
      if (DEF_BY_ID.get(id)?.god === source) n++;
    }
    return n;
  }

  // ── internals ──

  private afterAcquire(def: BlessingDef): void {
    if (def.god === 'duo') {
      this.takenDuos.add(def.id);
      this.duoPity = this.duoPity.filter((d) => d !== def.id);
    } else if (def.god !== 'generic' && !this.bondedSources.includes(def.god)) {
      if (this.bondedSources.length < this.bondSlots) this.bondedSources.push(def.god);
    }
    if (def.upgradeOf) {
      // 升阶抉择完成：另一分支永久移出
      this.upgradedBases.add(def.upgradeOf);
      this.upgradePity = this.upgradePity.filter((b) => b !== def.upgradeOf);
    }
    // 基技能满级且有升阶分支 → 进保底通道
    if (
      !def.upgradeOf &&
      (this.owned.get(def.id) ?? 0) >= def.maxLevel &&
      !this.upgradedBases.has(def.id) &&
      upgradesFor(def.id).length === 2 &&
      !this.upgradePity.includes(def.id)
    ) {
      this.upgradePity.push(def.id);
    }
    this.refreshDuoUnlocks();
  }

  private refreshDuoUnlocks(): void {
    for (const d of this.availableDuos()) {
      if (!this.duoPity.includes(d.id)) this.duoPity.push(d.id);
    }
  }

  /** 解锁门控：unlockable/hidden 技能须在 unlockedIds 内 */
  private gateOpen(b: BlessingDef): boolean {
    if (b.unlockable || b.hidden) return this.unlocked.has(b.id);
    return true;
  }

  private notMaxed(b: BlessingDef): boolean {
    return (this.owned.get(b.id) ?? 0) < b.maxLevel;
  }

  private candidates(): { def: BlessingDef; weight: number }[] {
    const bondsFull = this.bondedSources.length >= this.bondSlots;
    const out: { def: BlessingDef; weight: number }[] = [];
    for (const b of BLESSINGS) {
      if (b.charm) continue; // 护符不进池
      if (b.god === 'duo') continue; // duo 只走保底
      if (!this.notMaxed(b)) continue;
      if (!this.gateOpen(b)) continue;
      if (b.god !== 'generic' && bondsFull && !this.bondedSources.includes(b.god)) continue;
      let w = 1;
      if (b.god === 'generic' && b.id.startsWith('attr')) w *= ATTR_WEIGHT; // 属性卡降权
      if (this.owned.has(b.id)) w *= OWNED_WEIGHT; // 已持有加权
      out.push({ def: b, weight: w });
    }
    return out;
  }

  private makeOffer(def: BlessingDef, rarity: 0 | 1 | 2, isUpgrade: boolean): Offer {
    const source = def.god;
    const isNewSource =
      source !== 'duo' && source !== 'generic' && !this.bondedSources.includes(source);
    return { blessing: def, rarity, source, isNewSource, isUpgrade };
  }

  private rollRarity(): 0 | 1 | 2 {
    const r = this.rng.next();
    if (r < RARITY_WEIGHTS[0]) return 0;
    if (r < RARITY_WEIGHTS[0] + RARITY_WEIGHTS[1]) return 1;
    return 2;
  }
}
