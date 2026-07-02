import Phaser from 'phaser';
import type { EnemyDef, AffixDef } from '../data/enemies';
import { ELITE_SIZE_MULT } from '../data/enemies';
import type { StatusHost, EnemyFlags } from '../systems/StatusManager';

let nextEntityId = 1;

/**
 * 敌人（无 Arcade 物理：移动/碰撞全走手动 + 空间哈希）。
 * 对象池复用；每次激活分配新 id + killTweensOf，避免状态黑板/tween 串档（前作审查坑）。
 */
export class Enemy extends Phaser.GameObjects.Sprite implements StatusHost {
  id = 0;
  def!: EnemyDef;
  hp = 1;
  maxHp = 1;
  atk = 1;
  baseSpeed = 10;
  isElite = false;
  isBoss = false;
  flags: EnemyFlags = {};
  /** 词缀精英（spec §7.1）；null = 普通 */
  affix: AffixDef | null = null;
  /** 冰缓/湿滑速度系数（每帧由 GameScene 刷新） */
  slowMult = 1;
  /** 击退速度分量 */
  kbX = 0;
  kbY = 0;
  /** 远程敌人下次开火 */
  nextShot = 0;
  /** 眩晕到期（护盾词缀破盾/Boss 破防） */
  stunnedUntil = 0;
  /** 成果护盾词缀：首击抵消 */
  shieldUp = false;
  /** 磁力词缀/海鸥：吸走的金币总额（死亡全吐） */
  goldHeld = 0;
  /** 被吸走金币附带的经验（一并吐出） */
  xpHeld = 0;
  /** 海鸥：是否已叼到金币在逃逸 */
  fleeing = false;
  /** 尾迹类（大便人/臭臭词缀）下次落点 */
  nextTrailAt = 0;
  /** 环绕体/光环/接触对该敌人的下次可命中时间 */
  contactCooldowns = new Map<string, number>();
  /** 基础 tint（词缀色等），受击闪白后恢复到它而非 clearTint */
  baseTint = 0xffffff;

  private animTimer = 0;
  private frameIdx = 0;
  /** 攻击姿态帧剩余时长（Boss 图集 frame 2/3，Task 17）：>0 时冻结走路循环 */
  private poseTimer = 0;

  activate(def: EnemyDef, x: number, y: number, hpMult: number, atkMult: number, affix: AffixDef | null): void {
    this.scene.tweens.killTweensOf(this); // 池复用：清掉上一任身上的 tween（淡出/消散）
    this.id = nextEntityId++;
    this.def = def;
    this.affix = affix;
    this.isElite = affix !== null;
    this.isBoss = def.id.startsWith('boss_');
    const affixHp = affix?.hpMult ?? 1;
    this.maxHp = Math.max(1, Math.round(def.hp * hpMult * affixHp));
    this.hp = this.maxHp;
    this.atk = Math.max(1, Math.round(def.atk * atkMult));
    this.baseSpeed = def.speed * (affix?.speedMult ?? 1);
    this.flags = def.flags;
    this.slowMult = 1;
    this.kbX = 0;
    this.kbY = 0;
    this.nextShot = 0;
    this.stunnedUntil = 0;
    this.shieldUp = affix?.behavior === 'first_hit_shield';
    this.goldHeld = 0;
    this.xpHeld = 0;
    this.fleeing = false;
    this.nextTrailAt = 0;
    this.contactCooldowns.clear();
    this.baseTint = affix?.tint ?? 0xffffff;
    this.setTexture(def.sprite, 0);
    this.setPosition(x, y);
    this.setActive(true).setVisible(true);
    this.setAlpha(1).setScale(this.isElite ? ELITE_SIZE_MULT : 1);
    this.restoreTint();
    this.setDepth(10);
    this.frameIdx = 0;
    this.animTimer = 0;
    this.poseTimer = 0;
  }

  /** Boss 专用激活（bosses.ts 定义 → 临时 EnemyDef 由 BossDirector 构造） */
  activateBoss(def: EnemyDef, x: number, y: number, scale: number): void {
    this.activate(def, x, y, 1, 1, null);
    this.isBoss = true;
    this.setScale(scale);
  }

  /** 恢复基础外观（受击闪白结束时调用） */
  restoreTint(): void {
    if (this.baseTint === 0xffffff) this.clearTint();
    else this.setTint(this.baseTint);
  }

  /** 出招瞬间切攻击姿态帧（Boss 图集 4 帧：0/1 走路、2/3 出招，spec §11）；帧不够时忽略 */
  showPose(frame: number, dur = 0.5): void {
    if (frame >= this.texture.frameTotal - 1) return; // __BASE 占一帧
    this.poseTimer = dur;
    this.setFrame(frame);
  }

  /** 简易两帧动画 + 走路节奏 */
  animate(dt: number, moving: boolean): void {
    if (this.poseTimer > 0) {
      this.poseTimer -= dt; // 姿态帧定格期间不走循环
      return;
    }
    this.animTimer += dt;
    const speed = moving ? 0.22 : 0.4;
    if (this.animTimer >= speed) {
      this.animTimer = 0;
      const frames = this.texture.frameTotal - 1; // __BASE 占一帧
      if (frames >= 2) {
        this.frameIdx = 1 - this.frameIdx;
        this.setFrame(this.frameIdx);
      }
    }
  }

  get radius(): number {
    return this.def.radius * (this.isElite ? ELITE_SIZE_MULT : 1);
  }
}
