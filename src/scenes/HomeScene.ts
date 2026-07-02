import Phaser from 'phaser';
import { saveStore, type SaveData } from '../meta/save';
import { StatTracker } from '../systems/StatTracker';
import { FurnitureSystem } from '../systems/FurnitureSystem';
import { audio } from '../systems/AudioSystem';
import { FURNITURE, FURNITURE_BY_ID } from '../data/furniture';
import { CHARMS } from '../data/charms';
import { SHOP_ITEMS } from '../data/shop';
import { UNLOCKS } from '../data/unlocks';
import { LETTERS, type LetterDef } from '../data/letters';
import { DUOS } from '../data/duos';
import { BONDS } from '../data/bonds';
import { GALLERY, syncGallery, duoSeen } from './ui/gallery';
import { forecastWeather, dailySeed, rollRunSeed } from './ui/forecast';
import {
  drawPanel, makeButton, silhouette, iconKey, fmtTime,
  GOLD, GOLD_DARK, PANEL_BG, PANEL_BG_LIGHT,
} from './ui/kit';

type PageKind = 'shop' | 'furnish' | 'codex' | 'charms' | 'unlocks';
type CodexTab = 'pigs' | 'gallery' | 'duos' | 'letters';

/** 家具贴片锚点（家场景摆位；贴图为 furniture.ts sprite 键） */
const FURN_ANCHORS: Record<string, { x: number; y: number; scale: number; onWall?: boolean }> = {
  tv: { x: 358, y: 362, scale: 1.2 },
  sofa: { x: 645, y: 405, scale: 1.65 },
  catTree: { x: 92, y: 372, scale: 1.5 },
  fishTank: { x: 928, y: 322, scale: 1.05, onWall: true },
  scratchBoard: { x: 812, y: 512, scale: 1.0 },
  bookshelf: { x: 502, y: 322, scale: 1.35, onWall: true },
  medalWall: { x: 792, y: 208, scale: 1.05, onWall: true },
  fridge: { x: 1052, y: 345, scale: 1.5 },
  balconyGarden: { x: 214, y: 432, scale: 1.15 },
  bigBed: { x: 175, y: 588, scale: 1.6 },
};

/** 羁绊 Lv3 角落摆件（bonds.ts homeProp → 摆位 + 表意符号） */
const BOND_PROPS: Record<string, { x: number; y: number; char: string }> = {
  prop_keyboard: { x: 966, y: 254, char: '⌨' },
  prop_furball: { x: 996, y: 252, char: '🧶' },
  prop_acorn: { x: 1024, y: 254, char: '🌰' },
  prop_yarn: { x: 938, y: 252, char: '🧵' },
};

const FLOOR_TOP = 452;

/**
 * 家场景全量（Task 16，spec §8.1/§8.2/§8.7/§8.8）：
 * 程序化温馨房间 + 家具贴片 + 活猫（小小猫蹭鼠标 / 蛋挞 50% 走开）+
 * 出门（天气预报横幅）/ 网购 / 装修 / 图鉴四页 / 护符佩戴 / 解锁矩阵 / 每日挑战 /
 * 特殊日期沙发礼物盒。防剧透：未解锁一律剪影 + ???。
 */
export class HomeScene extends Phaser.Scene {
  private furnSys = new FurnitureSystem();
  private trackerH!: StatTracker;

  // 房间
  private furnitureSprites: Phaser.GameObjects.Image[] = [];
  private goldText!: Phaser.GameObjects.Text;
  private charmChip!: Phaser.GameObjects.Text;
  private dailyBtnText = '';

  // 活猫
  private kitten!: Phaser.GameObjects.Sprite;
  private kittenTarget = { x: 640, y: 560 };
  private kittenPauseUntil = 0;
  private kittenFrameTimer = 0;
  private kittenPetted = false;
  private dantaSprite!: Phaser.GameObjects.Image;
  private dantaPetted = false;
  private dantaBusy = false;

  // 页面
  private page: Phaser.GameObjects.Container | null = null;
  private pageKind: PageKind | null = null;
  private codexTab: CodexTab = 'pigs';
  private departing = false;
  /** 本次出门的预掷种子（天气预报横幅与实际开局一致） */
  private runSeed = '';

  constructor() {
    super('Home');
  }

  create() {
    this.trackerH = new StatTracker(saveStore);
    this.furnitureSprites = [];
    this.page = null;
    this.pageKind = null;
    this.kittenPetted = false;
    this.dantaPetted = false;
    this.dantaBusy = false;
    this.departing = false;

    const save = saveStore.load();
    syncGallery(save);
    saveStore.persist(save);

    this.drawRoom(save);
    this.spawnCats(save);
    this.buildMainUi(save);
    this.spawnGiftBox(save);

    const kb = this.input.keyboard!;
    kb.on('keydown-ENTER', () => {
      if (!this.page) this.depart(false);
    });
    kb.on('keydown-ESC', () => this.closePage());
  }

  // ─────────────────────────── 房间绘制 ───────────────────────────

  private drawRoom(save: SaveData) {
    const g = this.add.graphics().setDepth(0);
    // 墙（暖色渐层）
    g.fillStyle(0x59414f, 1).fillRect(0, 0, 1280, FLOOR_TOP);
    g.fillStyle(0x4e3945, 1).fillRect(0, 0, 1280, 180);
    // 壁纸小点
    g.fillStyle(0xffffff, 0.045);
    for (let yy = 40; yy < FLOOR_TOP - 30; yy += 56) {
      for (let xx = 30 + (yy % 112 === 40 % 112 ? 0 : 28); xx < 1280; xx += 56) g.fillCircle(xx, yy, 3);
    }
    // 踢脚线
    g.fillStyle(0x3a2b34, 1).fillRect(0, FLOOR_TOP - 14, 1280, 14);
    // 地板（木板）
    g.fillStyle(0x7d5b41, 1).fillRect(0, FLOOR_TOP, 1280, 720 - FLOOR_TOP);
    g.lineStyle(2, 0x64472f, 0.7);
    for (let i = 0; i < 7; i++) {
      const y = FLOOR_TOP + 12 + i * 42;
      g.lineBetween(0, y, 1280, y);
    }
    g.lineStyle(1.5, 0x64472f, 0.4);
    for (let i = 0; i < 22; i++) {
      const x = ((i * 173) % 1280);
      const row = i % 7;
      g.lineBetween(x, FLOOR_TOP + 12 + row * 42, x, FLOOR_TOP + 12 + (row + 1) * 42);
    }
    // 地毯
    g.fillStyle(0x8c4a52, 0.9).fillRoundedRect(430, 470, 430, 190, 60);
    g.lineStyle(3, 0xd9b98a, 0.55).strokeRoundedRect(444, 482, 402, 166, 52);

    // 窗（夜景 + 月亮 + 城市剪影）
    const win = this.add.graphics().setDepth(1);
    win.fillStyle(0x2b2140, 1).fillRoundedRect(120, 96, 210, 170, 8);
    win.fillStyle(0x1a1430, 1).fillRoundedRect(126, 102, 198, 158, 6);
    win.fillStyle(0xfff3c4, 0.95).fillCircle(286, 136, 15);
    win.fillStyle(0x120e22, 1);
    // 波士顿天际线剪影
    const skyline: [number, number, number, number][] = [
      [132, 218, 22, 42], [158, 200, 18, 60], [180, 226, 26, 34], [210, 188, 16, 72],
      [230, 210, 24, 50], [258, 224, 20, 36], [282, 206, 22, 54], [306, 230, 16, 30],
    ];
    for (const [x, y, w, h] of skyline) win.fillRect(x, y, w, h);
    win.fillStyle(0xffe082, 0.5);
    for (const [x, y] of skyline) {
      if (x % 3 === 0) win.fillRect(x + 4, y + 8, 4, 4);
    }
    win.lineStyle(5, 0x3a2b34, 1).strokeRoundedRect(120, 96, 210, 170, 8);
    win.lineBetween(225, 96, 225, 266);
    win.lineBetween(120, 181, 330, 181);

    // 暖光灯（大氛围光 + 落地灯）
    this.add.image(660, 250, 'glow64').setDisplaySize(900, 560).setTint(0xffc978).setAlpha(0.14).setBlendMode(Phaser.BlendModes.ADD).setDepth(3);
    const lamp = this.add.graphics().setDepth(4);
    lamp.fillStyle(0x3a2b34, 1).fillRect(913, 372, 6, 84).fillEllipse(916, 458, 40, 10);
    lamp.fillStyle(0xe8b04a, 1).fillTriangle(892, 372, 940, 372, 916, 336);
    this.add.image(916, 372, 'glow64').setDisplaySize(150, 150).setTint(0xffd54f).setAlpha(0.5).setBlendMode(Phaser.BlendModes.ADD).setDepth(4);

    // 沙发上方相框（首通插画入册后换成真照片）
    const frame = this.add.graphics().setDepth(2);
    frame.fillStyle(0x3a2b34, 1).fillRoundedRect(596, 168, 96, 66, 4);
    frame.fillStyle(0x241c28, 1).fillRect(602, 174, 84, 54);
    if (save.gallery.includes('end_family')) {
      this.add.image(644, 201, 'end_family').setDisplaySize(84, 54).setDepth(2);
    } else {
      this.add.text(644, 201, '？', { fontFamily: 'serif', fontSize: '22px', color: '#5a4a5a' }).setOrigin(0.5).setDepth(2);
    }

    // 已购家具贴片
    for (const id of save.furniture) {
      const def = FURNITURE_BY_ID.get(id);
      const a = FURN_ANCHORS[id];
      if (!def || !a) continue;
      const img = this.add.image(a.x, a.y, def.sprite).setScale(a.scale);
      img.setDepth(a.onWall ? 2 : 5 + a.y / 1000);
      this.furnitureSprites.push(img);
    }

    // 羁绊 Lv3 角落摆件（墙上小搁板，spec §8.3）
    const bondLevel = (id: string) => {
      const bond = BONDS.find((b) => b.id === id);
      const pts = save.bonds[id] ?? 0;
      return bond ? bond.thresholds.filter((t) => pts >= t).length : 0;
    };
    const lv3Props = BONDS.filter((b) => bondLevel(b.id) >= 3).map((b) => b.homeProp);
    if (lv3Props.length > 0) {
      const shelf = this.add.graphics().setDepth(2);
      shelf.fillStyle(0x3a2b34, 1).fillRect(922, 264, 118, 8);
      for (const prop of lv3Props) {
        const p = BOND_PROPS[prop];
        if (p) this.add.text(p.x, p.y, p.char, { fontSize: '18px' }).setOrigin(0.5).setDepth(2);
      }
    }

    // 头头本人（在家发呆）
    const toutou = this.add.sprite(560, 505, 'toutou_idle', 0).setScale(1.25).setDepth(5 + 505 / 1000);
    toutou.play('toutou-idle');
  }

  // ─────────────────────────── 活猫（机制即性格） ───────────────────────────

  private spawnCats(save: SaveData) {
    // 小小猫：游荡 + 鼠标靠近主动贴过来；摸 = 下局 +5% 移速（猫毛加持）
    this.kitten = this.add.sprite(760, 560, 'xxm_base').setDepth(6);
    this.kitten.setInteractive({ useHandCursor: true });
    this.kitten.on('pointerdown', () => this.petKitten());
    this.kittenTarget = { x: 760, y: 560 };

    // 蛋挞：卧着；伸手 50% 走开——乖张的猫给的祝福更值钱（+8%）
    const onSofa = save.furniture.includes('sofa');
    this.dantaSprite = this.add.image(onSofa ? 712 : 908, onSofa ? 382 : 585, 'danta_base')
      .setScale(1.15).setDepth(onSofa ? 5.6 : 6.2);
    this.dantaSprite.setInteractive({ useHandCursor: true });
    this.dantaSprite.on('pointerdown', () => this.petDanta());
    this.tweens.add({ targets: this.dantaSprite, scaleY: 1.19, duration: 1400, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  }

  private petKitten() {
    if (this.kittenPetted) {
      this.homeToast('小小猫已经充满电了（呼噜声持续中）');
      return;
    }
    this.kittenPetted = true;
    this.trackerH.inc('cat_pets');
    this.hearts(this.kitten.x, this.kitten.y - 20, 5);
    this.homeToast('猫毛加持！下局移速 +5% ✨');
  }

  private petDanta() {
    if (this.dantaBusy) return;
    if (this.dantaPetted) {
      this.homeToast('蛋挞的恩宠今天已经发完了');
      return;
    }
    if (Math.random() < 0.5) {
      // 走开：机制即性格
      this.dantaBusy = true;
      this.homeToast('蛋挞今天不想被摸。');
      const tx = 300 + Math.random() * 700;
      const ty = FLOOR_TOP + 60 + Math.random() * 180;
      this.dantaSprite.setFlipX(tx < this.dantaSprite.x);
      this.tweens.add({
        targets: this.dantaSprite, x: tx, y: ty, duration: 1100, ease: 'Sine.easeInOut',
        onComplete: () => {
          this.dantaBusy = false;
          this.dantaSprite.setDepth(6.2);
        },
      });
      return;
    }
    this.dantaPetted = true;
    this.trackerH.inc('cat_pets');
    this.hearts(this.dantaSprite.x, this.dantaSprite.y - 22, 8);
    this.homeToast('蛋挞大发慈悲 —— 下局全属性 +8% ✨✨');
  }

  private hearts(x: number, y: number, n: number) {
    for (let i = 0; i < n; i++) {
      const h = this.add.text(x + (Math.random() - 0.5) * 44, y, '❤', {
        fontSize: `${12 + Math.random() * 10}px`, color: '#f48fb1',
      }).setOrigin(0.5).setDepth(50);
      this.tweens.add({
        targets: h, y: y - 46 - Math.random() * 30, alpha: 0, duration: 900 + Math.random() * 400,
        ease: 'Cubic.easeOut', onComplete: () => h.destroy(),
      });
    }
  }

  update(timeMs: number, dtMs: number) {
    if (!this.kitten?.active) return;
    const dt = Math.min(dtMs, 50) / 1000;
    const now = timeMs / 1000;
    const p = this.input.activePointer;
    const pd = Math.hypot(p.worldX - this.kitten.x, p.worldY - this.kitten.y);

    // 鼠标靠近 → 主动贴过来
    let target = this.kittenTarget;
    let speed = 85;
    if (pd < 170 && p.worldY > FLOOR_TOP - 40) {
      target = { x: p.worldX, y: Math.max(FLOOR_TOP + 20, p.worldY) };
      speed = 150;
      this.kittenPauseUntil = 0;
    } else if (now < this.kittenPauseUntil) {
      this.kittenIdleTexture(dt);
      return;
    }

    const dx = target.x - this.kitten.x;
    const dy = target.y - this.kitten.y;
    const d = Math.hypot(dx, dy);
    if (d < 26) {
      // 到达：游荡则挑下一个点，贴身则原地蹭
      if (target === this.kittenTarget) {
        this.kittenPauseUntil = now + 1.2 + Math.random() * 2.2;
        this.kittenTarget = { x: 120 + Math.random() * 1040, y: FLOOR_TOP + 30 + Math.random() * 220 };
      }
      this.kittenIdleTexture(dt);
      return;
    }
    this.kitten.x += (dx / d) * speed * dt;
    this.kitten.y += (dy / d) * speed * dt;
    this.kitten.setFlipX(dx < 0);
    this.kitten.setDepth(5 + this.kitten.y / 1000 + 1);
    // 跑动两帧交替
    this.kittenFrameTimer += dt;
    if (this.kitten.texture.key !== 'xxm_run') this.kitten.setTexture('xxm_run', 0);
    if (this.kittenFrameTimer > 0.18) {
      this.kittenFrameTimer = 0;
      this.kitten.setFrame(this.kitten.frame.name === '0' ? 1 : 0);
    }
  }

  private kittenIdleTexture(dt: number) {
    void dt;
    if (this.kitten.texture.key !== 'xxm_base') this.kitten.setTexture('xxm_base');
  }

  // ─────────────────────────── 主 UI ───────────────────────────

  private buildMainUi(save: SaveData) {
    // 标题
    this.add.text(640, 44, '头头历险记', {
      fontFamily: 'serif', fontSize: '44px', color: '#e8c86a', stroke: '#241c28', strokeThickness: 8,
    }).setOrigin(0.5).setDepth(100);
    this.add.text(640, 82, '波士顿的日常之怪不会自己下班', {
      fontFamily: 'serif', fontSize: '15px', color: '#b8a8b8',
    }).setOrigin(0.5).setDepth(100);

    // 金币
    this.goldText = this.add.text(1244, 30, `💰 ${save.gold}`, {
      fontFamily: 'monospace', fontSize: '22px', color: '#ffd54a', stroke: '#241c28', strokeThickness: 5,
    }).setOrigin(1, 0.5).setDepth(100);

    // ── 出门上班：门 + 天气预报横幅 ──
    this.runSeed = rollRunSeed();
    const runSeed = this.runSeed;
    const door = this.add.graphics().setDepth(2);
    door.fillStyle(0x6a4a34, 1).fillRoundedRect(1122, 158, 116, 282, 6);
    door.fillStyle(0x7d5b41, 1).fillRoundedRect(1132, 168, 96, 262, 4);
    door.lineStyle(2, 0x4a3222, 1).strokeRoundedRect(1142, 180, 76, 110, 3).strokeRoundedRect(1142, 302, 76, 110, 3);
    door.fillStyle(0xe8c86a, 1).fillCircle(1218, 300, 6);
    this.add.image(1180, 300, 'glow64').setDisplaySize(190, 320).setTint(0xffd54f).setAlpha(0.22).setBlendMode(Phaser.BlendModes.ADD).setDepth(2);
    const doorZone = this.add.zone(1180, 300, 130, 300).setInteractive({ useHandCursor: true }).setDepth(101);
    const doorLabel = this.add.text(1180, 470, '🚪 出门上班 [Enter]', {
      fontFamily: 'serif', fontSize: '19px', color: '#ffe082', stroke: '#241c28', strokeThickness: 5,
    }).setOrigin(0.5).setDepth(101);
    doorZone.on('pointerover', () => doorLabel.setScale(1.1));
    doorZone.on('pointerout', () => doorLabel.setScale(1));
    doorZone.on('pointerdown', () => this.depart(false));

    // 天气预报横幅（weatherUnlocked 后出现，spec §3.5）
    if (save.settings.weatherUnlocked) {
      const wx = forecastWeather(runSeed, true);
      const banner = this.add.container(1080, 120).setDepth(101);
      const bg = this.add.graphics();
      bg.fillStyle(PANEL_BG, 0.88).fillRoundedRect(-170, -22, 340, 44, 12);
      bg.lineStyle(1.5, GOLD_DARK, 0.8).strokeRoundedRect(-170, -22, 340, 44, 12);
      banner.add(bg);
      if (this.textures.exists(wx.icon)) banner.add(this.add.image(-142, 0, wx.icon).setDisplaySize(30, 30));
      banner.add(this.add.text(-118, 0, `今日预报：${wx.nameZh}`, {
        fontFamily: 'serif', fontSize: '16px', color: '#d8c8a8',
      }).setOrigin(0, 0.5));
    }

    // ── 每日挑战入口（spec §8.7）──
    // 最佳成绩按天滚动：只显示今天（当前种子）的成绩，昨日最佳不冒充今日
    const today = new Date().toISOString().slice(0, 10);
    const best = save.daily.bestDate === today && save.daily.best > 0 ? fmtTime(save.daily.best) : '--:--';
    const seedTag = dailySeed().slice(6).split('-').join('');
    this.dailyBtnText = `📅 今日下班挑战 ${seedTag} · 最佳 ${best}`;
    const daily = makeButton(this, 190, 118, this.dailyBtnText, () => this.depart(true), {
      width: 330, height: 40, fontSize: 14,
    });
    daily.zone.setDepth(100);
    daily.label.setDepth(101);

    // ── 佩戴护符状态 ──
    const charm = save.charms.equipped ? CHARMS.find((c) => c.id === save.charms.equipped) : null;
    this.charmChip = this.add.text(1130, 655, charm ? `🐷 佩戴中：${charm.nameZh}` : '🐷 未佩戴猪护符', {
      fontFamily: 'serif', fontSize: '13px', color: charm ? '#f8bbd0' : '#8a7a8a', stroke: '#241c28', strokeThickness: 4,
    }).setOrigin(0.5).setDepth(100);

    // ── 底部功能入口 ──
    const entries: [string, PageKind][] = [
      ['🛒 网购', 'shop'],
      ['🛋 装修', 'furnish'],
      ['📔 图鉴', 'codex'],
      ['🐷 护符', 'charms'],
      ['📊 解锁进度', 'unlocks'],
    ];
    entries.forEach(([label, kind], i) => {
      const btn = makeButton(this, 128 + i * 200, 692, label, () => this.openPage(kind), { width: 180, height: 42, fontSize: 17 });
      btn.zone.setDepth(100);
      btn.label.setDepth(101);
    });
  }

  private homeToast(msg: string) {
    const t = this.add.text(640, 168, msg, {
      fontFamily: 'serif', fontSize: '20px', color: '#ffe4b8', stroke: '#241c28', strokeThickness: 5,
    }).setOrigin(0.5).setDepth(3000);
    this.tweens.add({ targets: t, alpha: 0, y: 140, duration: 2200, ease: 'Cubic.easeIn', onComplete: () => t.destroy() });
  }

  /** 出门：汇总摸猫 buff → GameScene（homeBuffs 接口）；种子与预报横幅一致 */
  private depart(daily: boolean) {
    if (this.departing || this.page) return;
    this.departing = true;
    const homeBuffs: Record<string, number> = {};
    if (this.kittenPetted) homeBuffs.moveSpeedPct = 0.05;
    if (this.dantaPetted) homeBuffs.allStatsPct = 0.08;
    this.cameras.main.fadeOut(350, 12, 9, 18);
    this.time.delayedCall(370, () => {
      this.scene.start('Game', {
        seed: daily ? dailySeed() : this.runSeed,
        daily,
        homeBuffs: Object.keys(homeBuffs).length > 0 ? homeBuffs : undefined,
      });
    });
  }

  // ─────────────────────────── 特殊日期礼物盒（spec §8.4）───────────────────────────

  private spawnGiftBox(save: SaveData) {
    const today = new Date().toISOString().slice(5, 10);
    const letter = LETTERS.find((l) => l.dateLock === today && !save.letters.found.includes(l.id));
    if (!letter) return;
    const gx = save.furniture.includes('sofa') ? 588 : 640;
    const gy = save.furniture.includes('sofa') ? 380 : 512;
    const box = this.add.container(gx, gy).setDepth(40);
    const gg = this.add.graphics();
    gg.fillStyle(0xc0392b, 1).fillRoundedRect(-20, -16, 40, 32, 4);
    gg.fillStyle(0xe8c86a, 1).fillRect(-4, -16, 8, 32).fillRect(-20, -6, 40, 8);
    gg.fillStyle(0xe8c86a, 1).fillTriangle(-4, -16, -14, -28, -2, -18).fillTriangle(4, -16, 14, -28, 2, -18);
    box.add(gg);
    const glow = this.add.image(gx, gy, 'glow64').setDisplaySize(110, 110).setTint(0xffd54f).setAlpha(0.6).setBlendMode(Phaser.BlendModes.ADD).setDepth(39);
    this.tweens.add({ targets: glow, alpha: 0.25, duration: 800, yoyo: true, repeat: -1 });
    this.tweens.add({ targets: box, y: gy - 6, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    box.setSize(56, 60).setInteractive({ useHandCursor: true });
    box.on('pointerdown', () => {
      const s = saveStore.load();
      if (!s.letters.found.includes(letter.id)) {
        s.letters.found.push(letter.id);
        saveStore.persist(s);
        this.trackerH.inc('letters_found');
      }
      box.destroy();
      glow.destroy();
      this.openLetterOverlay(letter);
    });
  }

  private openLetterOverlay(letter: LetterDef) {
    this.scene.launch('Letter', { letter, onClose: () => { /* 家中回看无需恢复 */ } });
  }

  // ─────────────────────────── 页面框架 ───────────────────────────

  private openPage(kind: PageKind) {
    this.closePage();
    this.pageKind = kind;
    const c = this.add.container(0, 0).setDepth(2000);
    this.page = c;

    const dim = this.add.rectangle(640, 360, 1280, 720, 0x000000, 0.72).setInteractive();
    c.add(dim);
    c.add(drawPanel(this, 640, 372, 1120, 610));

    const titles: Record<PageKind, string> = {
      shop: '🛒 网购 —— 永久升级（包邮到家）',
      furnish: '🛋 装修 —— 买回来就出现在家里',
      codex: '📔 图鉴',
      charms: '🐷 猪护符 —— 出门佩戴 1 只',
      unlocks: '📊 解锁矩阵 —— 顺玩即达',
    };
    c.add(this.add.text(640, 104, titles[kind], { fontFamily: 'serif', fontSize: '26px', color: '#e8c86a' }).setOrigin(0.5));

    const closeBtn = makeButton(this, 1156, 104, '× 关闭', () => this.closePage(), { width: 96, height: 36, fontSize: 15 });
    c.add([closeBtn.zone, closeBtn.label]);

    const save = saveStore.load();
    switch (kind) {
      case 'shop': this.buildShopPage(c, save); break;
      case 'furnish': this.buildFurnishPage(c, save); break;
      case 'codex': this.buildCodexPage(c, save); break;
      case 'charms': this.buildCharmsPage(c, save); break;
      case 'unlocks': this.buildUnlocksPage(c, save); break;
    }
  }

  private closePage() {
    this.page?.destroy();
    this.page = null;
    this.pageKind = null;
  }

  private refreshPage() {
    const kind = this.pageKind;
    if (kind) this.openPage(kind);
    const save = saveStore.load();
    this.goldText.setText(`💰 ${save.gold}`);
  }

  // ─────────────────────────── 网购页（shop.ts 6 项）───────────────────────────

  private buildShopPage(c: Phaser.GameObjects.Container, save: SaveData) {
    const EMOJI: Record<string, string> = { maxHp: '🧘', atk: '🥤', armor: '🦵', goldGain: '📒', reroll: '🎲', revive: '⛑' };
    SHOP_ITEMS.forEach((item, i) => {
      const y = 172 + i * 84;
      const lv = save.shopLevels[item.id] ?? 0;
      const maxed = lv >= item.maxLevel;
      const cost = maxed ? 0 : item.costs[lv];

      const row = this.add.graphics();
      row.fillStyle(PANEL_BG_LIGHT, 0.65).fillRoundedRect(120, y - 34, 1040, 72, 10);
      c.add(row);
      c.add(this.add.text(158, y, EMOJI[item.id] ?? '📦', { fontSize: '30px' }).setOrigin(0.5));
      c.add(this.add.text(200, y - 20, `${item.nameZh}`, { fontFamily: 'serif', fontSize: '20px', color: '#f0e6c8' }));
      c.add(this.add.text(200, y + 6, item.desc, { fontFamily: 'serif', fontSize: '14px', color: '#a89a8a' }));
      // 等级 pips
      const pips = this.add.graphics();
      for (let p = 0; p < item.maxLevel; p++) {
        pips.fillStyle(p < lv ? GOLD : 0x3a3244, 1).fillRoundedRect(690 + p * 26, y - 8, 20, 14, 4);
      }
      c.add(pips);

      if (maxed) {
        c.add(this.add.text(1000, y, '已满级 ✓', { fontFamily: 'serif', fontSize: '17px', color: '#e8c86a' }).setOrigin(0.5));
      } else {
        const afford = save.gold >= cost;
        const btn = makeButton(this, 1000, y, `${cost}💰 购买`, () => {
          const s = saveStore.load();
          const curLv = s.shopLevels[item.id] ?? 0;
          if (curLv >= item.maxLevel || s.gold < item.costs[curLv]) return;
          s.gold -= item.costs[curLv];
          s.shopLevels[item.id] = curLv + 1;
          saveStore.persist(s);
          audio.cashRegister();
          this.trackerH.inc('gold_spent', item.costs[curLv]);
          this.homeToast(`已下单：${item.nameZh} Lv.${curLv + 1}（明天就到）`);
          this.refreshPage();
        }, { width: 170, height: 42, fontSize: 15, disabled: !afford });
        c.add([btn.zone, btn.label]);
      }
    });
  }

  // ─────────────────────────── 装修页（furniture.ts）───────────────────────────

  private buildFurnishPage(c: Phaser.GameObjects.Container, save: SaveData) {
    FURNITURE.forEach((f, i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const x = 128 + col * 524;
      const y = 176 + row * 98;
      const owned = save.furniture.includes(f.id);
      const available = this.furnSys.isAvailable(save, f.id);

      const bg = this.add.graphics();
      bg.fillStyle(PANEL_BG_LIGHT, 0.65).fillRoundedRect(x, y - 40, 500, 88, 10);
      if (owned) bg.lineStyle(1.5, GOLD_DARK, 0.7).strokeRoundedRect(x, y - 40, 500, 88, 10);
      c.add(bg);

      const thumb = this.add.image(x + 48, y + 4, f.sprite).setDisplaySize(64, 64);
      if (!available) silhouette(thumb);
      c.add(thumb);

      if (!available) {
        // 未上架：剪影 + 解锁条件提示（防剧透 §8.8）
        const gate = UNLOCKS.find((u) => u.rewardType === 'furniture' && u.rewardId === f.id);
        c.add(this.add.text(x + 96, y - 20, '？？？', { fontFamily: 'serif', fontSize: '19px', color: '#6a5a6a' }));
        c.add(this.add.text(x + 96, y + 8, `🔒 ${gate?.hintText ?? '尚未上架'}`, {
          fontFamily: 'serif', fontSize: '13px', color: '#8a7a8a', wordWrap: { width: 380 },
        }));
        return;
      }
      c.add(this.add.text(x + 96, y - 26, `${f.nameZh}`, { fontFamily: 'serif', fontSize: '19px', color: '#f0e6c8' }));
      c.add(this.add.text(x + 96, y + 0, f.desc, { fontFamily: 'serif', fontSize: '12px', color: '#a89a8a', wordWrap: { width: 290 } }));
      if (owned) {
        c.add(this.add.text(x + 440, y, '已入住 ✓', { fontFamily: 'serif', fontSize: '15px', color: '#e8c86a' }).setOrigin(0.5));
      } else {
        const btn = makeButton(this, x + 436, y + 2, `${f.price}💰`, () => {
          const s = saveStore.load();
          if (!this.furnSys.buy(s, f.id)) return;
          saveStore.persist(s);
          audio.cashRegister();
          this.trackerH.inc('gold_spent', f.price);
          this.homeToast(`${f.nameZh} 已搬进家里！`);
          this.rebuildRoom();
          this.refreshPage();
        }, { width: 110, height: 38, fontSize: 14, disabled: !this.furnSys.canBuy(save, f.id) });
        c.add([btn.zone, btn.label]);
      }
    });
  }

  /** 购置家具后重画房间贴片（含蛋挞换到沙发上） */
  private rebuildRoom() {
    const save = saveStore.load();
    for (const s of this.furnitureSprites) s.destroy();
    this.furnitureSprites = [];
    for (const id of save.furniture) {
      const def = FURNITURE_BY_ID.get(id);
      const a = FURN_ANCHORS[id];
      if (!def || !a) continue;
      const img = this.add.image(a.x, a.y, def.sprite).setScale(a.scale);
      img.setDepth(a.onWall ? 2 : 5 + a.y / 1000);
      this.furnitureSprites.push(img);
    }
    if (save.furniture.includes('sofa') && !this.dantaBusy) {
      this.dantaSprite.setPosition(712, 382).setDepth(5.6);
    }
  }

  // ─────────────────────────── 图鉴四页签（spec §8.8 防剧透）───────────────────────────

  private buildCodexPage(c: Phaser.GameObjects.Container, save: SaveData) {
    const tabs: [CodexTab, string][] = [
      ['pigs', '🐷 猪玩具'],
      ['gallery', '🖼 胜利插画'],
      ['duos', '✨ 双重祝福'],
      ['letters', '✉ 信箱'],
    ];
    tabs.forEach(([tab, label], i) => {
      const active = this.codexTab === tab;
      const btn = makeButton(this, 260 + i * 254, 150, label, () => {
        this.codexTab = tab;
        this.refreshPage();
      }, { width: 234, height: 40, fontSize: 16, fill: active ? 0x3a3048 : PANEL_BG_LIGHT, color: active ? '#ffe082' : '#c8b8a8' });
      c.add([btn.zone, btn.label]);
    });

    switch (this.codexTab) {
      case 'pigs': this.codexPigs(c, save); break;
      case 'gallery': this.codexGallery(c, save); break;
      case 'duos': this.codexDuos(c, save); break;
      case 'letters': this.codexLetters(c, save); break;
    }
  }

  private codexPigs(c: Phaser.GameObjects.Container, save: SaveData) {
    CHARMS.forEach((charm, i) => {
      const col = i % 6;
      const row = Math.floor(i / 6);
      const x = 220 + col * 145;
      const y = 260 + row * 170;
      const owned = save.pigs.includes(charm.id);
      const cell = this.add.graphics();
      cell.fillStyle(PANEL_BG_LIGHT, 0.6).fillRoundedRect(x - 58, y - 62, 116, 148, 10);
      if (owned) cell.lineStyle(1.5, GOLD_DARK, 0.8).strokeRoundedRect(x - 58, y - 62, 116, 148, 10);
      c.add(cell);
      const img = this.add.image(x, y - 12, `pig_${charm.id}`).setDisplaySize(84, 84);
      if (!owned) silhouette(img);
      c.add(img);
      c.add(this.add.text(x, y + 48, owned ? charm.nameZh : '???', {
        fontFamily: 'serif', fontSize: '13px', color: owned ? '#f0e6c8' : '#6a5a6a',
      }).setOrigin(0.5));
      if (owned && save.charms.equipped === charm.id) {
        c.add(this.add.text(x, y + 68, '佩戴中', { fontFamily: 'serif', fontSize: '11px', color: '#ffe082' }).setOrigin(0.5));
      }
    });
    c.add(this.add.text(640, 640, `已收集 ${save.pigs.length}/12 —— 集齐时据说会发生什么`, {
      fontFamily: 'serif', fontSize: '14px', color: '#a89a8a',
    }).setOrigin(0.5));
  }

  private codexGallery(c: Phaser.GameObjects.Container, save: SaveData) {
    GALLERY.forEach((g, i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const x = 388 + col * 508;
      const y = 300 + row * 200;
      const owned = save.gallery.includes(g.id);
      const frame = this.add.graphics();
      frame.fillStyle(0x120e1a, 0.9).fillRoundedRect(x - 220, y - 78, 440, 176, 8);
      frame.lineStyle(2, owned ? GOLD_DARK : 0x3a3244, 0.9).strokeRoundedRect(x - 220, y - 78, 440, 176, 8);
      c.add(frame);
      if (owned) {
        const img = this.add.image(x, y - 8, g.image).setDisplaySize(416, 128);
        img.setInteractive({ useHandCursor: true });
        img.on('pointerdown', () => this.showFullIllustration(g.image, g.nameZh));
        c.add(img);
        c.add(this.add.text(x, y + 74, `《${g.nameZh}》（点击放大）`, { fontFamily: 'serif', fontSize: '14px', color: '#e8c86a' }).setOrigin(0.5));
      } else {
        c.add(this.add.text(x, y - 8, '???', { fontFamily: 'serif', fontSize: '34px', color: '#4a3f52' }).setOrigin(0.5));
        c.add(this.add.text(x, y + 74, `🔒 ${g.hint}`, { fontFamily: 'serif', fontSize: '13px', color: '#8a7a8a' }).setOrigin(0.5));
      }
    });
  }

  private showFullIllustration(image: string, name: string) {
    const c = this.add.container(0, 0).setDepth(4000);
    const dim = this.add.rectangle(640, 360, 1280, 720, 0x000000, 0.88).setInteractive({ useHandCursor: true });
    c.add(dim);
    c.add(this.add.image(640, 340, image).setDisplaySize(960, 540));
    c.add(this.add.text(640, 640, `《${name}》 —— 点击任意处收起`, { fontFamily: 'serif', fontSize: '17px', color: '#e8c86a' }).setOrigin(0.5));
    dim.on('pointerdown', () => c.destroy());
  }

  private codexDuos(c: Phaser.GameObjects.Container, save: SaveData) {
    DUOS.forEach((d, i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const x = 140 + col * 512;
      const y = 232 + row * 104;
      const seen = duoSeen(save, d.id);
      const bg = this.add.graphics();
      bg.fillStyle(PANEL_BG_LIGHT, 0.6).fillRoundedRect(x, y - 36, 488, 92, 10);
      if (seen) bg.lineStyle(1.5, 0xf48fb1, 0.6).strokeRoundedRect(x, y - 36, 488, 92, 10);
      c.add(bg);
      const img = this.add.image(x + 46, y + 10, iconKey(this, d.icon)).setDisplaySize(56, 56);
      if (!seen) silhouette(img);
      c.add(img);
      if (seen) {
        c.add(this.add.text(x + 88, y - 22, d.nameZh, { fontFamily: 'serif', fontSize: '18px', color: '#f8bbd0' }));
        c.add(this.add.text(x + 88, y + 4, d.desc, { fontFamily: 'serif', fontSize: '12px', color: '#a89a8a', wordWrap: { width: 380 } }));
      } else {
        c.add(this.add.text(x + 88, y - 22, '???', { fontFamily: 'serif', fontSize: '18px', color: '#6a5a6a' }));
        c.add(this.add.text(x + 88, y + 4, '两位来源的羁绊足够深时，会碰撞出新的火花……', {
          fontFamily: 'serif', fontSize: '12px', color: '#6a5a6a',
        }));
      }
    });
  }

  private codexLetters(c: Phaser.GameObjects.Container, save: SaveData) {
    const found = save.letters.found;
    LETTERS.forEach((l, i) => {
      const y = 210 + i * 74;
      const has = found.includes(l.id);
      const bg = this.add.graphics();
      bg.fillStyle(PANEL_BG_LIGHT, 0.6).fillRoundedRect(240, y - 28, 800, 62, 10);
      if (has) bg.lineStyle(1.5, GOLD_DARK, 0.7).strokeRoundedRect(240, y - 28, 800, 62, 10);
      c.add(bg);
      c.add(this.add.text(282, y + 2, has ? '✉' : '🔒', { fontSize: '24px' }).setOrigin(0.5));
      if (has) {
        c.add(this.add.text(320, y - 12, l.title, { fontFamily: 'serif', fontSize: '18px', color: '#f0e6c8' }));
        c.add(this.add.text(320, y + 12, l.body.split('\n')[1] ?? '', { fontFamily: 'serif', fontSize: '12px', color: '#8a7a6a' }));
        const btn = makeButton(this, 960, y + 2, '重读', () => this.openLetterOverlay(l), { width: 100, height: 36, fontSize: 14 });
        c.add([btn.zone, btn.label]);
      } else {
        const label = l.dateLock ? '某个特别日子的信（当天邮筒会发光）' : l.finalGate ? '???' : '尚未寄达的信';
        c.add(this.add.text(320, y + 2, label, { fontFamily: 'serif', fontSize: '15px', color: '#6a5a6a' }).setOrigin(0, 0.5));
      }
    });
    c.add(this.add.text(640, 660, `已收到 ${found.length} 封 —— 邮筒藏在波士顿街头（亮着灯的那种）`, {
      fontFamily: 'serif', fontSize: '13px', color: '#a89a8a',
    }).setOrigin(0.5));
  }

  // ─────────────────────────── 护符佩戴页（spec §5.9）───────────────────────────

  private buildCharmsPage(c: Phaser.GameObjects.Container, save: SaveData) {
    c.add(this.add.text(640, 148, '已收集的猪可以佩戴出门（各带一条小被动）——每局第一个构筑决策', {
      fontFamily: 'serif', fontSize: '14px', color: '#a89a8a',
    }).setOrigin(0.5));
    CHARMS.forEach((charm, i) => {
      const col = i % 6;
      const row = Math.floor(i / 6);
      const x = 220 + col * 145;
      const y = 258 + row * 178;
      const owned = save.pigs.includes(charm.id);
      const equipped = save.charms.equipped === charm.id;
      const cell = this.add.graphics();
      cell.fillStyle(equipped ? 0x3a3048 : PANEL_BG_LIGHT, 0.75).fillRoundedRect(x - 58, y - 64, 116, 158, 10);
      cell.lineStyle(equipped ? 2.5 : 1, equipped ? GOLD : 0x3a3244, 0.95).strokeRoundedRect(x - 58, y - 64, 116, 158, 10);
      c.add(cell);
      const img = this.add.image(x, y - 14, `pig_${charm.id}`).setDisplaySize(84, 84);
      if (!owned) {
        silhouette(img);
        c.add(img);
        c.add(this.add.text(x, y + 48, '???', { fontFamily: 'serif', fontSize: '13px', color: '#6a5a6a' }).setOrigin(0.5));
        return;
      }
      img.setInteractive({ useHandCursor: true });
      img.on('pointerdown', () => {
        const s = saveStore.load();
        s.charms.equipped = s.charms.equipped === charm.id ? null : charm.id;
        if (!s.charms.owned.includes(charm.id)) s.charms.owned.push(charm.id);
        saveStore.persist(s);
        this.homeToast(s.charms.equipped ? `${charm.nameZh} 挂上了包包 —— ${charm.desc}` : '取下了护符');
        this.charmChip.setText(s.charms.equipped ? `🐷 佩戴中：${charm.nameZh}` : '🐷 未佩戴猪护符');
        this.refreshPage();
      });
      c.add(img);
      c.add(this.add.text(x, y + 40, charm.nameZh, { fontFamily: 'serif', fontSize: '13px', color: equipped ? '#ffe082' : '#f0e6c8' }).setOrigin(0.5));
      c.add(this.add.text(x, y + 62, equipped ? '✓ 佩戴中' : '点击佩戴', {
        fontFamily: 'serif', fontSize: '11px', color: equipped ? '#e8c86a' : '#8a7a8a',
      }).setOrigin(0.5));
    });
    // 被动描述（当前佩戴）
    const eq = save.charms.equipped ? CHARMS.find((ch) => ch.id === save.charms.equipped) : null;
    c.add(this.add.text(640, 650, eq ? `被动：${eq.desc}` : '（未佩戴护符）', {
      fontFamily: 'serif', fontSize: '15px', color: eq ? '#f8bbd0' : '#6a5a6a',
    }).setOrigin(0.5));
  }

  // ─────────────────────────── 解锁矩阵页（spec §8.2）───────────────────────────

  private buildUnlocksPage(c: Phaser.GameObjects.Container, save: SaveData) {
    UNLOCKS.forEach((u, i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const x = 140 + col * 512;
      const y = 168 + row * 46;
      const done = save.unlocked.includes(u.id);
      const hidden = u.rewardType === 'hidden' && !done;
      const raw = Math.min(save.unlockStats[u.statKey] ?? 0, u.threshold);
      const ratio = done ? 1 : raw / u.threshold;

      c.add(this.add.text(x, y - 14, `${done ? '✔ ' : ''}${u.hintText}`, {
        fontFamily: 'serif', fontSize: '13px', color: done ? '#ffe082' : hidden ? '#6a5a6a' : '#c8b8a8',
        wordWrap: { width: 470 },
      }));
      const bar = this.add.graphics();
      bar.fillStyle(0x120e1a, 0.9).fillRoundedRect(x, y + 8, 380, 12, 5);
      bar.fillStyle(done ? GOLD : hidden ? 0x4a3f52 : 0x7a5fd0, 1).fillRoundedRect(x + 1, y + 9, Math.max(4, 378 * ratio), 10, 5);
      c.add(bar);
      c.add(this.add.text(x + 392, y + 14, done ? '完成' : hidden ? '?/?' : `${raw}/${u.threshold}`, {
        fontFamily: 'monospace', fontSize: '12px', color: done ? '#e8c86a' : '#8a7a8a',
      }).setOrigin(0, 0.5));
    });
  }
}
