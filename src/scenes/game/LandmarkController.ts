import type Phaser from 'phaser';
import type { ChunkSpec } from '../../systems/ChunkMap';
import { CompassMinimap } from '../../systems/CompassMinimap';
import { LANDMARK_BY_ID } from '../../data/landmarks';
import { TEA_SHOP_BY_ID } from '../../data/teaMenus';
import { LETTERS, type LetterDef } from '../../data/letters';
import { BLESSINGS } from '../../data/blessings';
import { CHARM_BY_ID } from '../../data/charms';
import type { RelicDef } from '../../data/relics';
import { saveStore } from '../../meta/save';
import type { GameScene } from '../GameScene';
import type { Enemy } from '../../entities/Enemy';

interface LandmarkEntity {
  uid: string;
  type: string;
  brand?: string;
  x: number;
  y: number;
  chunkKey: string;
  sprite: Phaser.GameObjects.Image;
  label: Phaser.GameObjects.Text;
  shutter: Phaser.GameObjects.Image;
  lamp: Phaser.GameObjects.Image | null;
  armed: boolean;
  discovered: boolean;
}

interface Pickup {
  kind: 'relic' | 'pig';
  relic?: RelicDef;
  pigId?: string;
  sprite: Phaser.GameObjects.Image;
}

const DISCOVER_RANGE = 480;
const INTERACT_RANGE = 72;
const REARM_RANGE = 130;

/**
 * 地标实体控制器（Task 13）：chunk 生成时按 LandmarkSpec 放置门面素材，
 * 交互光圈/打烊卷帘/夜间灯牌/罗盘小地图/全部地标交互 + 遗物/猪玩具拾取物。
 */
export class LandmarkController {
  private entities = new Map<string, LandmarkEntity>();
  private pickups: Pickup[] = [];
  private minimap: CompassMinimap;
  private nightFactor = 0;
  private baseballUntil = 0;
  private nextBaseballAt = 0;
  private swanSprite: Phaser.GameObjects.Image | null = null;
  private swanUntil = 0;
  private letterOpen = false;

  constructor(private game: GameScene) {
    this.minimap = new CompassMinimap(game);
  }

  // ── chunk 挂点 ──

  spawnLandmark(spec: ChunkSpec, baseX: number, baseY: number): void {
    const lm = spec.landmark!;
    if (this.entities.has(lm.uid)) return;
    const x = baseX + lm.x;
    const y = baseY + lm.y;
    const tex = this.facadeTexture(lm.type, lm.brand);
    const sprite = this.game.add.image(x, y, tex).setDepth(this.game.relDepth(y));
    const def = LANDMARK_BY_ID.get(lm.type);
    const name = lm.type === 'teashop' ? TEA_SHOP_BY_ID.get(lm.brand!)?.nameZh ?? '奶茶店' : def?.nameZh ?? lm.type;
    const label = this.game.add
      .text(x, y - sprite.height / 2 - 12, name, { fontFamily: 'serif', fontSize: '13px', color: '#e8d8a0', stroke: '#000', strokeThickness: 3 })
      .setOrigin(0.5)
      .setDepth(700);
    const shutter = this.game.add.image(x, y + sprite.height * 0.18, 'shutter')
      .setDisplaySize(sprite.width * 0.9, sprite.height * 0.62)
      .setVisible(false)
      .setDepth(701);
    const isTea = lm.type === 'teashop' || lm.type === 'dunkin';
    const lamp = isTea
      ? this.game.add.image(x, y - sprite.height * 0.3, 'glow64').setTint(0xffd54a).setScale(3).setAlpha(0).setBlendMode(1)
      : null;
    // 特殊日期邮筒发光（spec §8.4）
    if (lm.type === 'mailbox' && this.hasDateLetterToday()) {
      sprite.setTint(0xfff59d);
    }
    this.entities.set(lm.uid, {
      uid: lm.uid, type: lm.type, brand: lm.brand, x, y, chunkKey: spec.key,
      sprite, label, shutter, lamp, armed: true, discovered: false,
    });
  }

  private facadeTexture(type: string, brand?: string): string {
    if (type === 'teashop') return TEA_SHOP_BY_ID.get(brand ?? '')?.facade ?? 'shop_heytea';
    if (type === 'dunkin') return 'shop_dunkin';
    return LANDMARK_BY_ID.get(type)?.sprite ?? 'lm_mailbox';
  }

  despawnChunk(key: string): void {
    for (const [uid, e] of this.entities) {
      if (e.chunkKey !== key) continue;
      e.sprite.destroy();
      e.label.destroy();
      e.shutter.destroy();
      e.lamp?.destroy();
      this.entities.delete(uid);
    }
  }

  shiftOrigin(dx: number, dy: number): void {
    for (const e of this.entities.values()) {
      e.x += dx;
      e.y += dy;
      e.sprite.x += dx;
      e.sprite.y += dy;
      e.label.x += dx;
      e.label.y += dy;
      e.shutter.x += dx;
      e.shutter.y += dy;
      if (e.lamp) {
        e.lamp.x += dx;
        e.lamp.y += dy;
      }
    }
    for (const p of this.pickups) {
      p.sprite.x += dx;
      p.sprite.y += dy;
    }
    if (this.swanSprite) {
      this.swanSprite.x += dx;
      this.swanSprite.y += dy;
    }
  }

  setNightFactor(f: number): void {
    this.nightFactor = f;
  }

  hasDateLetterToday(): boolean {
    const today = new Date().toISOString().slice(5, 10); // MM-DD
    const found = saveStore.load().letters.found;
    return LETTERS.some((l) => l.dateLock === today && !found.includes(l.id));
  }

  // ── 每帧 ──

  update(_dt: number, now: number): void {
    const px = this.game.player.x;
    const py = this.game.player.y;
    const lockdown = this.game.landmarkSys.lockdown;
    const discoverRange = DISCOVER_RANGE * (this.game.charmEquipped === 'gardenPig' ? 1 + (CHARM_BY_ID.get('gardenPig')!.passive.value ?? 0.2) : 1);

    for (const e of this.entities.values()) {
      const d = Math.hypot(px - e.x, py - e.y);
      // 发现
      if (!e.discovered && d < discoverRange) {
        e.discovered = true;
        this.game.landmarkSys.discover(e.uid, e.type, e.x, e.y);
        this.game.incStat('landmarks_found');
      }
      // 打烊卷帘（Boss 歇业 / 限次耗尽）
      const exhausted = this.game.landmarkSys.remaining(e.type) <= 0;
      e.shutter.setVisible(lockdown || exhausted);
      // 夜间灯牌：黑暗中远距发光成为导航信标（spec §3.4）
      if (e.lamp) e.lamp.setAlpha(lockdown ? 0 : this.nightFactor * 0.85);
      // 深度
      e.sprite.setDepth(this.game.relDepth(e.y + e.sprite.height * 0.4));
      // 交互
      if (e.armed && d < INTERACT_RANGE) {
        e.armed = false;
        this.interact(e);
      } else if (!e.armed && d > REARM_RANGE) {
        e.armed = true;
      }
    }

    // 拾取物
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const p = this.pickups[i];
      if (Math.hypot(px - p.sprite.x, py - p.sprite.y) < 42) {
        if (p.kind === 'relic' && p.relic) this.game.collectRelic(p.relic);
        if (p.kind === 'pig' && p.pigId) this.game.collectPig(p.pigId);
        p.sprite.destroy();
        this.pickups.splice(i, 1);
      }
    }

    // Fenway 棒球雨
    if (now < this.baseballUntil && now >= this.nextBaseballAt) {
      this.nextBaseballAt = now + 0.22;
      this.dropBaseball();
    }
    // 天鹅船漂浮
    if (this.swanSprite) {
      if (now >= this.swanUntil) {
        this.swanSprite.destroy();
        this.swanSprite = null;
      } else {
        this.swanSprite.setPosition(px, py + 16).setDepth(this.game.player.depth - 0.001);
      }
    }
  }

  updateHud(): void {
    const px = this.game.player.x;
    const py = this.game.player.y;
    const lockdown = this.game.landmarkSys.lockdown;
    const dots = this.game.landmarkSys.discovered.map((d) => ({
      x: d.x, y: d.y, type: d.type,
      closed: lockdown || this.game.landmarkSys.remaining(d.type) <= 0,
    }));
    // 最近未打烊奶茶店（罗盘目标）
    let tea: { x: number; y: number } | null = null;
    let best = Infinity;
    for (const d of this.game.landmarkSys.discovered) {
      if (d.type !== 'teashop' && d.type !== 'dunkin') continue;
      const dist = (d.x - px) ** 2 + (d.y - py) ** 2;
      if (dist < best) {
        best = dist;
        tea = { x: d.x, y: d.y };
      }
    }
    this.minimap.update(px, py, dots, tea, lockdown);
  }

  // ── 掉落物 ──

  spawnRelicDrop(relic: RelicDef, x: number, y: number): void {
    const sprite = this.game.add.image(x, y, 'relicDrop').setDepth(7);
    this.game.tweens.add({ targets: sprite, y: y - 6, yoyo: true, repeat: -1, duration: 500 });
    this.pickups.push({ kind: 'relic', relic, sprite });
  }

  spawnPigDrop(pigId: string, x: number, y: number): void {
    const sprite = this.game.add.image(x, y, 'pigToy').setDepth(7);
    this.game.tweens.add({ targets: sprite, angle: 12, yoyo: true, repeat: -1, duration: 400 });
    this.pickups.push({ kind: 'pig', pigId, sprite });
  }

  // ── 交互分发 ──

  private interact(e: LandmarkEntity): void {
    const game = this.game;
    const res = game.landmarkSys.enter(e.uid, e.type);
    switch (res.kind) {
      case 'closed':
        game.toast(res.reason === 'boss' ? '卷帘门拉下来了——全城歇业中' : '这里已经打过卡了');
        return;
      case 'exhausted':
        game.toast('今天的营业额度用完了（明天请早）');
        return;
      case 'teashop_open':
        this.openTeaShop(e);
        return;
      case 'event':
        if (res.event === 'red_line_delay') this.redLineDelay(e);
        else if (res.event === 'out_of_stock') game.toast("Trader Joe's 断货了。店员真诚地道了歉。");
        return;
      case 'reward':
        this.grantReward(e);
        return;
    }
  }

  private openTeaShop(e: LandmarkEntity): void {
    if (this.game.isOverlayPending) return;
    const shopId = e.type === 'dunkin' ? 'dunkin' : e.brand!;
    this.game.incStat('tea_visits');
    this.game.pauseGame('teashop');
    this.game.scene.launch('TeaShop', {
      game: this.game,
      shopId,
      onExit: () => this.onShopExit(e),
    });
  }

  /** 出店：1.5s 无敌 + 门口击退波 + “店里没位置”围攻（spec §4） */
  private onShopExit(e: LandmarkEntity): void {
    const game = this.game;
    game.grantInvuln(1.5);
    const ring = game.add.image(game.player.x, game.player.y, 'ring64').setTint(0xffd54a).setScale(0.5).setDepth(40);
    game.tweens.add({ targets: ring, scale: 5.5, alpha: 0, duration: 400, onComplete: () => ring.destroy() });
    for (const t of game.hash.query(game.player.x, game.player.y, 170)) {
      game.knockEnemy(t as Enemy, game.player.x, game.player.y, 340);
    }
    // 恢复战斗后从光圈外生成围攻怪
    game.time.delayedCall(600, () => {
      if (game.ended) return;
      for (let i = 0; i < 5; i++) {
        const a = game.rng.between(0, Math.PI * 2);
        game.spawnEnemy('turkeySmall', e.x + Math.cos(a) * 520, e.y + Math.sin(a) * 520);
      }
    });
  }

  private grantReward(e: LandmarkEntity): void {
    const game = this.game;
    const now = game.gameTime;
    switch (e.type) {
      case 'fenway': {
        const mult = game.relicsOwned.some((r) => r.effect.key === 'baseballRainMult') ? 2 : 1;
        this.baseballUntil = now + 20 * mult;
        this.nextBaseballAt = now;
        game.toast(`Fenway 全垒打时间！棒球雨 ${20 * mult} 秒`);
        break;
      }
      case 'swanBoat': {
        game.grantInvuln(5);
        game.healPlayer(game.stats.maxHp * 0.25);
        game.incStat('swan_rides');
        this.swanUntil = now + 5;
        this.swanSprite = game.add.image(game.player.x, game.player.y + 16, 'swanRide').setDepth(19);
        game.toast('登上天鹅船——5 秒无敌漂浮，天鹅面无表情');
        break;
      }
      case 'mitDome': {
        const attrs = BLESSINGS.filter((b) => b.god === 'generic' && b.id.startsWith('attr') && !b.unlockable);
        const def = game.rng.pick(attrs);
        game.grantBlessing(def.id);
        game.toast(`MIT 免费知识：${def.nameZh} +1`);
        break;
      }
      case 'tStation': {
        this.teleport(e);
        break;
      }
      case 'quincyMarket': {
        for (let i = 0; i < 10; i++) {
          const a = (i / 10) * Math.PI * 2;
          game.dropCoin(e.x + Math.cos(a) * 110, e.y + Math.sin(a) * 110, 1, 4);
        }
        game.tea.applyRandomBuff('Quincy Market 游客特供');
        break;
      }
      case 'traderJoes': {
        if (!game.spendGold(60)) {
          game.toast('福袋 60 金币——钱包表示遗憾');
          break;
        }
        const roll = game.rng.next();
        if (roll < 0.4) {
          const attrs = BLESSINGS.filter((b) => b.god === 'generic' && b.id.startsWith('attr') && !b.unlockable);
          const def = game.rng.pick(attrs);
          game.grantBlessing(def.id);
          game.toast(`TJ 福袋开出：${def.nameZh}！`);
        } else if (roll < 0.75) {
          for (let i = 0; i < 8; i++) game.dropCoin(e.x + game.rng.between(-80, 80), e.y + game.rng.between(-60, 60), 0, 12);
          game.toast('TJ 福袋开出：一大把金币！');
        } else {
          game.tea.applyRandomBuff('TJ 福袋里的神秘饮品');
        }
        break;
      }
      case 'dfci': {
        const name = game.levelUpRandomScience();
        game.toast(name ? `回老东家蹭数据：${name} +1 级` : 'DFCI 的同事表示：你还没有科研技能可升');
        break;
      }
      case 'mailbox': {
        this.openLetter();
        break;
      }
      default:
        game.toast('这里似乎没什么可做的');
    }
  }

  /** T 站单键传送（spec §3.3）：最近已打烊奶茶店/上一地标优先 */
  private teleport(e: LandmarkEntity): void {
    const game = this.game;
    const target = game.landmarkSys.pickTeleportTarget(game.player.x, game.player.y, e.uid);
    if (!target) {
      game.toast('T 站空空如也——补偿一点零钱');
      for (let i = 0; i < 4; i++) game.dropCoin(e.x + game.rng.between(-50, 50), e.y + 40, 0, 5);
      return;
    }
    game.cameras.main.fadeOut(280, 0, 0, 0);
    game.time.delayedCall(300, () => {
      if (game.ended) return;
      const dx = target.x + 70 - game.player.x;
      const dy = target.y + 40 - game.player.y;
      game.player.x += dx;
      game.player.y += dy;
      game.pet.x += dx;
      game.pet.y += dy;
      game.cameras.main.centerOn(game.player.x, game.player.y);
      game.cameras.main.fadeIn(320, 0, 0, 0);
      game.toast('叮——Green Line 到站');
    });
  }

  /** Red Line Delay（15%）：被困 4s 围怪压力 → MBTA 式道歉补偿 */
  private redLineDelay(e: LandmarkEntity): void {
    const game = this.game;
    game.rootedUntil = game.gameTime + 4;
    game.toast('⚠ Red Line 延误——列车临时停车，请勿倚靠车门');
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      game.spawnEnemy('turkeySmall', game.player.x + Math.cos(a) * 240, game.player.y + Math.sin(a) * 240);
    }
    game.time.delayedCall(4000, () => {
      if (game.ended) return;
      if (game.rng.chance(0.5)) {
        game.tea.applyRandomBuff('MBTA 道歉奶茶券');
      } else {
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          game.dropCoin(game.player.x + Math.cos(a) * 90, game.player.y + Math.sin(a) * 90, 0, 5);
        }
        game.toast('MBTA 补偿金到账（他们很熟练）');
      }
      void e;
    });
  }

  private dropBaseball(): void {
    const game = this.game;
    const x = game.player.x + game.rng.between(-380, 380);
    const y = game.player.y + game.rng.between(-280, 280);
    const ball = game.add.image(x, y - 320, 'baseball').setDepth(60);
    game.tweens.add({
      targets: ball,
      y,
      duration: 260,
      ease: 'Quad.easeIn',
      onComplete: () => {
        ball.destroy();
        if (game.ended) return;
        const ids: number[] = [];
        for (const t of game.hash.query(x, y, 55)) {
          const enemy = t as Enemy;
          ids.push(enemy.id);
          game.dealDamage(enemy, 30, 'melee', 0);
        }
        game.detonate(ids, 0, 'aoe');
      },
    });
  }

  // ── 邮筒信件（spec §8.4）──

  private openLetter(): void {
    if (this.letterOpen) return;
    const save = saveStore.load();
    const found = save.letters.found;
    const today = new Date().toISOString().slice(5, 10);
    // 优先级：今天的日期信 > 按序普通信 > 终信（解锁后）
    let letter: LetterDef | undefined = LETTERS.find((l) => l.dateLock === today && !found.includes(l.id));
    if (!letter) {
      letter = LETTERS.filter((l) => !l.dateLock && !l.finalGate && !found.includes(l.id)).sort((a, b) => a.order - b.order)[0];
    }
    if (!letter) {
      const finalUnlocked = save.unlocked.includes('u_letterFinal');
      letter = finalUnlocked ? LETTERS.find((l) => l.finalGate && !found.includes(l.id)) : undefined;
    }
    if (!letter) {
      this.game.toast('邮筒空了——也许下次会有新的信');
      return;
    }
    save.letters.found.push(letter.id);
    saveStore.persist(save);
    this.game.incStat('letters_found');
    this.letterOpen = true;
    this.game.pauseGame('letter');
    this.game.scene.launch('Letter', {
      letter,
      onClose: () => {
        this.letterOpen = false;
        this.game.resumeGame('letter');
      },
    });
  }
}
