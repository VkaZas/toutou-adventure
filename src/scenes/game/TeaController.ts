import type Phaser from 'phaser';
import type { GameScene } from '../GameScene';
import { audio } from '../../systems/AudioSystem';
import { TEA_SHOPS, PURCHASE_CD, TAKEOUT_MULT, LOYALTY_NTH_FREE, type TeaItem } from '../../data/teaMenus';
import { CHARM_BY_ID } from '../../data/charms';
import type { ExtraMods } from './PlayerStats';

interface ActiveBuff {
  key: string;
  value: number;
  until: number;
  nameZh: string;
  visual: string;
}

/** 外观状态键 → 玩家 tint（spec §4：喝了什么看得见） */
const VISUAL_TINTS: Record<string, number> = {
  boba_particles: 0xd7a86e,
  cream_mustache: 0xfff3e0,
  purple_tint: 0xce93d8,
  mango_ring: 0xffcc80,
  cocoa_smudge: 0xa1887f,
  panda_ears: 0xe0e0e0,
  fruit_sparkle: 0xa5d6a7,
  green_glow: 0x81c784,
  gold_steam: 0xffe082,
  jade_glow: 0x80cbc4,
  curtain_shimmer: 0xffd54f,
  tiger_stripes: 0xbf8f5a,
  wind_lines: 0xb0bec5,
  paw_stamp: 0xffab91,
  stance_dust: 0xbcaaa4,
  palm_flash: 0xffcc80,
  panda_hug: 0x90a4ae,
  coffee_jitter: 0xa1887f,
  sugar_dust: 0xf8bbd0,
};

/**
 * 奶茶 buff 通道（spec §4）：同类不叠加只刷新时长；外带位 Q 键；全局购买 CD 45s；
 * 外观状态（tint + 光圈）一眼可读。价格修正（契约通胀/波霸猪猪）统一走 price()。
 */
export class TeaController {
  private buffs = new Map<string, ActiveBuff>();
  private takeout: TeaItem | null = null;
  private lastPurchaseAt = -Infinity;
  /** 咖啡券遗物：购买 CD -15s */
  purchaseCdReduce = 0;
  /** 集点卡：shopId → 已购杯数（第 3 杯免费送招牌进外带位） */
  stamps = new Map<string, number>();
  private glow: Phaser.GameObjects.Image;
  private nextRegenAt = 0;

  constructor(private game: GameScene) {
    this.glow = game.add.image(0, 0, 'glow64').setVisible(false).setAlpha(0.35).setScale(2.2).setDepth(19);
  }

  // ── 购买 CD ──

  purchaseCd(): number {
    return Math.max(10, PURCHASE_CD - this.purchaseCdReduce);
  }

  canPurchase(now: number): boolean {
    return now - this.lastPurchaseAt >= this.purchaseCd();
  }

  purchaseCdRemaining(now: number): number {
    return Math.max(0, this.purchaseCd() - (now - this.lastPurchaseAt));
  }

  notePurchase(now: number): void {
    this.lastPurchaseAt = now;
  }

  /** 价格（契约通胀 ×1.5 / 波霸猪猪 9 折 / 店内事件折扣） */
  price(item: TeaItem, takeout: boolean, eventDiscountPct = 0): number {
    let p = item.price * (takeout ? TAKEOUT_MULT : 1);
    p *= this.game.contractMods.teaPriceMult;
    if (this.game.charmEquipped === 'bobaPig') p *= 1 - (CHARM_BY_ID.get('bobaPig')!.passive.value ?? 0.1);
    p *= 1 - eventDiscountPct;
    return Math.round(p);
  }

  // ── buff 应用 ──

  applyBuff(item: TeaItem, durBonusPct = 0): void {
    const now = this.game.gameTime;
    const b = item.buff;
    // 即时型
    if (b.key === 'healPct') {
      this.game.healPlayer(this.game.stats.maxHp * b.value);
      this.game.toast(`${item.nameZh} —— 回复了 ${Math.round(b.value * 100)}% 生命`);
      return;
    }
    if (b.key === 'shield') {
      this.game.addShield(b.value);
    }
    if (b.key === 'shieldRegen') {
      this.game.addShield(b.value);
    }
    // 时长：冰镇奶茶 duo + 暴雪热饮 + 店内事件加料
    const fx = this.game.weather.effects();
    const dur = b.duration * (1 + this.game.stats.teaBuffDurPct + (fx.hotDrinkDurPct ?? 0) + durBonusPct);
    if (dur <= 0) return;
    // 同类不叠加只刷新时长（spec §4）
    this.buffs.set(b.key, { key: b.key, value: b.value, until: now + dur, nameZh: item.nameZh, visual: b.visual });
    this.game.refreshStats();
    this.refreshVisual();
  }

  /** 外带位（Q 键，spec §4 双层决策） */
  storeTakeout(item: TeaItem): boolean {
    if (this.takeout) return false;
    this.takeout = item;
    return true;
  }

  get takeoutItem(): TeaItem | null {
    return this.takeout;
  }

  useTakeout(): void {
    if (!this.takeout || this.game.ended) return;
    const item = this.takeout;
    this.takeout = null;
    audio.sipBoba();
    this.applyBuff(item);
    this.game.toast(`外带的 ${item.nameZh} —— 咕咚咕咚`);
  }

  /** 集点：第 N 杯免费送招牌默认进外带位；返回赠品名（无则 null） */
  addStamp(shopId: string, extra = 0): string | null {
    const n = (this.stamps.get(shopId) ?? 0) + 1 + extra;
    this.stamps.set(shopId, n);
    if (n % LOYALTY_NTH_FREE !== 0) return null;
    const shop = TEA_SHOPS.find((s) => s.id === shopId);
    const signature = shop?.menu.find((m) => m.signature) ?? shop?.menu[0];
    if (!signature) return null;
    if (!this.takeout) {
      this.takeout = signature;
      return signature.nameZh;
    }
    this.applyBuff(signature); // 杯位满：直接喝
    return signature.nameZh;
  }

  /** 冰箱家具/爱心便当：随机一杯 */
  grantRandomTakeout(label: string): void {
    const item = this.randomItem();
    if (this.storeTakeout(item)) this.game.toast(`${label}：外带位存入 ${item.nameZh}`);
  }

  applyRandomBuff(label: string): void {
    const item = this.randomItem();
    this.game.toast(`${label}：${item.nameZh}`);
    this.applyBuff(item);
  }

  private randomItem(): TeaItem {
    const shop = this.game.rng.pick(TEA_SHOPS.filter((s) => s.id !== 'dunkin'));
    return this.game.rng.pick(shop.menu);
  }

  // ── 每帧 ──

  update(now: number): void {
    let expired = false;
    for (const [key, b] of this.buffs) {
      if (now >= b.until) {
        this.buffs.delete(key);
        expired = true;
      }
    }
    if (expired) {
      this.game.refreshStats();
      this.refreshVisual();
    }
    // 回血类 tick
    if (now >= this.nextRegenAt) {
      this.nextRegenAt = now + 1;
      const regen = this.buffs.get('regen')?.value ?? 0;
      const shieldRegen = this.buffs.get('shieldRegen') ? 1 : 0;
      if (regen + shieldRegen > 0) this.game.healPlayer(regen + shieldRegen);
    }
    if (this.glow.visible) {
      this.glow.setPosition(this.game.player.x, this.game.player.y + 8);
    }
  }

  /** stats 临时层（computeStats extras） */
  statExtras(): ExtraMods[] {
    const out: ExtraMods[] = [];
    for (const b of this.buffs.values()) {
      switch (b.key) {
        case 'atkPct': out.push({ atkPct: b.value }); break;
        case 'moveSpeedPct': out.push({ moveSpeedPct: b.value }); break;
        case 'critChance': out.push({ critChance: b.value }); break;
        case 'pickupPct': out.push({ pickupPct: b.value }); break;
        case 'cooldownPct': out.push({ cooldownPct: b.value }); break;
        case 'maxHpPct': out.push({ maxHpPct: b.value }); break;
        case 'allStatsPct': out.push({ allStatsPct: b.value }); break;
        case 'critPack': out.push({ critChance: b.value, critMult: 0.3 }); break;
        case 'damageTakenPct': out.push({ damageTakenMult: 1 + b.value }); break;
        case 'atkSpeedPct': out.push({ cooldownPct: b.value }); break;
        case 'goldPct': out.push({ goldPct: b.value }); break;
      }
    }
    return out;
  }

  private refreshVisual(): void {
    const latest = [...this.buffs.values()].pop();
    if (!latest) {
      this.glow.setVisible(false);
      this.game.player.clearTint();
      return;
    }
    const tint = VISUAL_TINTS[latest.visual] ?? 0xfff3e0;
    this.glow.setVisible(true).setTint(tint);
    this.game.player.setTint(tint | 0x404040);
  }

  hudLine(now = this.game.gameTime): string {
    const parts: string[] = [];
    for (const b of this.buffs.values()) {
      parts.push(`${b.nameZh} ${Math.ceil(b.until - now)}s`);
    }
    if (this.takeout) parts.push(`外带[Q]: ${this.takeout.nameZh}`);
    return parts.join('  ');
  }
}
