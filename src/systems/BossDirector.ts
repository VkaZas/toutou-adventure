import Phaser from 'phaser';
import type { Enemy } from '../entities/Enemy';
import type { GameScene } from '../scenes/GameScene';
import {
  BOSS_BY_ID, BOSS_SOFT_LEASH, BOSS_SPAWN_MULT, BOSS_ESCAPE_LOOT_MULT, BOSS_OVERTIME_SEC, type BossDef,
} from '../data/bosses';
import { RELIC_BY_ID } from '../data/relics';
import { CONTRACTS } from '../data/contracts';
import type { EnemyDef } from '../data/enemies';
import { audio } from './AudioSystem';

type Phase = 'idle' | 'intro' | 'fight';

interface Note {
  sprite: Phaser.GameObjects.Image;
  vx: number;
  vy: number;
  life: number;
}

interface Boomerang {
  sprite: Phaser.GameObjects.Image;
  vx: number;
  vy: number;
  returnAt: number;
  returned: boolean;
  nextHitAt: number;
  life: number;
}

interface Invite {
  sprite: Phaser.GameObjects.Image;
  x: number;
  y: number;
}

/**
 * Boss 导演（spec §7.2，Task 14）：
 * 钟声 → suppress 刷怪 → 立绘登场演出 2s → Boss 战（刷怪 -50%、地标歇业、软圈 900px）
 * → 开战 BOSS_OVERTIME_SEC 未击破"提前下班"（掉落减半；终 Boss 不逃）
 * → 胜后绩效评估表 + 遗物必掉 + 契约卡。
 */
export class BossDirector {
  activeBoss: Enemy | null = null;
  private def: BossDef | null = null;
  private phase: Phase = 'idle';
  private introUntil = 0;
  private nextMoveAt = new Map<string, number>();
  private escapeAt = Infinity;
  /** 小 Dave 成果护盾：累计被抵消的伤害（破盾返还，封顶 maxHp 18%） */
  private blockedAccum = 0;
  private bypassShield = false;
  /** 三连突进状态（just one more thing） */
  private dashesLeft = 0;
  private dashUntil = 0;
  private dashDir = { x: 0, y: 0 };
  private dashTelegraphUntil = 0;
  /** 软圈突进 */
  private leashing = false;
  /** 唠叨光环视觉 */
  private aura: Phaser.GameObjects.Image | null = null;
  /** 破防期间的金色描边光晕（broken 4s，Task 17 演出） */
  private brokenGlow: Phaser.GameObjects.Image | null = null;
  /** 攻击姿态帧交替（frame 2/3） */
  private poseFlip = false;
  private notes: Note[] = [];
  private boomerangs: Boomerang[] = [];
  private invites: Invite[] = [];
  private nextInviteDotAt = 0;
  private surroundAngle = 0;
  private surroundRadius = 420;
  private contactNextAt = 0;
  /** 绩效评估表统计（蠢萌 3 行） */
  private fight = { startedAt: 0, hitsTaken: 0, notesThrown: 0, fakeGold: 0, cones: 0, boomerangs: 0, dashes: 0, invitesCleared: 0 };

  constructor(private game: GameScene) {}

  // ── 钟声入口 ──

  onBell(bossId: string): void {
    const def = BOSS_BY_ID.get(bossId);
    if (!def) return;
    if (this.activeBoss?.active) this.escape(); // 双 Boss 保险（正常由 escapeAt 先触发）
    this.def = def;
    this.phase = 'intro';
    this.introUntil = this.game.gameTime + 2;
    this.game.director.suppress(this.game.gameTime + 3);
    this.game.landmarkSys.setBossLockdown(true);
    this.game.toast('钟声回荡——全城地标拉下卷帘');
    audio.bossRoar();
    this.playIntro(def);
  }

  /** 立绘登场演出 2s（portrait_* 素材，spec §11） */
  private playIntro(def: BossDef): void {
    const g = this.game;
    const dim = g.add.rectangle(640, 360, 1280, 720, 0x000000, 0.5).setScrollFactor(0).setDepth(1390);
    const portrait = g.add.image(-200, 380, def.portrait).setScrollFactor(0).setDepth(1391).setScale(1.4);
    const name = g.add.text(660, 300, `${def.nameZh}`, { fontFamily: 'serif', fontSize: '52px', color: '#e8c86a', stroke: '#000', strokeThickness: 8 })
      .setScrollFactor(0).setDepth(1391);
    const title = g.add.text(660, 370, def.title, { fontFamily: 'serif', fontSize: '24px', color: '#c8b8a0' })
      .setScrollFactor(0).setDepth(1391);
    const intro = g.add.text(660, 430, def.intro, { fontFamily: 'serif', fontSize: '19px', color: '#e0d8c8', wordWrap: { width: 480 } })
      .setScrollFactor(0).setDepth(1391);
    g.tweens.add({ targets: portrait, x: 320, duration: 400, ease: 'Cubic.easeOut' });
    audio.bossIntro(); // 登场低鸣（立绘底衬）
    g.time.delayedCall(2000, () => {
      for (const o of [dim, portrait, name, title, intro]) o.destroy();
    });
  }

  private spawnBoss(): void {
    const def = this.def!;
    const g = this.game;
    const enemyDef: EnemyDef = {
      id: def.id, nameZh: def.nameZh, hp: def.hp, atk: def.atk, speed: def.speed,
      xp: 0, gold: 1, radius: def.radius, flags: def.flags, sprite: def.sprite, goldChance: 1,
    };
    const boss = g.spawnBossEntity(enemyDef, g.player.x, g.player.y - 460);
    if (!boss) return;
    this.activeBoss = boss;
    this.phase = 'fight';
    g.posture.register(boss.id, def.postureMax);
    g.director.setRateMult('boss', BOSS_SPAWN_MULT);
    this.nextMoveAt.clear();
    for (const m of def.moves) {
      if (m.params.interval) this.nextMoveAt.set(m.key, g.gameTime + m.params.interval * 0.6);
    }
    // 提前下班（发布前审查修正）：原“拖过下一钟声”会让弱构筑顶着 150-180s 全城歇业，
    // 钟声接力时地标近乎永久打烊 → 改为开战 90s 未击破即跑路（BOSS_OVERTIME_SEC，掉落减半不变）。
    // 终 Boss 无下一钟声（跑了局就无法结束），保持不逃。
    this.escapeAt = def.id === 'bigBoss' ? Infinity : g.gameTime + BOSS_OVERTIME_SEC;
    this.blockedAccum = 0;
    this.dashesLeft = 0;
    this.surroundAngle = 0;
    this.surroundRadius = 420;
    this.fight = { startedAt: g.gameTime, hitsTaken: 0, notesThrown: 0, fakeGold: 0, cones: 0, boomerangs: 0, dashes: 0, invitesCleared: 0 };
  }

  // ── 伤害挂点 ──

  /** 小 Dave 成果无视护盾：受伤 -60%（破防期间失效），抵消量入返还池 */
  modifyBossDamage(e: Enemy, amount: number): number {
    if (!this.activeBoss || e.id !== this.activeBoss.id || this.def?.id !== 'dave' || this.bypassShield) return amount;
    if (this.game.posture.isStunned(e.id, this.game.gameTime) || this.game.sm.has(e, 'broken')) return amount;
    const shield = this.def.moves.find((m) => m.key === 'achievement_shield');
    const reduction = shield?.params.dmgReduction ?? 0.6;
    this.blockedAccum += amount * reduction;
    return amount * (1 - reduction);
  }

  /** 破防（GameScene addBossPosture 'break' 时回调）：眩晕 + broken + Dave 返还 */
  onPostureBreak(e: Enemy): void {
    const g = this.game;
    g.applyStatusTo(e, 'broken', 1, 1);
    g.incStat('posture_breaks');
    g.engine.emit({ type: 'ON_POSTURE_BREAK', now: g.gameTime, target: e, x: e.x, y: e.y, source: { damageType: 'melee', procDepth: 1 } });
    g.shake(200, 0.008);
    g.toast(`${e.def.nameZh} 破防了！`);
    audio.shatter();
    g.postureBreakFx(); // 韧性条碎裂闪光 + 金色碎片
    // broken 期间 Boss 金色描边光晕（tint 镀金在 GameScene updateEnemies）
    this.brokenGlow?.destroy();
    this.brokenGlow = g.add.image(e.x, e.y, 'glow64')
      .setTint(0xffd54f).setDisplaySize(e.radius * 4.4, e.radius * 4.4)
      .setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.5).setDepth(e.depth - 0.5);
    const glowRef = this.brokenGlow;
    g.time.delayedCall(4000, () => {
      if (this.brokenGlow === glowRef) {
        this.brokenGlow.destroy();
        this.brokenGlow = null;
      }
    });
    // 小 Dave 特化：破盾返还（封顶其最大生命 18%）+ 眩晕（posture 自带 2s）
    if (this.def?.id === 'dave' && this.activeBoss && e.id === this.activeBoss.id) {
      const shield = this.def.moves.find((m) => m.key === 'achievement_shield');
      const cap = e.maxHp * (shield?.params.breakReturnCapPct ?? 0.18);
      const burst = Math.min(this.blockedAccum, cap);
      this.blockedAccum = 0;
      if (burst > 0) {
        // 真实伤害：返还量即封顶量（不吃面板乘区/暴击，否则 18% 封顶失义）
        this.bypassShield = true;
        g.dealTrueDamage(e, burst);
        this.bypassShield = false;
        g.toast(`成果护盾破碎——返还 ${Math.round(burst)} 点憋屈伤害！`);
      }
    }
  }

  noteFakeGold(): void {
    this.fight.fakeGold++;
  }

  // ── 主循环 ──

  update(dt: number, now: number): void {
    if (this.phase === 'intro' && now >= this.introUntil) this.spawnBoss();
    if (this.phase !== 'fight') return;
    const boss = this.activeBoss;
    if (!boss || !boss.active) return;
    const g = this.game;
    const def = this.def!;

    // 提前下班（拖过下一钟声）
    if (now >= this.escapeAt) {
      this.escape();
      return;
    }

    const px = g.player.x;
    const py = g.player.y;
    const dist = Math.hypot(px - boss.x, py - boss.y);
    const stunned = g.posture.isStunned(boss.id, now) || now < boss.stunnedUntil;

    boss.animate(dt, true);
    boss.setDepth(g.relDepth(boss.y));
    boss.setFlipX(px < boss.x);

    if (!stunned) {
      // 软圈：拉开 900px Boss 突进拉近（spec §7.2）
      if (dist > BOSS_SOFT_LEASH) this.leashing = true;
      if (this.leashing) {
        if (dist < 320) {
          this.leashing = false;
        } else {
          const nx = (px - boss.x) / dist;
          const ny = (py - boss.y) / dist;
          boss.x += nx * boss.baseSpeed * 4.5 * dt;
          boss.y += ny * boss.baseSpeed * 4.5 * dt;
        }
      } else {
        this.moveBoss(boss, def, dt, now, px, py, dist);
      }
      this.runMoves(boss, def, dt, now, px, py, dist);
    }

    // 接触伤害（0.8s 节流）
    if (!stunned && dist < boss.radius + 16 && now >= this.contactNextAt) {
      this.contactNextAt = now + 0.8;
      this.hurt(boss.atk, boss);
    }

    this.updateNotes(dt, now);
    this.updateBoomerangs(dt, now, boss);
    this.updateInvites(now);
    if (this.aura) this.aura.setPosition(boss.x, boss.y).setAlpha(0.16 + Math.sin(now * 3) * 0.05);
    if (this.brokenGlow) {
      this.brokenGlow.setPosition(boss.x, boss.y).setDepth(boss.depth - 0.5)
        .setAlpha(0.38 + Math.sin(now * 9) * 0.14); // 金边脉动
    }
  }

  private hurt(amount: number, attacker: Enemy | null): void {
    const before = this.game.hp;
    this.game.hurtPlayer(amount, attacker);
    if (this.game.hp < before) this.fight.hitsTaken++;
  }

  /** 基础移动模式（Joanna 缓慢包围；其余直线贴近） */
  private moveBoss(boss: Enemy, def: BossDef, dt: number, _now: number, px: number, py: number, dist: number): void {
    const surround = def.moves.find((m) => m.key === 'slow_surround');
    if (surround) {
      // 缓慢包围：绕玩家旋转 + 半径收缩
      this.surroundRadius = Math.max(80, Math.min(this.surroundRadius, dist) - (surround.params.closeRate ?? 8) * dt);
      this.surroundAngle += ((surround.params.orbitSpeed ?? 40) / Math.max(120, this.surroundRadius)) * dt * 2;
      const tx = px + Math.cos(this.surroundAngle) * this.surroundRadius;
      const ty = py + Math.sin(this.surroundAngle) * this.surroundRadius;
      const d = Math.hypot(tx - boss.x, ty - boss.y) || 1;
      boss.x += ((tx - boss.x) / d) * boss.baseSpeed * boss.slowMult * 1.6 * dt;
      boss.y += ((ty - boss.y) / d) * boss.baseSpeed * boss.slowMult * 1.6 * dt;
      return;
    }
    // 三连突进优先
    if (this.dashesLeft > 0) {
      const now = this.game.gameTime;
      if (now < this.dashTelegraphUntil) return; // 预警站桩
      if (now < this.dashUntil) {
        boss.x += this.dashDir.x * (this.def?.moves.find((m) => m.key === 'one_more_thing')?.params.dashSpeed ?? 480) * dt;
        boss.y += this.dashDir.y * (this.def?.moves.find((m) => m.key === 'one_more_thing')?.params.dashSpeed ?? 480) * dt;
        return;
      }
      // 下一段
      this.dashesLeft--;
      this.fight.dashes++;
      if (this.dashesLeft > 0) this.telegraphDash(boss, px, py);
      return;
    }
    if (dist > boss.radius + 14) {
      boss.x += ((px - boss.x) / dist) * boss.baseSpeed * boss.slowMult * dt;
      boss.y += ((py - boss.y) / dist) * boss.baseSpeed * boss.slowMult * dt;
    }
  }

  // ── 招式调度（bosses.ts 数据驱动） ──

  private runMoves(boss: Enemy, def: BossDef, _dt: number, now: number, px: number, py: number, dist: number): void {
    const g = this.game;
    for (const m of def.moves) {
      // 持续型
      if (m.key === 'nag_aura') {
        if (!this.aura) {
          this.aura = g.add.image(boss.x, boss.y, 'glow64').setTint(0xffd54f).setScale(((m.params.radius ?? 220) * 2.4) / 64).setAlpha(0.18).setDepth(3);
        }
        if (dist < (m.params.radius ?? 220)) g.applyAuraSlow(now + 0.35);
        continue;
      }
      if (m.key === 'achievement_shield' || m.key === 'slow_surround') continue; // 被动/移动型
      const interval = m.params.interval ?? 6;
      const next = this.nextMoveAt.get(m.key) ?? 0;
      if (now < next) continue;
      this.nextMoveAt.set(m.key, now + interval);

      // 出招瞬间切图集攻击帧（frame 2/3 交替，spec §11）
      this.poseFlip = !this.poseFlip;
      boss.showPose(this.poseFlip ? 2 : 3, 0.55);

      switch (m.key) {
        case 'chat_bubbles': {
          // 闲聊气泡缓速弹
          const count = m.params.count ?? 3;
          for (let i = 0; i < count; i++) {
            const a = Math.atan2(py - boss.y, px - boss.x) + (i - (count - 1) / 2) * 0.35;
            g.spawnHostileBullet(boss.x, boss.y - 30, Math.cos(a) * (m.params.projectileSpeed ?? 90), Math.sin(a) * (m.params.projectileSpeed ?? 90), boss.atk * 0.6, 'chatBubble', 0xffffff, 7, 1.1);
          }
          break;
        }
        case 'sticky_notes': {
          // 需求便签：粘附叠层减速，跑动甩掉
          const count = m.params.count ?? 3;
          this.fight.notesThrown += count;
          for (let i = 0; i < count; i++) {
            const a = Math.atan2(py - boss.y, px - boss.x) + (i - (count - 1) / 2) * 0.22;
            const speed = 220;
            const sprite = g.add.image(boss.x, boss.y - 20, 'stickyNote').setDepth(30);
            this.notes.push({ sprite, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, life: 3 });
          }
          break;
        }
        case 'fake_gold': {
          // 画大饼：假金币微微发绿、不吃磁吸、踩爆变火鸡
          for (let i = 0; i < (m.params.count ?? 5); i++) {
            g.dropCoin(px + g.rng.between(-200, 200), py + g.rng.between(-150, 150), 0, 6, true);
          }
          g.hint('fakegold_cast', '小 Dave 撒了一地大饼……那些发绿的金币不太对劲');
          break;
        }
        case 'review_cone': {
          // 毒舌 review 锥形弹幕（红叉）
          this.fight.cones++;
          const baseA = Math.atan2(py - boss.y, px - boss.x);
          const arc = ((m.params.arcDeg ?? 60) * Math.PI) / 180;
          const n = m.params.projectiles ?? 7;
          const tele = g.add.graphics().setDepth(3);
          tele.fillStyle(0xff3020, 0.16);
          tele.slice(boss.x, boss.y, 300, baseA - arc / 2, baseA + arc / 2, false);
          tele.fillPath();
          g.time.delayedCall(600, () => {
            tele.destroy();
            if (g.ended || !boss.active) return;
            for (let i = 0; i < n; i++) {
              const a = baseA - arc / 2 + (arc * i) / (n - 1);
              g.spawnHostileBullet(boss.x, boss.y, Math.cos(a) * (m.params.projectileSpeed ?? 180), Math.sin(a) * (m.params.projectileSpeed ?? 180), boss.atk * 0.7, 'px', 0xff5252, 5, 5);
            }
          });
          break;
        }
        case 'pasta_boomerang': {
          this.fight.boomerangs++;
          const a = Math.atan2(py - boss.y, px - boss.x);
          const speed = m.params.speed ?? 320;
          const sprite = g.add.image(boss.x, boss.y, 'pastaBoomerang').setDepth(30);
          this.boomerangs.push({
            sprite, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed,
            returnAt: now + (m.params.returnDelay ?? 1.2), returned: false, nextHitAt: 0, life: 5,
          });
          break;
        }
        case 'deadline_mail': {
          // 全屏预警弹幕：成排落下（spec §7.2）
          const rows = m.params.rows ?? 4;
          const cam = g.cameras.main;
          for (let r = 0; r < rows; r++) {
            g.time.delayedCall(r * 500, () => {
              if (g.ended || !boss.active) return;
              const cols = 12;
              const gap1 = g.rng.int(0, cols - 1);
              const gap2 = (gap1 + g.rng.int(2, 5)) % cols;
              // 预警条
              const warn = g.add.rectangle(cam.scrollX + 640, cam.scrollY + 40, 1280, 30, 0xd32f2f, 0.22).setDepth(3);
              g.time.delayedCall((m.params.warnSec ?? 1.2) * 1000, () => {
                warn.destroy();
                if (g.ended || !boss.active) return;
                for (let c = 0; c < cols; c++) {
                  if (c === gap1 || c === gap2) continue;
                  const x = cam.scrollX + 50 + (c * 1280) / cols;
                  g.spawnHostileBullet(x, cam.scrollY - 30, 0, m.params.projectileSpeed ?? 240, boss.atk * 0.8, 'mailBullet', 0xffffff, 5);
                }
              });
            });
          }
          g.toast('📧 DEADLINE 邮件轰炸——找空隙躲！');
          break;
        }
        case 'one_more_thing': {
          this.dashesLeft = m.params.dashes ?? 3;
          g.toast('“Just one more thing——”');
          this.telegraphDash(boss, px, py);
          break;
        }
        case 'push_wave': {
          const radius = m.params.radius ?? 180;
          const ring = g.add.image(boss.x, boss.y, 'ring64').setTint(0xff7043).setScale(0.5).setDepth(35);
          g.tweens.add({ targets: ring, scale: (radius * 2) / 64, alpha: 0, duration: 350, onComplete: () => ring.destroy() });
          if (dist < radius) {
            const d = dist || 1;
            this.game.pushPlayer(((px - boss.x) / d) * (m.params.knockback ?? 260) * 2.4, ((py - boss.y) / d) * (m.params.knockback ?? 260) * 2.4);
            this.hurt(boss.atk * 0.5, boss);
          }
          break;
        }
        case 'meeting_invite': {
          for (let i = 0; i < (m.params.count ?? 3); i++) {
            const x = px + g.rng.between(-220, 220);
            const y = py + g.rng.between(-160, 160);
            const sprite = g.add.image(x, y, 'meetingInvite').setDepth(4);
            this.invites.push({ sprite, x, y });
          }
          g.hint('invite', '会议邀请落地了——踩掉它们，否则持续掉血！');
          break;
        }
      }
    }
  }

  private telegraphDash(boss: Enemy, px: number, py: number): void {
    const g = this.game;
    const d = Math.hypot(px - boss.x, py - boss.y) || 1;
    this.dashDir = { x: (px - boss.x) / d, y: (py - boss.y) / d };
    this.dashTelegraphUntil = g.gameTime + 0.5;
    this.dashUntil = g.gameTime + 0.5 + 0.55;
    const len = 560;
    const angle = Math.atan2(this.dashDir.y, this.dashDir.x);
    const tele = g.add
      .rectangle(boss.x + (this.dashDir.x * len) / 2, boss.y + (this.dashDir.y * len) / 2, len, 50, 0xff3020, 0.22)
      .setRotation(angle)
      .setDepth(3);
    g.time.delayedCall(500, () => tele.destroy());
  }

  // ── 招式实体更新 ──

  private updateNotes(dt: number, now: number): void {
    const g = this.game;
    for (let i = this.notes.length - 1; i >= 0; i--) {
      const n = this.notes[i];
      n.life -= dt;
      n.sprite.x += n.vx * dt;
      n.sprite.y += n.vy * dt;
      const d = Math.hypot(n.sprite.x - g.player.x, n.sprite.y - g.player.y);
      if (d < 18 && !g.dash.isInvuln(now)) {
        g.addStickyNote();
        g.toast('被需求便签糊了一脸（跑动可以甩掉）');
        n.life = 0;
      }
      if (n.life <= 0) {
        n.sprite.destroy();
        this.notes.splice(i, 1);
      }
    }
  }

  private updateBoomerangs(dt: number, now: number, boss: Enemy): void {
    const g = this.game;
    for (let i = this.boomerangs.length - 1; i >= 0; i--) {
      const b = this.boomerangs[i];
      b.life -= dt;
      b.sprite.angle += 720 * dt;
      if (!b.returned && now >= b.returnAt) {
        b.returned = true;
      }
      if (b.returned) {
        // 折返回 Boss
        const dx = boss.x - b.sprite.x;
        const dy = boss.y - b.sprite.y;
        const d = Math.hypot(dx, dy) || 1;
        const speed = Math.hypot(b.vx, b.vy);
        b.vx = (dx / d) * speed;
        b.vy = (dy / d) * speed;
        if (d < 30) b.life = 0;
      }
      b.sprite.x += b.vx * dt;
      b.sprite.y += b.vy * dt;
      const pd = Math.hypot(b.sprite.x - g.player.x, b.sprite.y - g.player.y);
      if (pd < 20 && now >= b.nextHitAt && !g.dash.isInvuln(now)) {
        b.nextHitAt = now + 1;
        this.hurt(boss.atk * 0.8, boss);
      }
      if (b.life <= 0) {
        b.sprite.destroy();
        this.boomerangs.splice(i, 1);
      }
    }
  }

  private updateInvites(now: number): void {
    const g = this.game;
    for (let i = this.invites.length - 1; i >= 0; i--) {
      const inv = this.invites[i];
      if (Math.hypot(inv.x - g.player.x, inv.y - g.player.y) < 32) {
        // 踩掉
        this.fight.invitesCleared++;
        const pop = g.add.image(inv.x, inv.y, 'glow64').setTint(0xa5d6a7).setScale(0.8).setDepth(40);
        g.tweens.add({ targets: pop, alpha: 0, scale: 0.2, duration: 250, onComplete: () => pop.destroy() });
        inv.sprite.destroy();
        this.invites.splice(i, 1);
      }
    }
    // 挂着未处理的邀请 → 持续掉血
    if (this.invites.length > 0 && now >= this.nextInviteDotAt) {
      this.nextInviteDotAt = now + 1;
      const dot = this.def?.moves.find((m) => m.key === 'meeting_invite')?.params.dotPerSec ?? 6;
      this.game.bleedPlayer(dot);
    }
  }

  // ── 结束路径 ──

  /** 提前下班跑路：掉落减半、无遗物无契约（spec §7.2） */
  private escape(): void {
    const boss = this.activeBoss;
    const g = this.game;
    if (boss?.active) {
      g.toast(`${boss.def.nameZh} 看了眼表：“哎呀，我先下班了。”（掉落减半）`);
      const gold = Math.round(60 * BOSS_ESCAPE_LOOT_MULT);
      for (let i = 0; i < 6; i++) {
        g.dropCoin(boss.x + g.rng.between(-40, 40), boss.y + g.rng.between(-30, 30), 1, Math.round(gold / 6));
      }
      g.releaseEnemy(boss);
    }
    this.cleanupFight();
  }

  /** 击破：绩效评估表 + 遗物必掉 + 契约卡（终 Boss → 胜利） */
  onBossKilled(e: Enemy, x: number, y: number): void {
    if (!this.activeBoss || e.id !== this.activeBoss.id || !this.def) return;
    const g = this.game;
    const def = this.def;
    g.bossesDefeated.push(def.nameZh);
    if (def.id === 'dave') g.incStat('boss_dave_kills');

    // 金币喷泉
    for (let i = 0; i < 12; i++) {
      g.dropCoin(x + g.rng.between(-70, 70), y + g.rng.between(-50, 50), 2, 10);
    }
    // 遗物必掉（嘲讽掉落者）
    const relic = RELIC_BY_ID.get(def.relicId);
    if (relic) g.landmarks.spawnRelicDrop(relic, x, y - 20);

    this.showEvalSheet(def);
    this.cleanupFight();

    if (def.id === 'bigBoss') {
      g.time.delayedCall(1800, () => g.victory());
      return;
    }
    // 契约卡（可拒绝，spec §5.7）
    const pool = CONTRACTS.filter((c) => !g.signedContracts.includes(c.id));
    if (pool.length > 0 && !g.isOverlayPending) {
      const contract = pool[Math.floor(g.rng.next() * pool.length)];
      g.time.delayedCall(2600, () => {
        if (g.ended || g.isOverlayPending) return;
        g.pauseGame('contract');
        g.scene.launch('Contract', { game: g, contract });
      });
    }
  }

  /** 恶搞绩效评估表（3 行蠢萌统计，{n} 填充） */
  private showEvalSheet(def: BossDef): void {
    const g = this.game;
    const dur = Math.round(g.gameTime - this.fight.startedAt);
    const fillers: Record<string, number[]> = {
      joanna: [dur, this.fight.hitsTaken, 0],
      dave: [this.fight.notesThrown, this.fight.fakeGold, 0],
      giuseppe: [this.fight.cones, this.fight.boomerangs, 0],
      bigBoss: [this.fight.dashes, this.fight.invitesCleared, 0],
    };
    const nums = fillers[def.id] ?? [dur, 0, 0];
    const lines = def.evalLines.map((l, i) => l.replace('{n}', `${nums[i] ?? 0}`));
    const panel = g.add.rectangle(640, 360, 660, 220, 0x14141c, 0.94).setScrollFactor(0).setDepth(1395).setStrokeStyle(2, 0xe8c86a);
    const title = g.add.text(640, 282, `—— ${def.nameZh} 战后绩效评估表 ——`, { fontFamily: 'serif', fontSize: '22px', color: '#e8c86a' })
      .setOrigin(0.5).setScrollFactor(0).setDepth(1396);
    const body = g.add.text(640, 370, lines.join('\n'), { fontFamily: 'serif', fontSize: '18px', color: '#e0d8c8', align: 'center', lineSpacing: 10 })
      .setOrigin(0.5).setScrollFactor(0).setDepth(1396);
    g.time.delayedCall(3400, () => {
      for (const o of [panel, title, body]) o.destroy();
    });
  }

  private cleanupFight(): void {
    this.phase = 'idle';
    this.activeBoss = null;
    this.def = null;
    this.escapeAt = Infinity;
    this.game.landmarkSys.setBossLockdown(false);
    this.game.director.setRateMult('boss', 1);
    this.aura?.destroy();
    this.aura = null;
    this.brokenGlow?.destroy();
    this.brokenGlow = null;
    for (const n of this.notes) n.sprite.destroy();
    this.notes = [];
    for (const b of this.boomerangs) b.sprite.destroy();
    this.boomerangs = [];
    for (const inv of this.invites) inv.sprite.destroy();
    this.invites = [];
    this.dashesLeft = 0;
    this.leashing = false;
  }

  shiftOrigin(dx: number, dy: number): void {
    if (this.aura) {
      this.aura.x += dx;
      this.aura.y += dy;
    }
    if (this.brokenGlow) {
      this.brokenGlow.x += dx;
      this.brokenGlow.y += dy;
    }
    for (const n of this.notes) {
      n.sprite.x += dx;
      n.sprite.y += dy;
    }
    for (const b of this.boomerangs) {
      b.sprite.x += dx;
      b.sprite.y += dy;
    }
    for (const inv of this.invites) {
      inv.x += dx;
      inv.y += dy;
      inv.sprite.x += dx;
      inv.sprite.y += dy;
    }
  }
}
