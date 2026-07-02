import Phaser from 'phaser';
import { Rng, initRunRng, getRunSeed } from '../core/rng';
import { SpatialHash } from '../core/SpatialHash';
import { DAMAGE_COLORS } from '../core/textures';
import { FloatingOrigin } from '../core/FloatingOrigin';
import { Enemy } from '../entities/Enemy';
import { Pet } from '../entities/Pet';
import { StatusManager } from '../systems/StatusManager';
import { DamagePipeline, type DamageType } from '../systems/DamagePipeline';
import { EffectEngine, type ActionRuntime, type GameEvent } from '../systems/EffectEngine';
import { SpawnDirector } from '../systems/SpawnDirector';
import { WeatherSystem } from '../systems/WeatherSystem';
import { WorldEventSystem } from '../systems/WorldEventSystem';
import { BlessingPool, type Offer } from '../systems/BlessingPool';
import { WeaponSystem, type FireOrder, selectNearest } from '../systems/WeaponSystem';
import { DamageNumbers } from '../systems/DamageNumbers';
import { DashSystem, DASH_INVULN, DASH_DISTANCE } from '../systems/DashSystem';
import { ComboSystem, COMBO_TIER_LINES, COMBO_TIERS } from '../systems/ComboSystem';
import { PostureSystem } from '../systems/PostureSystem';
import { MarkCluster } from '../systems/MarkCluster';
import { ChunkMap, CHUNK_SIZE, type ChunkContentTables, type ChunkSpec, type DistrictId } from '../systems/ChunkMap';
import { LandmarkSystem, type LandmarkLimits } from '../systems/LandmarkSystem';
import { StatTracker } from '../systems/StatTracker';
import { UnlockRegistry } from '../systems/UnlockRegistry';
import { BondSystem, type CardPick } from '../systems/BondSystem';
import { FurnitureSystem } from '../systems/FurnitureSystem';
import { hasBento, pigPityActive, settleRunRewards } from '../systems/Comfort';
import { audio } from '../systems/AudioSystem';
import { saveStore } from '../meta/save';
import { ENEMIES, hpScale, atkScale, AFFIX_BY_ID, type EnemyDef } from '../data/enemies';
import { MAX_ENEMIES, RUN_DURATION, xpForLevel } from '../data/waves';
import { CHILL_SLOW, CHILL_SLOW_BOSS, type StatusId } from '../data/statusDefs';
import { DISTRICT_BY_ID } from '../data/districts';
import { LANDMARKS } from '../data/landmarks';
import { TEA_SHOPS } from '../data/teaMenus';
import { DUSK_START_PCT, WINTER_DUSK_START_PCT } from '../data/weather';
import { CHARM_BY_ID } from '../data/charms';
import { SOURCE_BY_ID } from '../data/sources';
import { CARD_PICK_LINES } from '../data/dialogue';
import { magnitude, type ActionDef, type BlessingInstance, type SourceId } from '../data/blessingTypes';
import { BLESSING_BY_ID, BLESSINGS } from '../data/blessings';
import { UPGRADE_BY_ID } from '../data/upgrades';
import { DUO_BY_ID } from '../data/duos';
import type { StatKey } from '../data/unlocks';
import { computeStats, type ExtraMods, type PlayerStats } from './game/PlayerStats';
import { decoTexture } from './game/extraTextures';
import { TeaController } from './game/TeaController';
import { LandmarkController } from './game/LandmarkController';
import { RELICS, type RelicDef } from '../data/relics';
import { BossDirector } from '../systems/BossDirector';
import { CONTRACT_BY_ID } from '../data/contracts';
import { SOURCE_PORTRAIT, cupTexture } from './ui/kit';

interface Projectile {
  sprite: Phaser.GameObjects.Image;
  vx: number;
  vy: number;
  damage: number;
  damageType: DamageType;
  pierce: number;
  status?: StatusId;
  statusStacks: number;
  hit: Set<number>;
  life: number;
  fromEnemy: boolean;
  /** 命中玩家附加短减速（搬家箱胶带） */
  slowOnHit?: number;
  spin?: number;
  tag?: string;
}

interface Patch {
  sprite: Phaser.GameObjects.Image;
  x: number;
  y: number;
  radius: number;
  damage: number;
  expiresAt: number;
  nextTick: number;
  kind: 'water' | 'ice' | 'stink' | 'fire';
  fromEnemy: boolean;
}

interface Mine {
  sprite: Phaser.GameObjects.Image;
  x: number;
  y: number;
  radius: number;
  damage: number;
  stinkStacks: number;
  expiresAt: number;
}

interface CoinDrop {
  id: number;
  sprite: Phaser.GameObjects.Image;
  xp: number;
  gold: number;
  /** 假金币（画大饼）：不吃磁吸、踩爆变火鸡（spec §7.2） */
  fake?: boolean;
}

interface PigMissile {
  sprite: Phaser.GameObjects.Image;
  vx: number;
  vy: number;
  damage: number;
  postureAdd: number;
  witherStacks: number;
  life: number;
  hit: Set<number>;
  laneHalf: number;
}

let nextCoinId = 1;

export class GameScene extends Phaser.Scene {
  // 时间（全局约束：只用累计 gameTime，delta 钳制 50ms）
  gameTime = 0;
  private statusTickAt = 0;
  private statFlushAt = 0;

  rng!: Rng;
  sm!: StatusManager;
  dp!: DamagePipeline;
  engine!: EffectEngine;
  director!: SpawnDirector;
  pool!: BlessingPool;
  weapons!: WeaponSystem;
  hash!: SpatialHash<Enemy>;
  dmgNums!: DamageNumbers;
  dash!: DashSystem;
  combo!: ComboSystem;
  posture!: PostureSystem;
  marks!: MarkCluster;
  chunks!: ChunkMap;
  landmarkSys!: LandmarkSystem;
  weather!: WeatherSystem;
  private worldEvents!: WorldEventSystem;
  tracker!: StatTracker;
  private unlocks!: UnlockRegistry;
  private bonds!: BondSystem;
  origin!: FloatingOrigin;
  tea!: TeaController;
  landmarks!: LandmarkController;
  bossDirector!: BossDirector;

  stats!: PlayerStats;
  private modifierInstances: BlessingInstance[] = [];
  /** 你笨 QTE 成功叠加的全属性 */
  private nibenStacks = 0;
  private nibenValue = 0.15;
  /** 契约修正（Task 14 ContractOverlay 写入） */
  contractMods = { spawnRateMult: 1, goldMult: 1, damageTakenMult: 1, teaPriceMult: 1, allStatsPct: 0, noReroll: false };
  /** 已生效遗物（拾取即生效，spec §5.8） */
  relicsOwned: RelicDef[] = [];
  /** 已签契约 id（每张只弹一次） */
  signedContracts: string[] = [];
  private charmId: string | null = null;

  get charmEquipped(): string | null {
    return this.charmId;
  }
  private weatherExtras: ExtraMods = {};
  private lastDebuffImmuneAt = -Infinity;

  // 玩家
  player!: Phaser.GameObjects.Sprite;
  hp = 100;
  shield = 0;
  private shieldSprite!: Phaser.GameObjects.Image;
  private xp = 0;
  level = 1;
  private iframeUntil = 0;
  facingX = 1;
  facingY = 0;
  private moved = false;
  private dashUntil = -Infinity;
  private dashDirX = 1;
  private dashDirY = 0;
  private playerKbX = 0;
  private playerKbY = 0;
  private playerSlowUntil = -Infinity;
  rootedUntil = -Infinity;
  private hurtTexUntil = -Infinity;
  private revivesLeft = 0;
  rerollsLeft = 0;
  pet!: Pet;
  petKills = 0;
  petHeals = 0;
  /** 玩家光环减速（Joanna 唠叨光环；耳塞遗物免疫） */
  auraSlowUntil = -Infinity;
  /** 需求便签叠层（小 Dave；跑动甩掉） */
  stickyStacks = 0;
  private stickyShakeDist = 0;
  private stickySprites: Phaser.GameObjects.Image[] = [];

  // 实体池
  enemies: Enemy[] = [];
  private enemyGroup!: Phaser.GameObjects.Group;
  projectiles: Projectile[] = [];
  private patches: Patch[] = [];
  private mines: Mine[] = [];
  coins: CoinDrop[] = [];
  private pigs: PigMissile[] = [];
  private orbitBugs: Phaser.GameObjects.Image[] = [];
  private orbitAngle = 0;
  private skullPool: Phaser.GameObjects.Image[] = [];
  private worldSprites = new Set<Phaser.GameObjects.Image>();

  // chunk 渲染（装饰对象池随 despawn 回收）
  private chunkDecor = new Map<string, Phaser.GameObjects.Image[]>();
  private decoPool: Phaser.GameObjects.Image[] = [];
  private bgA!: Phaser.GameObjects.TileSprite;
  private bgB!: Phaser.GameObjects.TileSprite;
  private nightRect!: Phaser.GameObjects.Rectangle;
  currentDistrict: DistrictId = 'longwood';

  // 运行数据
  kills = 0;
  gold = 0;
  goldEarnedTotal = 0;
  goldSpentTotal = 0;
  private levelUpQueued = 0;
  ended = false;
  hitstopFrames = 0;
  private lastHitBy = '';
  private shownHints = new Set<string>();
  /** 死亡敌人的黑板延迟到帧末 flush 后回收（击杀触发器要读状态） */
  private pendingRelease: number[] = [];
  private overlayPending = false;
  cardPicks: CardPick[] = [];
  private runStats = new Map<StatKey, number>();
  private landmarkLimits: LandmarkLimits = {};
  bossesDefeated: string[] = [];
  private pigFoundThisRun = false;
  private uhaul: Phaser.GameObjects.Image | null = null;

  // HUD
  private hud!: Phaser.GameObjects.Graphics;
  /** 受击屏边红晕（Task 17，替代全屏 flash） */
  private hurtVignette: Phaser.GameObjects.Image | null = null;
  /** 火鸡环境音下次触发（Boss 战外点缀） */
  private nextGobbleAt = 6;
  private weatherIcon!: Phaser.GameObjects.Image;
  private cupIcon!: Phaser.GameObjects.Image;
  private cupLabel!: Phaser.GameObjects.Text;
  private sourceChips: { frame: Phaser.GameObjects.Rectangle; img: Phaser.GameObjects.Image }[] = [];
  private timeText!: Phaser.GameObjects.Text;
  private goldText!: Phaser.GameObjects.Text;
  private killText!: Phaser.GameObjects.Text;
  private trayText!: Phaser.GameObjects.Text;
  private comboText!: Phaser.GameObjects.Text;
  private districtText!: Phaser.GameObjects.Text;
  private weatherText!: Phaser.GameObjects.Text;
  private buffText!: Phaser.GameObjects.Text;
  private cursors!: Phaser.Types.Input.Keyboard.CursorKeys;
  private keys!: Record<string, Phaser.Input.Keyboard.Key>;

  private pauseReasons = new Set<string>();

  constructor() {
    super('Game');
  }

  create(data: { seed?: string; daily?: boolean; homeBuffs?: ExtraMods }) {
    this.resetState();
    // Task 15/16 接口对接：每日挑战标记 + 家场景摸猫 buff（结算/开局面板消费）
    this.dailyRun = !!data.daily;
    this.homeBuffMods = { ...(data.homeBuffs ?? {}) };
    this.rng = initRunRng(data.seed);
    const save = saveStore.load();

    this.origin = new FloatingOrigin();
    this.sm = new StatusManager();
    this.dp = new DamagePipeline();
    this.engine = new EffectEngine(this.sm, this.rng, this.makeRuntime());
    this.director = new SpawnDirector(new Rng(`${this.rng.next()}|spawn`));
    this.weapons = new WeaponSystem();
    this.hash = new SpatialHash<Enemy>(72);
    this.dmgNums = new DamageNumbers(this);
    this.dash = new DashSystem();
    this.combo = new ComboSystem();
    this.posture = new PostureSystem();
    this.marks = new MarkCluster();
    this.tracker = new StatTracker(saveStore);
    this.unlocks = new UnlockRegistry();
    this.bonds = new BondSystem();
    this.weather = new WeatherSystem(new Rng(`${this.rng.next()}|weather`), save.settings.weatherUnlocked);
    this.worldEvents = new WorldEventSystem(new Rng(`${this.rng.next()}|events`));
    this.pool = new BlessingPool(this.rng, this.unlocks.unlockedBlessingIds(save));
    this.chunks = new ChunkMap(`${this.rng.next()}`, this.buildChunkTables(save));
    this.landmarkLimits = {};
    for (const lm of LANDMARKS) {
      if (Number.isFinite(lm.limitPerRun)) this.landmarkLimits[lm.id] = lm.limitPerRun;
    }
    this.landmarkSys = new LandmarkSystem(this.landmarkLimits, this.rng);

    // ── 局外注入：网购/家具/羁绊/护符/爱心便当 ──
    const furn = new FurnitureSystem().runStartMods(save);
    const bondPassives = this.bonds.passives(save);
    this.charmId = save.charms.equipped;
    this.stats = computeStats(save, [], this.collectExtras());
    this.hp = this.stats.maxHp;
    this.revivesLeft = this.stats.revives;
    this.rerollsLeft = this.stats.rerolls;
    this.gold = furn.mods.startGold ?? 0;
    this.shield = furn.mods.startShield ?? 0;
    if (furn.mods.dashCdPct) this.dash.rechargeSec *= 1 - furn.mods.dashCdPct;
    this.reviveHpPct = furn.mods.reviveHpPct ?? 0.5;
    this.firstRollScience = furn.hooks.includes('firstRollScience');
    this.startTakeoutTea = furn.hooks.includes('startTakeoutTea');
    if (hasBento(save)) {
      this.rerollsLeft += 1;
      this.bentoTea = true;
      this.time.delayedCall(600, () => this.toast('“头头辛苦了” —— 爱心便当已送达（重掷 +1）'));
    }
    if (Object.keys(this.homeBuffMods).length > 0) {
      this.time.delayedCall(1100, () => this.toast('来自家里的猫猫祝福，本局生效 ✨'));
    }
    if (this.charmId === 'pajamaPig') this.iframeUntil = 3; // 开局 3 秒无敌
    this.petHealMult = (furn.mods.petHealMult ?? 1) * (1 + (bondPassives.petHealPct ?? 0));
    this.petAssistLevel = furn.mods.petAssistLevel ?? 0;
    this.bondPassives = bondPassives;
    this.dmgNums.enabled = !save.settings.lowFx;

    // ── 世界渲染 ──
    this.bgA = this.add.tileSprite(0, 0, 1280, 720, 'ground_longwood').setOrigin(0).setScrollFactor(0).setDepth(0);
    this.bgB = this.add.tileSprite(0, 0, 1280, 720, 'ground_longwood').setOrigin(0).setScrollFactor(0).setDepth(0.5).setAlpha(0);
    this.nightRect = this.add.rectangle(640, 360, 1280, 720, 0x0a1030).setScrollFactor(0).setDepth(800).setAlpha(0);

    this.player = this.add.sprite(0, 0, 'toutou_idle', 0).setDepth(20);
    this.player.play('toutou-idle');
    this.shieldSprite = this.add.image(0, 0, 'bubble72').setDepth(21).setTint(0x9fd6e0).setVisible(false);
    this.pet = new Pet(this, -40, 20);
    if (this.petAssistLevel > 0) this.pet.system.setPower(0.3 * this.petAssistLevel);
    this.pet.system.setHealMult(this.petHealMult);
    this.cameras.main.startFollow(this.player, true, 0.12, 0.12);
    this.cameras.main.setBackgroundColor('#101418');

    this.enemyGroup = this.add.group({ classType: Enemy, maxSize: MAX_ENEMIES, runChildUpdate: false });
    this.director.onEvent = (e) => this.onTimelineEvent(e.kind, e.bossId);

    // 子控制器
    this.tea = new TeaController(this);
    this.landmarks = new LandmarkController(this);
    this.bossDirector = new BossDirector(this);
    if (this.startTakeoutTea) this.tea.grantRandomTakeout('冰箱里的存货');
    if (this.bentoTea) this.tea.applyRandomBuff('爱心便当奶茶');

    this.applyWeather(true);
    this.createHud();
    this.setupInput();
    this.setupAutoPause();
    this.incStat('runs');

    audio.startAmbient();
    this.events.once('shutdown', () => audio.stopAmbient());
  }

  private reviveHpPct = 0.5;
  /** 每日挑战局（HomeScene 传入，结算页写 daily.best） */
  private dailyRun = false;
  /** 家场景摸猫 buff（下局生效，collectExtras 注入） */
  private homeBuffMods: ExtraMods = {};
  private firstRollScience = false;
  private startTakeoutTea = false;
  private bentoTea = false;
  private petHealMult = 1;
  private petAssistLevel = 0;
  private bondPassives: Record<string, number> = {};

  private resetState() {
    this.gameTime = 0;
    this.statusTickAt = 0;
    this.statFlushAt = 0;
    this.kills = 0;
    this.gold = 0;
    this.goldEarnedTotal = 0;
    this.goldSpentTotal = 0;
    this.xp = 0;
    this.level = 1;
    this.shield = 0;
    this.levelUpQueued = 0;
    this.ended = false;
    this.enemies = [];
    this.projectiles = [];
    this.patches = [];
    this.mines = [];
    this.coins = [];
    this.pigs = [];
    this.orbitBugs = [];
    this.orbitAngle = 0;
    this.skullPool = [];
    this.worldSprites = new Set();
    this.chunkDecor = new Map();
    this.decoPool = [];
    this.modifierInstances = [];
    this.nibenStacks = 0;
    this.contractMods = { spawnRateMult: 1, goldMult: 1, damageTakenMult: 1, teaPriceMult: 1, allStatsPct: 0, noReroll: false };
    this.relicsOwned = [];
    this.signedContracts = [];
    this.weatherExtras = {};
    this.iframeUntil = 0; // 关键：不重置会把上一局的死亡时刻带进来（前作坑：跨局无敌）
    this.hitstopFrames = 0;
    this.dashUntil = -Infinity;
    this.playerKbX = 0;
    this.playerKbY = 0;
    this.playerSlowUntil = -Infinity;
    this.rootedUntil = -Infinity;
    this.hurtTexUntil = -Infinity;
    this.auraSlowUntil = -Infinity;
    this.stickyStacks = 0;
    this.stickyShakeDist = 0;
    this.stickySprites = [];
    this.lastHitBy = '';
    this.shownHints.clear();
    this.pendingRelease = [];
    this.overlayPending = false;
    this.cardPicks = [];
    this.runStats = new Map();
    this.bossesDefeated = [];
    this.pigFoundThisRun = false;
    this.uhaul = null;
    this.petKills = 0;
    this.petHeals = 0;
    this.moved = false;
    this.facingX = 1;
    this.facingY = 0;
    this.currentDistrict = 'longwood';
    this.lastDebuffImmuneAt = -Infinity;
    this.hurtVignette = null;
    this.nextGobbleAt = 6;
    this.pauseReasons.clear();
    // 跨局残留三兄弟（发布前审查）：场景实例在 scene.start 重开时复用，类字段初始化只在构造时执行
    this.nibenTotalRun = 0; // 不清会把上一局的“你笨”次数累进 save.stats.nibenTotal / 结算页
    this.lastHurtAt = -Infinity; // 不清则泥地滚滚护符在新局开头长期误判“1 秒内再次受击”
    this.petCheckAt = 0; // 不清则新局宠物炸毛检测要等 gameTime 追上上一局的时间戳
  }

  // ─────────────────────────── chunk 内容表 ───────────────────────────

  private buildChunkTables(save: { unlocked: string[] }): ChunkContentTables {
    // 基准权重：teashop ≈ 50% 地标（landmarks.ts TEASHOP_SHARE），freq 档位换算
    const baseWeights: Record<string, number> = {
      teashop: 10, dunkin: 4, mailbox: 0.7, fenway: 0.7, swanBoat: 0.7,
      mitDome: 0.7, tStation: 1.2, quincyMarket: 0.7, traderJoes: 0.7, dfci: 0.7,
    };
    const brandBase = TEA_SHOPS.filter((s) => s.id !== 'dunkin' && !s.unlockable).map((s) => s.id);
    const brandUnlockable = TEA_SHOPS.filter((s) => s.unlockable).map((s) => s.id);
    return {
      landmarkWeights: (district) => {
        const out = { ...baseWeights };
        const mult = DISTRICT_BY_ID.get(district)?.landmarkWeightMult ?? {};
        for (const [k, m] of Object.entries(mult)) out[k] = (out[k] ?? 0) * m;
        // 特殊日期：邮筒必刷且发光（spec §8.4）——今天有日期信时权重大幅上调
        if (this.landmarks?.hasDateLetterToday()) out.mailbox = 6;
        return out;
      },
      teaBrands: () => [
        ...brandBase,
        ...brandUnlockable.filter((id) =>
          save.unlocked.some((u) => u === `u_${id}`)),
      ],
      decorationKeys: (district) => DISTRICT_BY_ID.get(district)?.decorations ?? ['deco_lantern'],
    };
  }

  // ─────────────────────────── 输入与暂停 ───────────────────────────

  private setupInput() {
    this.cursors = this.input.keyboard!.createCursorKeys();
    this.keys = this.input.keyboard!.addKeys('W,A,S,D,Q,ESC,SPACE') as Record<string, Phaser.Input.Keyboard.Key>;
    this.keys.ESC.on('down', () => this.togglePauseMenu());
    this.keys.SPACE.on('down', () => this.tryDash());
    this.keys.Q.on('down', () => this.tea.useTakeout());
  }

  private setupAutoPause() {
    // 自动化测试模式：跳过失焦暂停（预览标签页后台时 RAF 停转，用泵帧驱动）
    if (new URLSearchParams(location.search).has('test')) return;
    const onHide = () => {
      if (document.hidden) this.pauseGame('focus');
    };
    const onBlur = () => this.pauseGame('focus');
    const onFocus = () => this.resumeGame('focus');
    document.addEventListener('visibilitychange', onHide);
    this.game.events.on(Phaser.Core.Events.BLUR, onBlur);
    this.game.events.on(Phaser.Core.Events.FOCUS, onFocus);
    this.events.once('shutdown', () => {
      document.removeEventListener('visibilitychange', onHide);
      this.game.events.off(Phaser.Core.Events.BLUR, onBlur);
      this.game.events.off(Phaser.Core.Events.FOCUS, onFocus);
    });
  }

  pauseGame(reason: string) {
    if (this.ended) return;
    this.pauseReasons.add(reason);
    if (!this.scene.isPaused('Game')) {
      this.scene.pause('Game');
      audio.setPaused(true);
    }
  }

  resumeGame(reason: string) {
    this.pauseReasons.delete(reason);
    if (this.pauseReasons.size === 0 && this.scene.isPaused('Game')) {
      this.scene.resume('Game');
      audio.setPaused(false);
      this.dmgNums.enabled = !saveStore.load().settings.lowFx;
    }
  }

  private togglePauseMenu() {
    if (this.scene.isPaused('Game')) return;
    this.pauseGame('menu');
    this.scene.launch('PauseMenu', { game: this });
  }

  overlayClosed() {
    this.overlayPending = false;
  }

  get isOverlayPending(): boolean {
    return this.overlayPending;
  }

  // ─────────────────────────── juice 开关（Task 17） ───────────────────────────

  /** 全部镜头震动统一走这里：settings.shake 关闭时静默跳过 */
  shake(duration: number, intensity: number) {
    if (saveStore.load().settings.shake) this.cameras.main.shake(duration, intensity);
  }

  /** 低特效开关：粒子/残影类纯装饰演出一并关闭（伤害数字已单独接管） */
  get lowFx(): boolean {
    return saveStore.load().settings.lowFx;
  }

  // ─────────────────────────── 主循环 ───────────────────────────

  update(_time: number, deltaMs: number) {
    if (this.ended) return;
    if (this.hitstopFrames > 0) {
      this.hitstopFrames--; // 微时停：整个世界冻结（完美闪避 0.5s / 处决 2 帧）
      return;
    }
    const dt = Math.min(deltaMs, 50) / 1000;
    this.gameTime += dt;
    const now = this.gameTime;

    this.dash.update(now);
    this.updatePlayer(dt);
    this.updateWorld();
    this.hash.rebuild(this.enemies.filter((e) => e.active));

    // 刷怪（浮动原点下 spawn 环以玩家渲染坐标为心）
    const alive = this.enemies.reduce((n, e) => n + (e.active ? 1 : 0), 0);
    for (const req of this.director.update(now, dt, alive, MAX_ENEMIES)) {
      this.spawnEnemy(req.type, undefined, undefined, req.affixId);
    }

    this.updateEnemies(dt);
    this.updatePet(dt);
    this.updateWeapons();
    this.updateOrbit(dt);
    this.updatePatches();
    this.updateMines();
    this.updatePigs(dt);
    this.updateProjectiles(dt);
    this.updateCoins(dt);
    this.landmarks.update(dt, now);
    this.bossDirector.update(dt, now);
    this.tea.update(now);
    this.maybeGobble(now);

    // 世界事件（Storrowed!）
    for (const ev of this.worldEvents.update(now)) {
      if (ev.script === 'storrowed') this.runStorrowed(ev.params);
    }
    // 一日四季小天气重掷
    if (this.weather.update(now)) {
      this.applyWeather(false);
      this.toast(`天气突变 —— ${this.weather.active.nameZh}`);
    }

    // 状态 tick（每 0.25s）
    if (now >= this.statusTickAt) {
      this.statusTickAt = now + 0.25;
      this.tickStatuses(0.25);
      this.marks.prune(now);
    }

    this.engine.update(now);
    this.engine.flush();
    // flush 完成后再回收死亡敌人的黑板（状态/分群/韧性一起收）
    for (const id of this.pendingRelease) {
      this.sm.release(id);
      this.marks.release(id);
      this.posture.release(id);
    }
    this.pendingRelease.length = 0;

    if (now >= this.statFlushAt) {
      this.statFlushAt = now + 10;
      this.flushStats();
    }

    this.updateDayNight();
    this.updateHud();

    if (this.levelUpQueued > 0 && !this.overlayPending && !this.ended) {
      this.levelUpQueued--;
      this.openLevelUp();
    }
  }

  // ─────────────────────────── 玩家 ───────────────────────────

  private updatePlayer(dt: number) {
    const now = this.gameTime;
    let dx = 0;
    let dy = 0;
    if (now >= this.rootedUntil) {
      if (this.cursors.left.isDown || this.keys.A.isDown) dx -= 1;
      if (this.cursors.right.isDown || this.keys.D.isDown) dx += 1;
      if (this.cursors.up.isDown || this.keys.W.isDown) dy -= 1;
      if (this.cursors.down.isDown || this.keys.S.isDown) dy += 1;
    }
    this.moved = dx !== 0 || dy !== 0;
    const dashing = now < this.dashUntil;

    if (dashing) {
      const dashPct = 1 + (this.charmId === 'springPig' ? (CHARM_BY_ID.get('springPig')!.passive.value ?? 0) : 0);
      const speed = (DASH_DISTANCE * dashPct) / DASH_INVULN;
      this.player.x += this.dashDirX * speed * dt;
      this.player.y += this.dashDirY * speed * dt;
      // 冲刺撞击（蝶泳爆发升阶 dashDamage / 霜鬃冲撞者护符 dashChill）
      const p = this.weapons.paramsOf('freestyle');
      for (const t of this.hash.query(this.player.x, this.player.y, 34)) {
        const e = t as Enemy;
        const key = 'dashHit';
        if (now < (e.contactCooldowns.get(key) ?? 0)) continue;
        e.contactCooldowns.set(key, now + 0.6);
        if (this.charmId === 'frostMane') this.applyStatusTo(e, 'chill', 1, 1);
        if (p?.dashDamage) this.dealDamage(e, p.dashDamage, 'frost', 0);
      }
    } else if (this.moved) {
      const len = Math.hypot(dx, dy);
      let speed = this.stats.moveSpeed;
      if (now < this.playerSlowUntil) speed *= 0.7;
      if (now < this.auraSlowUntil) speed *= 0.65;
      speed *= 1 - Math.min(0.5, this.stickyStacks * 0.1); // 需求便签叠层减速
      if (this.weather.effects().globalSlippery && !this.weapons.has('iceStep') && !this.weapons.has('freestyle')) {
        speed *= 0.85; // 暴雪湿滑（运动系冰面技能免疫）
      }
      if (now < this.dashUntil + 1.5) speed *= 1 + this.stats.dashSpeedPct; // 冲刺后余速（韧带拉伸）
      const mx = (dx / len) * speed * dt;
      const my = (dy / len) * speed * dt;
      this.player.x += mx;
      this.player.y += my;
      // 需求便签甩落：累计跑动距离
      if (this.stickyStacks > 0) {
        this.stickyShakeDist += Math.hypot(mx, my);
        if (this.stickyShakeDist >= 200) {
          this.stickyShakeDist = 0;
          this.stickyStacks--;
          this.refreshStickyVisual();
        }
      }
      this.facingX = dx / len;
      this.facingY = dy / len;
      if (dx !== 0) this.player.setFlipX(dx < 0);
    }
    // 击退衰减
    this.player.x += this.playerKbX * dt;
    this.player.y += this.playerKbY * dt;
    this.playerKbX *= 0.82;
    this.playerKbY *= 0.82;

    // 贴图状态机：hurt > dash > walk/idle
    if (now < this.hurtTexUntil) {
      if (this.player.anims.isPlaying) this.player.stop();
      if (this.player.texture.key !== 'toutou_hurt') this.player.setTexture('toutou_hurt');
    } else if (dashing) {
      if (this.player.anims.isPlaying) this.player.stop();
      if (this.player.texture.key !== 'toutou_dash') this.player.setTexture('toutou_dash', 0);
      this.player.setFrame(Math.floor(now * 10) % 2);
    } else if (this.moved) {
      if (this.player.anims.getName() !== 'toutou-walk' || !this.player.anims.isPlaying) this.player.play('toutou-walk', true);
    } else {
      if (this.player.anims.getName() !== 'toutou-idle' || !this.player.anims.isPlaying) this.player.play('toutou-idle', true);
    }

    this.player.setDepth(this.relDepth(this.player.y));
    this.shieldSprite.setVisible(this.shield > 0).setPosition(this.player.x, this.player.y);
    for (let i = 0; i < this.stickySprites.length; i++) {
      this.stickySprites[i].setPosition(this.player.x - 20 + i * 14, this.player.y - 34).setDepth(this.player.depth + 1);
    }
  }

  private tryDash() {
    if (this.ended || this.scene.isPaused('Game')) return;
    const now = this.gameTime;
    if (now < this.rootedUntil) return;
    if (!this.dash.tryDash(now)) return;
    this.dashUntil = now + DASH_INVULN;
    // 冲刺方向 = 当前输入方向，无输入用面朝
    let dx = 0;
    let dy = 0;
    if (this.cursors.left.isDown || this.keys.A.isDown) dx -= 1;
    if (this.cursors.right.isDown || this.keys.D.isDown) dx += 1;
    if (this.cursors.up.isDown || this.keys.W.isDown) dy -= 1;
    if (this.cursors.down.isDown || this.keys.S.isDown) dy += 1;
    const len = Math.hypot(dx, dy);
    this.dashDirX = len > 0 ? dx / len : this.facingX;
    this.dashDirY = len > 0 ? dy / len : this.facingY;
    this.incStat('dash_count');
    audio.sweep();
    // 残影（低特效关闭）
    if (!this.lowFx) {
      const ghost = this.add.image(this.player.x, this.player.y, 'toutou_dash', 0)
        .setAlpha(0.5).setDepth(this.player.depth - 1).setFlipX(this.player.flipX);
      this.tweens.add({ targets: ghost, alpha: 0, duration: 260, onComplete: () => ghost.destroy() });
    }
  }

  /** 完美闪避（spec §6）：0.5s 微时停 + 周围 120px 施 lectured，只奖不罚 */
  private perfectDodge() {
    const now = this.gameTime;
    this.hitstopFrames = 30; // ≈0.5s @60fps
    for (const t of this.hash.query(this.player.x, this.player.y, 120)) {
      this.applyStatusTo(t as Enemy, 'lectured', 1, 1);
    }
    // 微时停 + 径向双波纹（第二道低特效时省略）
    const ring = this.add.image(this.player.x, this.player.y, 'ring64').setTint(0xffe082).setDepth(40).setScale(0.4);
    this.tweens.add({ targets: ring, scale: 3.6, alpha: 0, duration: 420, onComplete: () => ring.destroy() });
    if (!this.lowFx) {
      const ring2 = this.add.image(this.player.x, this.player.y, 'ring64').setTint(0xffffff).setDepth(40).setScale(0.2).setAlpha(0.7);
      this.tweens.add({ targets: ring2, scale: 5.4, alpha: 0, duration: 560, delay: 70, onComplete: () => ring2.destroy() });
    }
    this.toast('完美闪避！');
    audio.dodgeChime();
    this.incStat('perfect_dodges');
    this.engine.emit({ type: 'ON_PERFECT_DODGE', now, x: this.player.x, y: this.player.y });
  }

  // ─────────────────────────── 世界（chunk/浮动原点/背景） ───────────────────────────

  private updateWorld() {
    // 浮动原点：渲染坐标超界 → 全域平移
    const shift = this.origin.check(this.player.x, this.player.y);
    if (shift) this.shiftWorld(shift.dx, shift.dy);

    // chunk 流式生成/回收（逻辑坐标驱动）
    const lx = this.origin.toLogicalX(this.player.x);
    const ly = this.origin.toLogicalY(this.player.y);
    const { spawn, despawn } = this.chunks.update(lx, ly);
    for (const spec of spawn) this.spawnChunk(spec);
    for (const key of despawn) this.despawnChunk(key);

    // 街区切换
    const d = this.chunks.districtAt(Math.floor(lx / CHUNK_SIZE), Math.floor(ly / CHUNK_SIZE));
    if (d !== this.currentDistrict) {
      this.currentDistrict = d;
      const def = DISTRICT_BY_ID.get(d)!;
      this.director.setEnemyWeightMult(def.enemyWeightMult);
      // 地面交叉淡出（先杀旧 tween：街区边界来回横跳时避免两条 alpha tween 打架）
      this.tweens.killTweensOf(this.bgB);
      this.bgB.setTexture(this.bgA.texture.key).setAlpha(1);
      this.bgA.setTexture(def.ground);
      this.tweens.add({ targets: this.bgB, alpha: 0, duration: 700 });
      this.toast(`—— ${def.nameZh} ——`);
    }

    // 背景 tilePosition 跟相机（含原点偏移，平移瞬间无缝）
    const cam = this.cameras.main;
    this.bgA.setTilePosition(cam.scrollX + this.origin.offsetX, cam.scrollY + this.origin.offsetY);
    this.bgB.setTilePosition(cam.scrollX + this.origin.offsetX, cam.scrollY + this.origin.offsetY);

    // 装饰深度随相机重排（深度排序一律 y 相对值）
    for (const imgs of this.chunkDecor.values()) {
      for (const img of imgs) img.setDepth(this.relDepth(img.y + img.height / 2));
    }
  }

  /** 浮动原点平移：所有世界坐标实体 + 相机 + 地标系统 */
  private shiftWorld(dx: number, dy: number) {
    this.player.x += dx;
    this.player.y += dy;
    this.pet.x += dx;
    this.pet.y += dy;
    for (const e of this.enemies) {
      e.x += dx;
      e.y += dy;
    }
    for (const p of this.projectiles) {
      p.sprite.x += dx;
      p.sprite.y += dy;
    }
    for (const p of this.patches) {
      p.x += dx;
      p.y += dy;
      p.sprite.x += dx;
      p.sprite.y += dy;
    }
    for (const m of this.mines) {
      m.x += dx;
      m.y += dy;
      m.sprite.x += dx;
      m.sprite.y += dy;
    }
    for (const c of this.coins) {
      c.sprite.x += dx;
      c.sprite.y += dy;
    }
    for (const pg of this.pigs) {
      pg.sprite.x += dx;
      pg.sprite.y += dy;
    }
    for (const s of this.worldSprites) {
      s.x += dx;
      s.y += dy;
    }
    for (const imgs of this.chunkDecor.values()) {
      for (const img of imgs) {
        img.x += dx;
        img.y += dy;
      }
    }
    if (this.uhaul) {
      this.uhaul.x += dx;
      this.uhaul.y += dy;
    }
    this.landmarks.shiftOrigin(dx, dy);
    this.bossDirector.shiftOrigin(dx, dy);
    this.landmarkSys.shiftOrigin(dx, dy);
    const cam = this.cameras.main;
    cam.scrollX += dx;
    cam.scrollY += dy;
  }

  private spawnChunk(spec: ChunkSpec) {
    const baseX = spec.cx * CHUNK_SIZE - this.origin.offsetX;
    const baseY = spec.cy * CHUNK_SIZE - this.origin.offsetY;
    const imgs: Phaser.GameObjects.Image[] = [];
    for (const d of spec.decorations) {
      const img = this.decoPool.pop() ?? this.add.image(0, 0, 'decoTree');
      img.setTexture(decoTexture(d.key));
      img.setPosition(baseX + d.x, baseY + d.y).setVisible(true).setActive(true).setAlpha(0.95);
      imgs.push(img);
    }
    this.chunkDecor.set(spec.key, imgs);
    if (spec.landmark) this.landmarks.spawnLandmark(spec, baseX, baseY);
  }

  private despawnChunk(key: string) {
    const imgs = this.chunkDecor.get(key);
    if (imgs) {
      for (const img of imgs) {
        img.setVisible(false).setActive(false);
        this.decoPool.push(img);
      }
      this.chunkDecor.delete(key);
    }
    this.landmarks.despawnChunk(key);
  }

  /** 深度排序一律用 y 相对相机值（浮动原点约束：禁止绝对 y 深度） */
  relDepth(y: number): number {
    return 10 + (y - this.cameras.main.scrollY) * 0.001;
  }

  private updateDayNight() {
    const winter = this.weather.active.id === 'noreaster';
    const duskStart = winter ? WINTER_DUSK_START_PCT : DUSK_START_PCT;
    const pct = Math.min(1, this.gameTime / RUN_DURATION);
    const nightFactor = pct <= duskStart ? 0 : (pct - duskStart) / (1 - duskStart);
    const maxAlpha = winter ? 0.62 : 0.5;
    this.nightRect.setAlpha(nightFactor * maxAlpha);
    this.landmarks.setNightFactor(nightFactor);
  }

  private applyWeather(initial: boolean) {
    const fx = this.weather.effects();
    this.director.setRateMult('weather', fx.enemyRateMult ?? 1);
    this.weatherExtras = { moveSpeedPct: fx.moveSpeedPct ?? 0 };
    this.refreshStats();
    if (initial && this.weather.rolled.id !== 'overcast') {
      this.time.delayedCall(400, () => this.toast(`今日天气：${this.weather.rolled.nameZh}`));
    }
  }

  // ─────────────────────────── 刷怪与敌人 ───────────────────────────

  spawnEnemy(type: string, atX?: number, atY?: number, affixId?: string | null): Enemy | null {
    const def = ENEMIES[type];
    if (!def) return null;
    const enemy = this.enemyGroup.get() as Enemy | null;
    if (!enemy) return null;
    let x = atX;
    let y = atY;
    if (x === undefined || y === undefined) {
      const angle = this.rng.between(0, Math.PI * 2);
      const dist = 760 + this.rng.between(0, 120);
      x = this.player.x + Math.cos(angle) * dist;
      y = this.player.y + Math.sin(angle) * dist;
    }
    const affix = affixId ? (AFFIX_BY_ID.get(affixId) ?? null) : null;
    enemy.activate(def, x, y, hpScale(this.gameTime), atkScale(this.gameTime), affix);
    if (!this.enemies.includes(enemy)) this.enemies.push(enemy);
    return enemy;
  }

  /** Boss 生成（BossDirector 调用）：走同一对象池 */
  spawnBossEntity(def: EnemyDef, x: number, y: number): Enemy | null {
    const enemy = this.enemyGroup.get() as Enemy | null;
    if (!enemy) return null;
    enemy.activateBoss(def, x, y, 1.15);
    if (!this.enemies.includes(enemy)) this.enemies.push(enemy);
    return enemy;
  }

  private updateEnemies(dt: number) {
    const now = this.gameTime;
    const px = this.player.x;
    const py = this.player.y;
    const fx = this.weather.effects();
    let skullIdx = 0;

    for (const e of this.enemies) {
      if (!e.active) continue;

      // 标记视觉（破防金色 > 词缀 tint > 已标记紫）：broken 期间 Boss 通体镀金（spec §6 破防演出）
      const wantTint = e.isBoss && this.sm.has(e, 'broken') ? 0xffd54f
        : e.affix ? e.affix.tint : this.sm.has(e, 'marked') ? 0xcbb3f0 : 0xffffff;
      if (e.baseTint !== wantTint) {
        e.baseTint = wantTint;
        e.restoreTint();
      }

      // 减速汇总
      if (this.sm.has(e, 'chill')) e.slowMult = 1 - (e.isBoss ? CHILL_SLOW_BOSS : CHILL_SLOW);
      else e.slowMult = 1;
      if (fx.globalSlippery && !e.isBoss) e.slowMult *= 0.65;

      const stunned = now < e.stunnedUntil || this.posture.isStunned(e.id, now);
      let distToPlayer = Math.hypot(px - e.x, py - e.y);
      // 无限地图：被甩开太远的小兵重定位到玩家前方环（保持压力，防实体泄漏）
      if (!e.isBoss && !e.fleeing && distToPlayer > 1500) {
        const a = this.rng.between(0, Math.PI * 2);
        const r = 780 + this.rng.between(0, 100);
        e.x = px + Math.cos(a) * r;
        e.y = py + Math.sin(a) * r;
        distToPlayer = r;
      }
      let moving = false;

      if (!stunned && !e.isBoss) {
        moving = this.updateEnemyBehavior(e, dt, now, px, py, distToPlayer);
      }

      e.animate(dt, moving);
      e.setDepth(this.relDepth(e.y));

      // 处决线骷髅标（spec §6 处决反馈包）
      if (
        !e.isBoss && !e.flags.noExecute && this.sm.has(e, 'wither') &&
        e.hp / e.maxHp < this.execLineFor(e) && skullIdx < 16
      ) {
        const skull = this.skullPool[skullIdx] ?? (this.skullPool[skullIdx] = this.add.image(0, 0, 'skull28').setScale(0.6).setTint(0xffe082).setDepth(700));
        skull.setVisible(true).setPosition(e.x, e.y - e.radius - 16);
        skullIdx++;
      }

      // 接触伤害
      if (!stunned && distToPlayer < e.radius + 12) this.touchPlayer(e);
    }
    for (let i = skullIdx; i < this.skullPool.length; i++) this.skullPool[i].setVisible(false);
  }

  /** 小兵行为（含词缀/海鸥/远程/尾迹）；返回是否在移动 */
  private updateEnemyBehavior(e: Enemy, dt: number, now: number, px: number, py: number, distToPlayer: number): boolean {
    let moving = false;
    const b = e.def.behavior;
    const affixB = e.affix?.behavior;

    // 海鸥：叼金币 AI（spec §7.1）
    if (b === 'steal_gold') {
      if (e.fleeing) {
        // 逃逸：远离玩家
        const d = distToPlayer || 1;
        e.x += ((e.x - px) / d) * e.baseSpeed * 1.3 * dt;
        e.y += ((e.y - py) / d) * e.baseSpeed * 1.3 * dt;
        if (distToPlayer > 1100) this.releaseEnemy(e); // 赃款带走了
        return true;
      }
      let target: CoinDrop | null = null;
      let bestD = 500 * 500;
      for (const c of this.coins) {
        if (c.fake) continue;
        const d2 = (c.sprite.x - e.x) ** 2 + (c.sprite.y - e.y) ** 2;
        if (d2 < bestD) {
          bestD = d2;
          target = c;
        }
      }
      if (target) {
        const dx = target.sprite.x - e.x;
        const dy = target.sprite.y - e.y;
        const d = Math.hypot(dx, dy) || 1;
        e.x += (dx / d) * e.baseSpeed * e.slowMult * dt;
        e.y += (dy / d) * e.baseSpeed * e.slowMult * dt;
        if (d < 16) {
          e.goldHeld += target.gold;
          e.xpHeld += target.xp;
          target.sprite.destroy();
          this.coins.splice(this.coins.indexOf(target), 1);
          e.fleeing = true;
          this.hint('seagull', '海鸥叼走了金币！打下来能吐出 1.2 倍赃款');
        }
        return true;
      }
      // 无金币可抢：绕着玩家转
      const orbit = Math.atan2(e.y - py, e.x - px) + 0.8 * dt;
      const r = Math.max(180, distToPlayer - 40 * dt);
      e.x = px + Math.cos(orbit) * r;
      e.y = py + Math.sin(orbit) * r;
      return true;
    }

    // 磁力词缀：吸金币
    if (affixB === 'gold_magnet') {
      for (const c of this.coins) {
        if (c.fake) continue;
        const dx = e.x - c.sprite.x;
        const dy = e.y - c.sprite.y;
        const d = Math.hypot(dx, dy);
        if (d < 200 && d > 1) {
          c.sprite.x += (dx / d) * 150 * dt;
          c.sprite.y += (dy / d) * 150 * dt;
          if (d < 18) {
            e.goldHeld += c.gold;
            e.xpHeld += c.xp;
            c.sprite.destroy();
            this.coins.splice(this.coins.indexOf(c), 1);
            break;
          }
        }
      }
    }

    // 尾迹（大便人/臭臭词缀）：对玩家的地面危害
    if ((b === 'stink_trail' || affixB === 'stink_trail') && now >= e.nextTrailAt) {
      e.nextTrailAt = now + 0.55;
      this.spawnPatch(e.x, e.y, 26, 3, 3, 'stink', true);
    }

    // 常规追击
    let seek = true;
    if (e.def.ranged && distToPlayer < e.def.ranged.range * 0.7) seek = false;
    if (seek && distToPlayer > e.radius + 10) {
      const nx = (px - e.x) / distToPlayer;
      const ny = (py - e.y) / distToPlayer;
      e.x += nx * e.baseSpeed * e.slowMult * dt;
      e.y += ny * e.baseSpeed * e.slowMult * dt;
      moving = true;
    }
    // 分离（空间哈希斥力）
    for (const other of this.hash.query(e.x, e.y, 26)) {
      if (other === e) continue;
      const ddx = e.x - other.x;
      const ddy = e.y - other.y;
      const d = Math.hypot(ddx, ddy) || 0.01;
      if (d < 24) {
        e.x += (ddx / d) * 30 * dt;
        e.y += (ddy / d) * 30 * dt;
      }
    }
    // 击退衰减
    e.x += e.kbX * dt;
    e.y += e.kbY * dt;
    e.kbX *= 0.85;
    e.kbY *= 0.85;

    // 远程射击（搬家箱胶带）
    if (e.def.ranged && now >= e.nextShot && distToPlayer < e.def.ranged.range) {
      e.nextShot = now + e.def.ranged.interval;
      this.spawnEnemyProjectile(e);
    }

    // 大火鸡开屏击退
    if (e.def.behavior === 'fan_knockback' && distToPlayer < e.radius + 26) {
      const key = 'fan';
      if (now >= (e.contactCooldowns.get(key) ?? 0)) {
        e.contactCooldowns.set(key, now + 2.5);
        const d = distToPlayer || 1;
        this.playerKbX = ((px - e.x) / d) * 420;
        this.playerKbY = ((py - e.y) / d) * 420;
        const arc = this.add.image(e.x, e.y, 'arcRaw').setTint(0xbf8f5a).setScale(1.4).setDepth(35);
        this.tweens.add({ targets: arc, alpha: 0, duration: 300, onComplete: () => arc.destroy() });
        this.hurtPlayer(e.atk * 0.8, e, true);
      }
    }
    return moving;
  }

  private spawnEnemyProjectile(e: Enemy) {
    const dx = this.player.x - e.x;
    const dy = this.player.y - e.y;
    const d = Math.hypot(dx, dy) || 1;
    const speed = e.def.ranged!.projectileSpeed;
    const sprite = this.add.image(e.x, e.y, 'dot24').setTint(0xd7ccc8).setScale(0.7).setDepth(30);
    this.projectiles.push({
      sprite,
      vx: (dx / d) * speed,
      vy: (dy / d) * speed,
      damage: e.atk,
      damageType: 'melee',
      pierce: 0,
      statusStacks: 0,
      hit: new Set(),
      life: 4,
      fromEnemy: true,
      slowOnHit: e.def.behavior === 'ranged_tape' ? 1.5 : undefined,
    });
  }

  /** 敌方弹幕生成（BossDirector 复用） */
  spawnHostileBullet(x: number, y: number, vx: number, vy: number, damage: number, texture: string, tint: number, life = 6, scale = 1, spin = 0) {
    const sprite = this.add.image(x, y, texture).setTint(tint).setScale(scale).setDepth(30);
    this.projectiles.push({
      sprite, vx, vy, damage, damageType: 'melee', pierce: 99,
      statusStacks: 0, hit: new Set(), life, fromEnemy: true, spin,
    });
  }

  /** 接触玩家：完美闪避判定优先（只奖不罚），否则常规受伤 */
  private touchPlayer(e: Enemy) {
    const now = this.gameTime;
    if (this.dash.isInvuln(now)) {
      if (this.dash.onOverlapDuringInvuln(now) === 'perfect_dodge') this.perfectDodge();
      return;
    }
    if (now < this.iframeUntil) return;
    this.hurtPlayer(e.atk, e);
  }

  // ─────────────────────────── 宠物 ───────────────────────────

  private updatePet(dt: number) {
    const now = this.gameTime;
    const nearest = selectNearest(
      this.hash.query(this.player.x, this.player.y, 340).filter((e) => e.active),
      this.player.x,
      this.player.y,
    );
    const intent = this.pet.tick(dt, now, this.player.x, this.player.y, this.moved, nearest);
    if (intent.kind === 'attack') {
      const enemy = this.enemyById(intent.target.id);
      if (enemy) {
        const wasAlive = enemy.hp > 0;
        this.dealDamage(enemy, intent.damage * (1 + this.stats.petPowerPct), 'melee', 0, 'pet');
        if (wasAlive && !enemy.active) this.petKills++;
      }
    } else if (intent.kind === 'heal') {
      if (this.hp < this.stats.maxHp) {
        this.healPlayer(intent.amount);
        this.petHeals++;
      }
    }
    this.pet.setDepth(this.relDepth(this.pet.y));
  }

  /** 宠物被敌人碰到 → 炸毛（低频检查即可） */
  petHitCheck() {
    const near = this.hash.query(this.pet.x, this.pet.y, 20);
    if (near.length > 0 && this.pet.system.state !== 'fluffed') this.pet.system.onHit(this.gameTime);
  }

  // ─────────────────────────── 武器执行 ───────────────────────────

  private updateWeapons() {
    const now = this.gameTime;
    const orders = this.weapons.update({
      now,
      playerX: this.player.x,
      playerY: this.player.y,
      playerMoved: this.moved,
      playerDashing: now < this.dashUntil,
      facingX: this.facingX,
      facingY: this.facingY,
      cooldownPct: this.stats.cooldownPct,
      query: (x, y, r) => this.hash.query(x, y, r).filter((e) => e.active),
      all: () => this.enemies.filter((e) => e.active),
    });
    for (const o of orders) this.execOrder(o);
    if (now >= this.petCheckAt) {
      this.petCheckAt = now + 0.25;
      this.petHitCheck();
    }
  }

  private petCheckAt = 0;

  private execOrder(o: FireOrder) {
    const now = this.gameTime;
    const px = this.player.x;
    const py = this.player.y;
    switch (o.kind) {
      case 'projectile': {
        this.firePlayerProjectile(o.target.x, o.target.y, o.damage, 'bolt', 0x9fe8ff, 420, 0);
        break;
      }
      case 'volley': {
        for (let i = 0; i < o.channels; i++) {
          const a = (i / o.channels) * Math.PI * 2 + this.orbitAngle;
          this.firePlayerProjectileDir(Math.cos(a), Math.sin(a), o.damage, 'bolt', 0xb388ff, o.speed, 1);
        }
        break;
      }
      case 'sweep': {
        const targets = this.hash.query(px, py, o.radius);
        const arc = this.add.image(px, py, 'ring64').setDepth(30).setTint(0x80d8ff).setAlpha(0.85).setScale(0.4);
        this.tweens.add({ targets: arc, scale: (o.radius * 2) / 64, alpha: 0, angle: 60, duration: 260, onComplete: () => arc.destroy() });
        audio.sweep();
        const ids: number[] = [];
        for (const t of targets) {
          const e = t as Enemy;
          ids.push(e.id);
          if (o.pull) {
            const d = Math.hypot(e.x - px, e.y - py) || 1;
            e.kbX = ((px - e.x) / d) * 240;
            e.kbY = ((py - e.y) / d) * 240;
            if (o.healPerEnemy > 0) this.healPlayer(o.healPerEnemy);
          } else if (o.knockback > 0) {
            this.knockEnemy(e, px, py, o.knockback);
          }
          this.applyStatusTo(e, 'chill', 1, 0);
          this.dealDamage(e, o.damage, 'melee', 0);
        }
        this.detonate(ids, 0, 'aoe');
        break;
      }
      case 'scan': {
        // 单细胞测序：扇形标记 + 分群（spec §5.3）
        const ids = o.targets.map((t) => t.id);
        this.marks.assign(ids, now);
        const g = this.add.graphics().setDepth(34);
        g.lineStyle(2, 0xb388ff, 0.8);
        for (const t of o.targets) g.lineBetween(px, py, t.x, t.y);
        this.tweens.add({ targets: g, alpha: 0, duration: 300, onComplete: () => g.destroy() });
        for (const t of o.targets) {
          const e = this.enemyById(t.id);
          if (!e) continue;
          this.applyStatusTo(e, 'marked', 1, 0);
          if (o.params.chillOnMark) this.applyStatusTo(e, 'chill', 1, 0);
          this.dealDamage(e, o.damage, 'soul', 0);
          if (e.isBoss) this.addBossPosture(e, 8);
        }
        this.incStat('marks_applied', o.targets.length);
        break;
      }
      case 'volcano': {
        const group = this.marks.largestGroup(now);
        if (!group) break;
        let cx = 0;
        let cy = 0;
        let n = 0;
        for (const id of group.memberIds) {
          const e = this.enemyById(id);
          if (!e) continue;
          cx += e.x;
          cy += e.y;
          n++;
        }
        if (n === 0) break;
        cx /= n;
        cy /= n;
        let dmg = o.damage;
        if (o.params.bigGroupMult && n >= (o.params.bigGroupSize ?? 5)) dmg *= o.params.bigGroupMult;
        this.volcanoBlast(cx, cy, o.radius, dmg, group.memberIds);
        if (o.params.echo) {
          const echoIds = [...group.memberIds];
          this.time.delayedCall((o.params.echoDelay ?? 0.5) * 1000, () => {
            if (!this.ended) this.volcanoBlast(cx, cy, o.radius, dmg * 0.7, echoIds);
          });
        }
        break;
      }
      case 'clusterPull': {
        const group = this.marks.largestGroup(now);
        if (!group) break;
        let cx = 0;
        let cy = 0;
        let n = 0;
        const members: Enemy[] = [];
        for (const id of group.memberIds) {
          const e = this.enemyById(id);
          if (!e) continue;
          members.push(e);
          cx += e.x;
          cy += e.y;
          n++;
        }
        if (n === 0) break;
        cx /= n;
        cy /= n;
        for (const e of members) {
          const d = Math.hypot(cx - e.x, cy - e.y) || 1;
          e.kbX = ((cx - e.x) / d) * 320;
          e.kbY = ((cy - e.y) / d) * 320;
          this.dealDamage(e, o.damage, 'soul', 0);
        }
        this.drawAoe(cx, cy, o.pullRadius * 0.5, 0xb388ff);
        break;
      }
      case 'chain': {
        let fx = px;
        let fy = py;
        for (const t of o.targets) {
          this.drawZap(fx, fy, t.x, t.y, 0xffd54f);
          const enemy = this.enemyById(t.id);
          if (enemy) {
            if (o.lecturedStacks > 0) this.applyStatusTo(enemy, 'lectured', o.lecturedStacks, 0);
            this.dealDamage(enemy, o.damage, 'lightning', 0);
          }
          fx = t.x;
          fy = t.y;
        }
        break;
      }
      case 'pulse': {
        const isLecture = o.weapon === 'lecture';
        const radius = o.radius * (isLecture ? 1 + (this.bondPassives.lectureRadiusPct ?? 0) : 1);
        const ring = this.add.image(px, py, 'ring64')
          .setTint(isLecture ? 0xffd54f : 0xffcc80).setDepth(5).setScale(0.3).setAlpha(0.7);
        this.tweens.add({ targets: ring, scale: (radius * 2) / 64, alpha: 0, duration: 420, onComplete: () => ring.destroy() });
        const ids: number[] = [];
        for (const t of this.hash.query(px, py, radius)) {
          const e = t as Enemy;
          ids.push(e.id);
          if (isLecture) {
            this.applyStatusTo(e, 'lectured', o.params.lectured ?? 1, 0);
            if (e.isBoss) this.addBossPosture(e, 4);
          } else {
            const stinkDmgMult = 1 + (this.bondPassives.stinkDmgPct ?? 0);
            this.applyStatusTo(e, 'burn', this.stinkStacks(o.params.stinkStacks ?? 1), 0);
            if (o.params.joltOnTick) this.applyStatusTo(e, 'jolt', 1, 0);
            this.dealDamage(e, o.damage * stinkDmgMult, 'fire', 0);
            continue;
          }
          if (o.damage > 0) this.dealDamage(e, o.damage, 'soul', 0);
        }
        this.detonate(ids, 0, 'aoe');
        // 说教气泡演出
        if (isLecture && this.rng.chance(0.3)) {
          const bub = this.add.image(px + this.rng.between(-40, 40), py - 50, 'chatBubble').setDepth(40).setAlpha(0.9);
          this.tweens.add({ targets: bub, y: bub.y - 26, alpha: 0, duration: 700, onComplete: () => bub.destroy() });
        }
        break;
      }
      case 'trailDrop': {
        const radiusMult = this.weather.effects().slipperyRadiusMult ?? 1;
        this.spawnPatch(px, py + 6, o.radius * radiusMult, o.damage, o.life, o.trail === 'water' ? 'water' : 'ice', false);
        break;
      }
      case 'mine': {
        for (let i = 0; i < o.split; i++) {
          const ox = i === 0 ? 0 : this.rng.between(-40, 40);
          const oy = i === 0 ? 0 : this.rng.between(-40, 40);
          const sprite = this.add.image(px + ox, py + 12 + oy, 'pooMine').setDepth(4);
          this.mines.push({ sprite, x: px + ox, y: py + 12 + oy, radius: o.radius, damage: o.damage, stinkStacks: o.stinkStacks, expiresAt: now + o.life });
        }
        break;
      }
      case 'howl': {
        // 深夜嚎叫：全场减速（屏幕波纹）
        const ring = this.add.image(px, py, 'ring64').setTint(0xffcc80).setDepth(40).setScale(1).setAlpha(0.8);
        this.tweens.add({ targets: ring, scale: 26, alpha: 0, duration: 800, onComplete: () => ring.destroy() });
        for (const e of this.enemies) {
          if (!e.active) continue;
          this.applyStatusTo(e, 'chill', 1, 0);
          if (o.damage > 0) this.dealDamage(e, o.damage, 'frost', 0);
          if (e.isBoss) this.addBossPosture(e, 6);
        }
        break;
      }
      case 'dantaDash': {
        this.dantaRun(py, o.damage, o.speed);
        break;
      }
      case 'pigCharge': {
        for (let i = 0; i < o.count; i++) {
          const target = selectNearest(this.enemies.filter((e) => e.active), px, py);
          const a = target ? Math.atan2(target.y - py, target.x - px) : this.rng.between(0, Math.PI * 2);
          const jitter = i * 0.35;
          const sprite = this.add.image(px, py, 'pigMissile').setDepth(30);
          sprite.setFlipX(Math.cos(a + jitter) < 0);
          this.pigs.push({
            sprite,
            vx: Math.cos(a + jitter) * o.speed,
            vy: Math.sin(a + jitter) * o.speed,
            damage: o.damage * this.boarMult(),
            postureAdd: o.postureAdd,
            witherStacks: 1,
            life: 1.1,
            hit: new Set(),
            laneHalf: 26,
          });
        }
        break;
      }
      case 'nova': {
        this.drawAoe(px, py, o.radius, 0xf48fb1);
        const ids: number[] = [];
        for (const t of this.hash.query(px, py, o.radius)) {
          const e = t as Enemy;
          ids.push(e.id);
          this.applyStatusTo(e, 'wither', o.witherStacks, 0);
          this.dealDamage(e, o.damage * this.boarMult(), 'soul', 0);
          if (e.isBoss) this.addBossPosture(e, 10);
        }
        if (o.goldChance > 0 && this.rng.chance(o.goldChance)) this.dropCoin(px + this.rng.between(-30, 30), py + 20, 0, 4);
        this.detonate(ids, 0, 'aoe');
        break;
      }
      case 'shove': {
        // 拱地：面朝扇形击退 + 野性标记
        const ids: number[] = [];
        for (const t of this.hash.query(px + this.facingX * 60, py + this.facingY * 60, 110)) {
          const e = t as Enemy;
          ids.push(e.id);
          this.knockEnemy(e, px, py, o.knockback);
          this.applyStatusTo(e, 'wither', o.witherStacks, 0);
          this.dealDamage(e, o.damage * this.boarMult(), 'soul', 0);
        }
        const arc = this.add.image(px + this.facingX * 60, py + this.facingY * 60, 'arcRaw')
          .setTint(0xf48fb1).setRotation(Math.atan2(this.facingY, this.facingX)).setDepth(35);
        this.tweens.add({ targets: arc, alpha: 0, duration: 240, onComplete: () => arc.destroy() });
        this.detonate(ids, 0, 'aoe');
        break;
      }
      case 'wave': {
        const dx = o.target.x - px;
        const dy = o.target.y - py;
        const d = Math.hypot(dx, dy) || 1;
        const sprite = this.add.image(px, py, 'ring64').setTint(0xf48fb1).setScale(0.7).setDepth(30);
        this.projectiles.push({
          sprite,
          vx: (dx / d) * o.speed,
          vy: (dy / d) * o.speed,
          damage: o.damage * this.boarMult(),
          damageType: 'soul',
          pierce: o.pierce,
          status: 'wither',
          statusStacks: 1,
          hit: new Set(),
          life: 2.4,
          fromEnemy: false,
        });
        break;
      }
    }
  }

  /** 猪猪发卡遗物：野猪系效果 +10% */
  private boarMult(): number {
    return this.relicsOwned.some((r) => r.effect.key === 'boarPowerPct') ? 1.1 : 1;
  }

  /** 天气对臭臭叠层的修正（雨天减半/湿热加快，近似实现 §3.5） */
  private stinkStacks(base: number): number {
    const fx = this.weather.effects();
    const mult = (fx.stinkStackRateMult ?? 1) * (fx.stinkDurMult ?? 1);
    const bonus = this.charmId === 'flameHoof' ? 1 : 0; // 烈焰蹄：近似 +1 层
    return Math.max(1, Math.round(base * mult) + bonus);
  }

  private volcanoBlast(cx: number, cy: number, radius: number, dmg: number, memberIds: number[]) {
    this.drawAoe(cx, cy, radius, 0xff7a3c);
    this.shake(60, 0.002);
    const hitIds: number[] = [];
    for (const t of this.hash.query(cx, cy, radius)) {
      const e = t as Enemy;
      hitIds.push(e.id);
      this.dealDamage(e, dmg, 'fire', 0, 'volcano');
    }
    // 引爆群成员（同群去重批处理占一层 procDepth）
    this.detonate([...hitIds, ...memberIds], 0, 'volcano');
  }

  /**
   * 分群引爆批处理（spec §5.3 审查 #4）：AOE 命中集合 → MarkCluster.collectDetonations
   * → 逐单对全群成员批量结算，整体占一层 procDepth。
   */
  detonate(hitIds: number[], procDepth: number, tag: string) {
    if (procDepth >= 2 || hitIds.length === 0) return;
    const orders = this.marks.collectDetonations(hitIds, this.gameTime);
    if (orders.length === 0) return;
    const inst = this.weapons.get('scSeq');
    const dmg = inst ? magnitude(inst) * 2.2 : 10;
    const chainSplash = this.relicsOwned.some((r) => r.effect.key === 'detonateChainPlus');
    for (const order of orders) {
      for (const id of order.memberIds) {
        const e = this.enemyById(id);
        if (!e) continue;
        this.drawAoe(e.x, e.y, 40, 0xb388ff);
        this.dealDamage(e, dmg, 'fire', procDepth + 1, tag === 'volcano' ? 'volcano' : 'detonate');
        if (chainSplash) {
          for (const t of this.hash.query(e.x, e.y, 60)) {
            const se = t as Enemy;
            if (se.id !== id) this.dealDamage(se, dmg * 0.5, 'fire', procDepth + 1, 'detonate');
          }
        }
      }
    }
  }

  private firePlayerProjectile(tx: number, ty: number, damage: number, type: DamageType, tint: number, speed: number, pierce: number) {
    const dx = tx - this.player.x;
    const dy = ty - this.player.y;
    const d = Math.hypot(dx, dy) || 1;
    this.firePlayerProjectileDir(dx / d, dy / d, damage, type, tint, speed, pierce);
  }

  private firePlayerProjectileDir(nx: number, ny: number, damage: number, type: DamageType, tint: number, speed: number, pierce: number) {
    const sprite = this.add.image(this.player.x, this.player.y - 10, 'dot24').setTint(tint).setScale(0.6).setDepth(30);
    this.projectiles.push({
      sprite, vx: nx * speed, vy: ny * speed, damage, damageType: type,
      pierce, statusStacks: 0, hit: new Set(), life: 1.8, fromEnemy: false,
    });
  }

  /** 蛋挞横穿屏幕（半夜乱跑/拆家时刻） */
  private dantaRun(atY: number, damage: number, speed: number) {
    const cam = this.cameras.main;
    const fromLeft = this.rng.chance(0.5);
    const startX = fromLeft ? cam.scrollX - 80 : cam.scrollX + 1360;
    const sprite = this.add.sprite(startX, atY + this.rng.between(-60, 60), 'danta_dash', 0).setDepth(30);
    sprite.setFlipX(!fromLeft);
    const vx = fromLeft ? speed : -speed;
    const hit = new Set<number>();
    const tick = this.time.addEvent({
      delay: 16,
      repeat: 120,
      callback: () => {
        if (this.ended) {
          tick.remove();
          sprite.destroy();
          return;
        }
        sprite.x += vx * 0.016;
        sprite.setFrame(Math.floor(this.gameTime * 12) % 2);
        for (const t of this.hash.query(sprite.x, sprite.y, 46)) {
          const e = t as Enemy;
          if (hit.has(e.id)) continue;
          hit.add(e.id);
          this.knockEnemy(e, sprite.x, sprite.y - 20, 260);
          this.applyStatusTo(e, 'burn', this.stinkStacks(1), 0);
          this.dealDamage(e, damage, 'melee', 0);
        }
        if (sprite.x < cam.scrollX - 120 || sprite.x > cam.scrollX + 1420) {
          tick.remove();
          sprite.destroy();
        }
      },
    });
  }

  private updateOrbit(dt: number) {
    const inst = this.weapons.get('summonBug');
    if (!inst) {
      for (const b of this.orbitBugs) b.setVisible(false);
      return;
    }
    const p = this.weapons.paramsOf('summonBug')!;
    const count = (p.count ?? 2) + (inst.level - 1);
    while (this.orbitBugs.length < count) {
      this.orbitBugs.push(this.add.image(0, 0, 'dot24').setTint(0x8bc34a).setScale(0.55).setDepth(25));
    }
    this.orbitAngle += (p.rotSpeed ?? 2.2) * dt;
    const radius = p.radius ?? 80;
    this.orbitBugs.forEach((bug, i) => {
      if (i >= count) {
        bug.setVisible(false);
        return;
      }
      bug.setVisible(true);
      const a = this.orbitAngle + (i * Math.PI * 2) / count;
      bug.setPosition(this.player.x + Math.cos(a) * radius, this.player.y + Math.sin(a) * radius);
      for (const t of this.hash.query(bug.x, bug.y, 22)) {
        const enemy = t as Enemy;
        const nextOk = enemy.contactCooldowns.get('orbit') ?? 0;
        if (this.gameTime < nextOk) continue;
        enemy.contactCooldowns.set('orbit', this.gameTime + 0.5);
        this.dealDamage(enemy, magnitude(inst), 'lightning', 0);
      }
    });
  }

  private updatePatches() {
    const now = this.gameTime;
    for (let i = this.patches.length - 1; i >= 0; i--) {
      const p = this.patches[i];
      if (now >= p.expiresAt) {
        p.sprite.destroy();
        this.patches.splice(i, 1);
        continue;
      }
      if (now < p.nextTick) continue;
      p.nextTick = now + 0.5;
      if (p.fromEnemy) {
        // 敌方臭臭尾迹：烧玩家
        const d = Math.hypot(this.player.x - p.x, this.player.y - p.y);
        if (d < p.radius + 10 && now >= this.iframeUntil && !this.dash.isInvuln(now)) {
          this.hurtPlayer(p.damage, null, true);
        }
        continue;
      }
      for (const t of this.hash.query(p.x, p.y, p.radius)) {
        const e = t as Enemy;
        this.applyStatusTo(e, p.kind === 'stink' ? 'burn' : 'chill', 1, 0);
        if (p.damage > 0) this.dealDamage(e, p.damage, p.kind === 'stink' ? 'fire' : 'frost', 0);
        if (e.isBoss && p.kind !== 'stink') this.addBossPosture(e, 2);
      }
    }
  }

  spawnPatch(x: number, y: number, radius: number, damage: number, life: number, kind: Patch['kind'], fromEnemy: boolean) {
    const tints: Record<Patch['kind'], number> = { water: 0x4fc3f7, ice: 0xa8dfef, stink: 0x9ccc65, fire: 0xff7a3c };
    const sprite = this.add.image(x, y, 'glow64')
      .setTint(tints[kind]).setAlpha(0.45).setScale((radius * 2.2) / 64).setDepth(4);
    this.patches.push({ sprite, x, y, radius, damage, expiresAt: this.gameTime + life, nextTick: 0, kind, fromEnemy });
  }

  private updateMines() {
    const now = this.gameTime;
    for (let i = this.mines.length - 1; i >= 0; i--) {
      const m = this.mines[i];
      if (now >= m.expiresAt) {
        m.sprite.destroy();
        this.mines.splice(i, 1);
        continue;
      }
      const near = this.hash.query(m.x, m.y, m.radius * 0.6);
      if (near.length === 0) continue;
      // 触发：爆炸 AOE + 臭臭
      this.drawAoe(m.x, m.y, m.radius, 0x9ccc65);
      const ids: number[] = [];
      const stinkDmgMult = 1 + (this.bondPassives.stinkDmgPct ?? 0);
      for (const t of this.hash.query(m.x, m.y, m.radius)) {
        const e = t as Enemy;
        ids.push(e.id);
        this.applyStatusTo(e, 'burn', this.stinkStacks(m.stinkStacks), 0);
        this.dealDamage(e, m.damage * stinkDmgMult, 'fire', 0);
      }
      this.detonate(ids, 0, 'aoe');
      m.sprite.destroy();
      this.mines.splice(i, 1);
    }
  }

  private updatePigs(dt: number) {
    for (let i = this.pigs.length - 1; i >= 0; i--) {
      const pg = this.pigs[i];
      pg.life -= dt;
      pg.sprite.x += pg.vx * dt;
      pg.sprite.y += pg.vy * dt;
      pg.sprite.setScale(1 + Math.sin(this.gameTime * 20) * 0.08);
      for (const t of this.hash.query(pg.sprite.x, pg.sprite.y, pg.laneHalf)) {
        const e = t as Enemy;
        if (pg.hit.has(e.id)) continue;
        pg.hit.add(e.id);
        this.applyStatusTo(e, 'wither', pg.witherStacks, 0);
        this.knockEnemy(e, pg.sprite.x - pg.vx, pg.sprite.y - pg.vy, 140);
        this.dealDamage(e, pg.damage, 'melee', 0);
        if (e.isBoss) this.addBossPosture(e, pg.postureAdd);
      }
      if (pg.life <= 0) {
        pg.sprite.destroy();
        this.pigs.splice(i, 1);
      }
    }
  }

  private updateProjectiles(dt: number) {
    const now = this.gameTime;
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      p.sprite.x += p.vx * dt;
      p.sprite.y += p.vy * dt;
      if (p.spin) p.sprite.angle += p.spin * dt;
      let dead = p.life <= 0;
      if (p.fromEnemy) {
        const d = Math.hypot(p.sprite.x - this.player.x, p.sprite.y - this.player.y);
        if (d < 16) {
          if (this.dash.isInvuln(now)) {
            if (this.dash.onOverlapDuringInvuln(now) === 'perfect_dodge') this.perfectDodge();
            dead = true;
          } else if (now >= this.iframeUntil) {
            this.hurtPlayer(p.damage, null);
            if (p.slowOnHit) this.playerSlowUntil = now + p.slowOnHit;
            dead = true;
          }
        }
      } else {
        for (const t of this.hash.query(p.sprite.x, p.sprite.y, 20)) {
          const enemy = t as Enemy;
          if (p.hit.has(enemy.id)) continue;
          p.hit.add(enemy.id);
          if (p.status) this.applyStatusTo(enemy, p.status, p.statusStacks, 0);
          this.dealDamage(enemy, p.damage, p.damageType, 0, p.tag);
          if (p.pierce-- <= 0) {
            dead = true;
            break;
          }
        }
      }
      if (dead) {
        p.sprite.destroy();
        this.projectiles.splice(i, 1);
      }
    }
  }

  // ─────────────────────────── 金币（=经验+钱包） ───────────────────────────

  dropCoin(x: number, y: number, xp: number, gold: number, fake = false) {
    const sprite = this.add.image(x, y, fake ? 'fakeGold' : 'goldCoin').setDepth(6);
    // 散落小跳
    this.tweens.add({ targets: sprite, y: y - 10, duration: 120, yoyo: true, ease: 'Quad.easeOut' });
    this.coins.push({ id: nextCoinId++, sprite, xp, gold, fake });
  }

  private updateCoins(dt: number) {
    const px = this.player.x;
    const py = this.player.y;
    const pickupR = this.stats.pickupRadius * (1 + this.combo.tierBonus().pickupPct);
    for (let i = this.coins.length - 1; i >= 0; i--) {
      const c = this.coins[i];
      const d = Math.hypot(px - c.sprite.x, py - c.sprite.y);
      if (c.fake) {
        // 假金币：不吃磁吸，只能踩爆（spec §7.2）
        if (d < 22) {
          this.coins.splice(i, 1);
          c.sprite.destroy();
          this.bossDirector.noteFakeGold();
          if (this.relicsOwned.some((r) => r.effect.key === 'fakeGoldToReal')) {
            this.collectGold(6, 2);
            this.toast('大饼变成了真金币！');
          } else {
            this.drawAoe(px, py, 40, 0x6b8e23);
            const t = this.spawnEnemy('turkeySmall', c.sprite.x, c.sprite.y);
            if (t) this.hint('fakegold', '假金币踩爆变火鸡——画的饼不能吃');
          }
        }
        continue;
      }
      if (d < pickupR) {
        const speed = 420 * dt;
        c.sprite.x += ((px - c.sprite.x) / (d || 1)) * speed;
        c.sprite.y += ((py - c.sprite.y) / (d || 1)) * speed;
        if (d < 20) {
          this.coins.splice(i, 1);
          c.sprite.destroy();
          audio.pickup();
          this.collectGold(c.gold, c.xp);
        }
      }
    }
  }

  private collectGold(goldValue: number, xpValue: number) {
    const fxGold = this.weather.effects().goldMult ?? 1;
    const g = Math.round(goldValue * this.stats.goldGain * fxGold * this.contractMods.goldMult * (1 + this.combo.tierBonus().goldPct));
    if (g > 0) {
      this.gold += g;
      this.goldEarnedTotal += g;
      this.incStat('gold_earned', g);
    }
    if (xpValue > 0) this.gainXp(xpValue);
  }

  private gainXp(amount: number) {
    this.xp += amount;
    while (this.xp >= xpForLevel(this.level)) {
      this.xp -= xpForLevel(this.level);
      this.level++;
      this.levelUpQueued++;
    }
  }

  /** 局内消费（奶茶/TJ 福袋）；返回是否成功 */
  spendGold(amount: number): boolean {
    if (this.gold < amount) return false;
    this.gold -= amount;
    this.goldSpentTotal += amount;
    this.incStat('gold_spent', amount);
    return true;
  }

  // ─────────────────────────── 伤害/状态/死亡 ───────────────────────────

  enemyById(id: number): Enemy | null {
    return this.enemies.find((e) => e.active && e.id === id) ?? null;
  }

  applyStatusTo(enemy: Enemy, status: StatusId, stacks: number, procDepth: number) {
    if (!enemy.active) return;
    // marked：无群成员时补一个单体群（duo 测序风暴等路径）
    if (status === 'marked' && this.marks.groupOf(enemy.id) === null) {
      this.marks.assign([enemy.id], this.gameTime);
    }
    this.sm.apply(enemy, status, stacks, this.gameTime);
    if (enemy.isBoss && (status === 'chill' || status === 'marked')) this.addBossPosture(enemy, 3);
    this.engine.emit({
      type: 'ON_STATUS_APPLIED',
      now: this.gameTime,
      target: enemy,
      appliedStatus: status,
      source: { damageType: 'melee', procDepth },
      x: enemy.x,
      y: enemy.y,
    });
  }

  /** 击退 + Boss 韧性积累（击退/减速/标记类，spec §6） */
  knockEnemy(e: Enemy, fromX: number, fromY: number, force: number) {
    const d = Math.hypot(e.x - fromX, e.y - fromY) || 1;
    if (!e.isBoss) {
      e.kbX = ((e.x - fromX) / d) * force;
      e.kbY = ((e.y - fromY) / d) * force;
    }
    if (e.isBoss) this.addBossPosture(e, 10);
  }

  /** posture 只对 Boss 加（v1 约束）；破防由 BossDirector 处理演出 */
  addBossPosture(e: Enemy, amount: number) {
    if (!e.isBoss) return;
    const res = this.posture.addPosture(e.id, amount, this.gameTime);
    if (res === 'break') this.bossDirector.onPostureBreak(e);
  }

  dealDamage(enemy: Enemy, base: number, damageType: DamageType, procDepth: number, tag?: string) {
    if (!enemy.active || this.ended) return;
    // 成果护盾词缀：首击抵消，破盾眩晕（spec §7.1）
    if (enemy.shieldUp) {
      enemy.shieldUp = false;
      enemy.stunnedUntil = this.gameTime + 1.5;
      const pop = this.add.image(enemy.x, enemy.y, 'bubble72').setTint(0x42a5f5).setDepth(40);
      this.tweens.add({ targets: pop, scale: 1.6, alpha: 0, duration: 300, onComplete: () => pop.destroy() });
      return;
    }
    let critChance = this.stats.critChance;
    if (this.charmId === 'moonHum' && this.gameTime > RUN_DURATION / 2) critChance += 0.1; // 月光哼哼
    const { amount, isCrit } = this.dp.resolve(
      enemy,
      {
        base,
        atkPct: this.stats.atkPct,
        critChance,
        critMult: this.stats.critMult,
        damageType,
        source: procDepth > 0 ? 'proc' : 'player',
        procDepth,
      },
      this.sm,
      this.rng,
    );
    const final = this.bossDirector.modifyBossDamage(enemy, amount);
    this.applyHp(enemy, final, damageType, isCrit, procDepth, tag);
    // 意面叉遗物：暴击小溅射
    if (isCrit && procDepth === 0 && this.relicsOwned.some((r) => r.effect.key === 'critSplash')) {
      for (const t of this.hash.query(enemy.x, enemy.y, 60)) {
        const se = t as Enemy;
        if (se.id !== enemy.id) this.applyHp(se, final * 0.3, damageType, false, procDepth + 1, tag);
      }
    }
  }

  private applyHp(enemy: Enemy, amount: number, damageType: DamageType, isCrit: boolean, procDepth: number, tag?: string) {
    if (!enemy.active) return;
    enemy.hp -= amount;
    this.dmgNums.show(enemy.id, enemy.x, enemy.y, amount, DAMAGE_COLORS[damageType] ?? 0xffffff, isCrit, this.gameTime);
    enemy.setTintFill(0xffffff);
    const flashId = enemy.id; // 防止 60ms 内池复用后洗掉新敌人的 tint（前作坑）
    this.time.delayedCall(60, () => {
      if (enemy.active && enemy.id === flashId) enemy.restoreTint();
    });
    audio.hit();
    const src = { damageType, procDepth };
    this.engine.emit({ type: 'ON_HIT', now: this.gameTime, target: enemy, source: src, x: enemy.x, y: enemy.y });
    if (isCrit) {
      this.engine.emit({ type: 'ON_CRIT', now: this.gameTime, target: enemy, source: src, x: enemy.x, y: enemy.y });
    }
    if (enemy.hp <= 0) {
      this.killEnemy(enemy, false, procDepth, false, tag);
      return;
    }
    // 处决线（野性标记 + 血线，spec §5.2/§6）
    if (
      !enemy.flags.noExecute && !enemy.flags.noInstakill &&
      this.sm.has(enemy, 'wither') &&
      enemy.hp / enemy.maxHp < this.execLineFor(enemy)
    ) {
      this.killEnemy(enemy, true, procDepth, false, tag);
      return;
    }
    this.engine.emit({ type: 'ON_ENEMY_HP_CHANGED', now: this.gameTime, target: enemy, source: src, x: enemy.x, y: enemy.y });
  }

  private execLineFor(enemy: Enemy): number {
    const line = this.stats.executeLine + (this.bondPassives.executeLineAdd ?? 0);
    return enemy.isElite ? line / 2 : line;
  }

  killEnemy(enemy: Enemy, executed: boolean, procDepth: number, silent = false, tag?: string) {
    if (!enemy.active) return;
    const ex = enemy.x;
    const ey = enemy.y;
    const src = { damageType: 'melee' as DamageType, procDepth };
    this.kills++;
    this.incStat('kills_total');
    if (tag === 'volcano') this.incStat('kills_volcano');
    if (this.sm.has(enemy, 'burn') && tag === 'dot') this.incStat('kills_stink');

    // 连击（下班进度槽）
    const tier = this.combo.onKill(this.gameTime);
    if (tier !== null) {
      const idx = COMBO_TIERS.indexOf(tier as (typeof COMBO_TIERS)[number]);
      this.comboTierPresentation(idx, tier);
      this.engine.emit({ type: 'ON_COMBO_TIER', now: this.gameTime, x: ex, y: ey, source: src });
    }

    if (!silent) {
      // 金币掉落 = 经验 + 钱包（spec §2）；基础掉落走 EnemyDef.gold 数据字段
      const bonus = this.rng.chance(enemy.def.goldChance) ? 3 : 0;
      let goldVal = enemy.def.gold + bonus;
      let xpVal = enemy.def.xp;
      if (enemy.isElite) goldVal += 15; // 词缀精英保底金币
      // 海鸥/磁力：吐出赃款
      if (enemy.goldHeld > 0) {
        goldVal += Math.round(enemy.goldHeld * (enemy.def.lootMult ?? 1));
        xpVal += enemy.xpHeld;
      }
      if (xpVal > 0 || goldVal > 0) this.dropCoin(ex, ey, xpVal, goldVal);

      // 词缀精英死亡行为
      if (enemy.affix) this.onEliteDeath(enemy, ex, ey);
      // 搬家箱：蹦火鸡
      if (enemy.def.onDeathSpawn) {
        for (let i = 0; i < enemy.def.onDeathSpawn.count; i++) {
          this.spawnEnemy(enemy.def.onDeathSpawn.id, ex + this.rng.between(-20, 20), ey + this.rng.between(-20, 20));
        }
      }
      if (executed) this.executePresentation(enemy);
    }

    if (executed) {
      this.incStat('executes');
      this.engine.emit({ type: 'ON_EXECUTE', now: this.gameTime, target: enemy, source: src, x: ex, y: ey });
    }
    this.engine.emit({ type: 'ON_KILL', now: this.gameTime, target: enemy, source: src, x: ex, y: ey });

    const wasBoss = enemy.isBoss;
    this.pendingRelease.push(enemy.id);
    enemy.setActive(false).setVisible(false);
    this.enemyGroup.killAndHide(enemy);
    if (wasBoss) this.bossDirector.onBossKilled(enemy, ex, ey);
  }

  /** 真实伤害（绕过面板乘区与暴击；小 Dave 破盾返还的封顶语义用） */
  dealTrueDamage(enemy: Enemy, amount: number) {
    if (!enemy.active || this.ended) return;
    this.applyHp(enemy, amount, 'soul', false, 1);
  }

  /** 静默回收（海鸥逃逸/清场）：无掉落无事件 */
  releaseEnemy(enemy: Enemy) {
    if (!enemy.active) return;
    this.pendingRelease.push(enemy.id);
    enemy.setActive(false).setVisible(false);
    this.enemyGroup.killAndHide(enemy);
  }

  private onEliteDeath(enemy: Enemy, ex: number, ey: number) {
    const b = enemy.affix!.behavior;
    if (b === 'split_on_death') {
      // 巨大：死裂 2 小
      this.spawnEnemy(enemy.def.id, ex - 18, ey);
      this.spawnEnemy(enemy.def.id, ex + 18, ey);
    } else if (b === 'explode_telegraph') {
      // 自爆：红圈预警后爆炸
      const warn = this.add.image(ex, ey, 'glow64').setTint(0xff3020).setAlpha(0.4).setScale(2.8).setDepth(3);
      this.worldSprites.add(warn);
      this.tweens.add({ targets: warn, alpha: 0.7, yoyo: true, repeat: 3, duration: 100 });
      this.time.delayedCall(800, () => {
        this.worldSprites.delete(warn);
        const wx = warn.x;
        const wy = warn.y;
        warn.destroy();
        if (this.ended) return;
        this.drawAoe(wx, wy, 90, 0xff3020);
        this.shake(80, 0.004);
        const d = Math.hypot(this.player.x - wx, this.player.y - wy);
        if (d < 90 && this.gameTime >= this.iframeUntil && !this.dash.isInvuln(this.gameTime)) {
          this.hurtPlayer(enemy.atk * 1.5, null, true);
        }
      });
    }
    // 掉落：小物件遗物 + 猪玩具（charms.ts 掉率 + 保底）
    this.rollEliteLoot(ex, ey);
  }

  private rollEliteLoot(ex: number, ey: number) {
    const save = saveStore.load();
    // 小物件遗物：25% 未持有掉一件
    if (this.rng.chance(0.25)) {
      const candidates = RELICS.filter((r) => r.slot === 'trinket' && !this.relicsOwned.some((o) => o.id === r.id));
      if (candidates.length > 0) this.landmarks.spawnRelicDrop(this.rng.pick(candidates), ex, ey);
    }
    // 猪玩具：10% ×2（精英加成已含）；保底 5 局必掉（spec §8.6）
    const pity = pigPityActive(save) && !this.pigFoundThisRun;
    if (pity || this.rng.chance(0.1)) {
      const unowned = [...CHARM_BY_ID.keys()].filter((id) => !save.pigs.includes(id));
      if (unowned.length > 0) {
        const pigId = this.rng.pick(unowned);
        this.landmarks.spawnPigDrop(pigId, ex, ey);
      }
    }
  }

  /** 猪玩具拾取入库（LandmarkController 回调） */
  collectPig(pigId: string) {
    const save = saveStore.load();
    if (!save.pigs.includes(pigId)) {
      save.pigs.push(pigId);
      saveStore.persist(save);
      this.pigFoundThisRun = true;
      this.incStat('pigs_owned');
      this.toast(`获得猪玩具：${CHARM_BY_ID.get(pigId)?.nameZh ?? pigId}！`);
    }
  }

  /** 遗物拾取即生效（spec §5.8） */
  collectRelic(relic: RelicDef) {
    if (this.relicsOwned.some((r) => r.id === relic.id)) return;
    this.relicsOwned.push(relic);
    this.toast(`遗物：${relic.nameZh} —— ${relic.desc}`);
    switch (relic.effect.key) {
      case 'purchaseCdReduce':
        this.tea.purchaseCdReduce = relic.effect.value ?? 15;
        break;
      case 'tStationCdHalf':
        this.landmarkLimits.tStation = (this.landmarkLimits.tStation ?? 3) * 2; // CharlieCard：传送次数翻倍
        break;
      case 'dashChargePlus':
        this.dash.addMaxCharge(1); // 防水耳机（0.5 取整为 1，宽松处理）
        break;
    }
  }

  /** 处决反馈三件套（spec §6）：2 帧定格 + 骷髅标（updateEnemies 持续显示）+ 金币喷泉 + 专属音效 */
  private executePresentation(enemy: Enemy) {
    this.hitstopFrames = Math.max(this.hitstopFrames, 2); // 处决 2 帧定格（spec §6）
    if (!this.lowFx) {
      const ghost = this.add.image(enemy.x, enemy.y, enemy.def.sprite, 0)
        .setDepth(40).setTintFill(0xffe082).setAlpha(0.9).setScale(enemy.scaleX);
      this.tweens.add({ targets: ghost, alpha: 0, scaleY: enemy.scaleY * 1.4, duration: 300, onComplete: () => ghost.destroy() });
      // 金色星屑上抛（喷泉质感；纯视觉用 Math.random，不消耗 seeded rng）
      for (let i = 0; i < 5; i++) {
        const spark = this.add.image(enemy.x, enemy.y - 8, 'glow64')
          .setDisplaySize(12, 12).setTint(0xffe082).setBlendMode(Phaser.BlendModes.ADD).setDepth(41);
        this.tweens.add({
          targets: spark,
          x: spark.x + (Math.random() - 0.5) * 92,
          y: spark.y - 20 - Math.random() * 50,
          alpha: 0, duration: 380 + Math.random() * 180, ease: 'Cubic.easeOut',
          onComplete: () => spark.destroy(),
        });
      }
    }
    // 金币喷泉
    for (let i = 0; i < 3; i++) {
      this.dropCoin(enemy.x + this.rng.between(-24, 24), enemy.y + this.rng.between(-16, 16), 0, 1);
    }
    audio.execute();
  }

  private tickStatuses(dtSec: number) {
    const active = this.enemies.filter((e) => e.active);
    const dots = this.sm.tick(active, this.gameTime, dtSec);
    for (const d of dots) {
      const enemy = this.enemyById(d.hostId);
      if (!enemy) continue;
      enemy.hp -= d.amount;
      this.engine.emit({
        type: 'ON_ENEMY_HP_CHANGED',
        now: this.gameTime,
        target: enemy,
        source: { damageType: 'dot', procDepth: 0 },
        x: enemy.x,
        y: enemy.y,
      });
      if (enemy.hp <= 0) this.killEnemy(enemy, false, 0, false, 'dot');
    }
  }

  hurtPlayer(rawAmount: number, attacker: Enemy | null, ignoreArmorCap = false) {
    const now = this.gameTime;
    if (this.ended || now < this.iframeUntil) return;
    if (this.dash.isInvuln(now)) return; // 冲刺无敌帧
    this.iframeUntil = now + 0.5;
    let amount = Math.max(1, rawAmount - (ignoreArmorCap ? 0 : this.stats.armor));
    amount *= this.stats.damageTakenMult * this.contractMods.damageTakenMult;
    // 泥地滚滚护符：受击后 1 秒减伤（简化为固定生效窗口）
    if (this.charmId === 'mudRoller' && now < this.lastHurtAt + 1) amount *= 0.8;
    this.lastHurtAt = now;

    if (this.shield > 0) {
      const absorbed = Math.min(this.shield, amount);
      this.shield -= absorbed;
      amount -= absorbed;
    }
    if (amount <= 0) return;

    this.hp -= amount;
    this.combo.onHurt(); // 连击扣半不清零
    audio.hurt();
    this.hurtPulse(0.85); // 屏边红晕替代全屏 flash（Task 17）
    this.shake(80, 0.004);
    this.hurtTexUntil = now + 0.18;
    if (attacker && !attacker.isBoss) {
      const d = Math.hypot(attacker.x - this.player.x, attacker.y - this.player.y) || 1;
      attacker.kbX = ((attacker.x - this.player.x) / d) * 160;
      attacker.kbY = ((attacker.y - this.player.y) / d) * 160;
    }
    this.engine.emit({ type: 'ON_HURT', now, x: this.player.x, y: this.player.y });

    if (attacker) this.lastHitBy = attacker.def.nameZh;
    if (this.hp <= 0) {
      if (this.revivesLeft > 0) {
        this.revivesLeft--;
        this.hp = Math.round(this.stats.maxHp * this.reviveHpPct);
        this.iframeUntil = now + 2;
        this.cameras.main.flash(400, 200, 180, 80);
        this.toast('✦ 家庭急救包生效 —— 满血复活（一半）！ ✦');
      } else {
        this.defeat();
      }
    }
  }

  private lastHurtAt = -Infinity;

  healPlayer(amount: number) {
    this.hp = Math.min(this.stats.maxHp, this.hp + amount);
  }

  /** 外部无敌授予（出店 1.5s / 天鹅船 5s / 复活） */
  grantInvuln(sec: number) {
    this.iframeUntil = Math.max(this.iframeUntil, this.gameTime + sec);
  }

  /** 位移波强推（终 Boss push_wave / 大火鸡开屏共用击退通道） */
  pushPlayer(vx: number, vy: number) {
    this.playerKbX = vx;
    this.playerKbY = vy;
  }

  /** 无视 iframe 的持续掉血（会议邀请地面件）——不触发受击演出 */
  bleedPlayer(amount: number) {
    if (this.ended || this.gameTime < this.iframeUntil || this.dash.isInvuln(this.gameTime)) return;
    this.hp -= amount;
    this.hurtPulse(0.4); // 磨血级弱红晕
    if (this.hp <= 0) {
      this.hp = 1; // 会议不至于要命：磨到 1 血为止
    }
  }

  addShield(amount: number) {
    this.shield = Math.max(this.shield, amount);
  }

  /** OOO 自动回复遗物：60s 一次免疫 debuff（便签/减速类调用点检查） */
  tryDebuffImmune(): boolean {
    if (!this.relicsOwned.some((r) => r.effect.key === 'debuffImmuneCd')) return false;
    if (this.gameTime - this.lastDebuffImmuneAt < 60) return false;
    this.lastDebuffImmuneAt = this.gameTime;
    this.toast('“I am currently out of office.” —— debuff 已自动回复');
    return true;
  }

  /** Joanna 光环减速入口（耳塞遗物免疫） */
  applyAuraSlow(untilSec: number) {
    if (this.relicsOwned.some((r) => r.effect.key === 'auraSlowImmune')) return;
    this.auraSlowUntil = Math.max(this.auraSlowUntil, untilSec);
  }

  /** 需求便签命中（小 Dave） */
  addStickyNote() {
    if (this.tryDebuffImmune()) return;
    this.stickyStacks = Math.min(5, this.stickyStacks + 1);
    this.refreshStickyVisual();
  }

  private refreshStickyVisual() {
    while (this.stickySprites.length < this.stickyStacks) {
      this.stickySprites.push(this.add.image(0, 0, 'stickyNote').setDepth(25));
    }
    while (this.stickySprites.length > this.stickyStacks) {
      this.stickySprites.pop()!.destroy();
    }
  }

  // ─────────────────────────── 效果引擎 runtime ───────────────────────────

  private makeRuntime(): ActionRuntime {
    return {
      runAction: (action: ActionDef, event: GameEvent, mag: number, procDepth: number) => {
        this.runAction(action, event, mag, procDepth);
      },
      executeKill: (target, _event, procDepth) => {
        this.killEnemy(target as Enemy, true, procDepth);
      },
    };
  }

  private runAction(action: ActionDef, event: GameEvent, mag: number, procDepth: number) {
    const cx = event.x ?? this.player.x;
    const cy = event.y ?? this.player.y;
    switch (action.kind) {
      case 'damage': {
        const enemy = event.target as Enemy | undefined;
        if (enemy?.active) this.dealDamage(enemy, mag * (action.baseMult ?? 1), action.damageType, procDepth);
        break;
      }
      case 'aoe': {
        this.drawAoe(cx, cy, action.radius, DAMAGE_COLORS[action.damageType]);
        const ids: number[] = [];
        for (const t of this.hash.query(cx, cy, action.radius)) {
          const enemy = t as Enemy;
          ids.push(enemy.id);
          if (action.applyStatus) this.applyStatusTo(enemy, action.applyStatus, action.stacks ?? 1, procDepth);
          this.dealDamage(enemy, mag * (action.baseMult ?? 1), action.damageType, procDepth);
        }
        this.detonate(ids, procDepth, 'aoe');
        break;
      }
      case 'applyStatus': {
        const enemy = event.target as Enemy | undefined;
        if (enemy?.active) this.applyStatusTo(enemy, action.status, action.stacks, procDepth);
        break;
      }
      case 'spreadStatus': {
        for (const t of this.hash.query(cx, cy, action.radius)) {
          this.applyStatusTo(t as Enemy, action.status, action.stacks, procDepth);
        }
        break;
      }
      case 'heal': {
        this.healPlayer(mag * (action.baseMult ?? 1));
        break;
      }
      case 'custom':
        this.runCustom(action.key, event, mag, procDepth);
        break;
      case 'execute':
        break; // 引擎层已处理
    }
  }

  private runCustom(key: string, event: GameEvent, mag: number, procDepth: number) {
    const now = this.gameTime;
    const px = this.player.x;
    const py = this.player.y;
    switch (key) {
      case 'tripleAxel': {
        // 三周半跳：大范围践踏 + 全场湿滑
        this.shake(200, 0.006);
        this.drawAoe(px, py, 260, 0x4fc3f7);
        const ids: number[] = [];
        for (const t of this.hash.query(px, py, 260)) {
          const e = t as Enemy;
          ids.push(e.id);
          this.knockEnemy(e, px, py, 200);
          this.dealDamage(e, mag, 'frost', procDepth);
        }
        for (const e of this.enemies) {
          if (e.active) this.applyStatusTo(e, 'chill', 1, procDepth);
        }
        this.detonate(ids, procDepth, 'aoe');
        break;
      }
      case 'rstudioSuite': {
        // 全家桶流水线：标记 → 聚类 → 火山图三连
        const targets = this.hash.query(px, py, 320).filter((e) => e.active);
        if (targets.length === 0) break;
        const ids = targets.map((t) => t.id);
        this.marks.assign(ids, now);
        for (const t of targets) this.applyStatusTo(t as Enemy, 'marked', 1, procDepth);
        this.incStat('marks_applied', ids.length);
        this.toast('> source("pipeline.R")');
        this.time.delayedCall(400, () => {
          if (this.ended) return;
          const group = this.marks.largestGroup(this.gameTime);
          if (!group) return;
          let cx = 0;
          let cy = 0;
          let n = 0;
          for (const id of group.memberIds) {
            const e = this.enemyById(id);
            if (!e) continue;
            cx += e.x;
            cy += e.y;
            n++;
          }
          if (n === 0) return;
          cx /= n;
          cy /= n;
          for (const id of group.memberIds) {
            const e = this.enemyById(id);
            if (!e) continue;
            const d = Math.hypot(cx - e.x, cy - e.y) || 1;
            e.kbX = ((cx - e.x) / d) * 300;
            e.kbY = ((cy - e.y) / d) * 300;
          }
          this.time.delayedCall(400, () => {
            if (!this.ended) this.volcanoBlast(cx, cy, 110, mag, group.memberIds);
          });
        });
        break;
      }
      case 'refactor': {
        // 重构：删除 30% 普通敌人
        const normals = this.enemies.filter((e) => e.active && !e.isElite && !e.isBoss);
        const n = Math.floor(normals.length * mag);
        const picked = this.rng.shuffle(normals).slice(0, n);
        this.cameras.main.flash(200, 255, 213, 79);
        for (const e of picked) {
          const poof = this.add.image(e.x, e.y, 'glow64').setTint(0xffd54f).setScale(0.8).setDepth(40);
          this.tweens.add({ targets: poof, alpha: 0, scale: 0.2, duration: 300, onComplete: () => poof.destroy() });
          this.killEnemy(e, false, procDepth, true);
        }
        if (n > 0) this.toast(`重构完成：删除了 ${n} 个冗余对象`);
        break;
      }
      case 'demolition': {
        // 拆家时刻：蛋挞弹射五次
        for (let i = 0; i < 5; i++) {
          this.time.delayedCall(i * 260, () => {
            if (this.ended) return;
            this.dantaRun(this.player.y + this.rng.between(-120, 120), mag, 800);
          });
        }
        break;
      }
      case 'boarKing': {
        // 野猪王横穿战场
        const cam = this.cameras.main;
        const sprite = this.add.image(cam.scrollX - 100, py, 'pigMissile').setScale(3).setDepth(40);
        this.toast('哼哼——野猪王驾到！');
        const tick = this.time.addEvent({
          delay: 16,
          repeat: 140,
          callback: () => {
            if (this.ended) {
              tick.remove();
              sprite.destroy();
              return;
            }
            sprite.x += 700 * 0.016;
            for (const t of this.hash.query(sprite.x, sprite.y, 70)) {
              const e = t as Enemy;
              if (now < (e.contactCooldowns.get('boarKing') ?? 0)) continue;
              e.contactCooldowns.set('boarKing', now + 2);
              this.applyStatusTo(e, 'wither', 2, procDepth);
              this.dealDamage(e, mag, 'soul', procDepth);
              if (e.isBoss) this.addBossPosture(e, 30);
            }
            if (sprite.x > cam.scrollX + 1420) {
              tick.remove();
              sprite.destroy();
            }
          },
        });
        break;
      }
      case 'boarTrueForm': {
        // 真形降临：践踏 + 全场标记 + 金币雨
        this.shake(300, 0.008);
        this.drawAoe(px, py, 300, 0xf48fb1);
        const ids: number[] = [];
        for (const t of this.hash.query(px, py, 420)) {
          const e = t as Enemy;
          ids.push(e.id);
          this.applyStatusTo(e, 'wither', 2, procDepth);
          this.applyStatusTo(e, 'marked', 1, procDepth);
        }
        this.marks.assign(ids, now);
        for (const t of this.hash.query(px, py, 300)) {
          this.dealDamage(t as Enemy, mag, 'soul', procDepth);
        }
        for (let i = 0; i < 8; i++) {
          this.dropCoin(px + this.rng.between(-160, 160), py + this.rng.between(-120, 120), 0, 3);
        }
        break;
      }
      case 'labDetonate': {
        // 实验野猪 duo：处决已标记敌人 → 全群引爆
        const target = event.target as Enemy | undefined;
        if (target) this.detonate([target.id], procDepth, 'volcano');
        break;
      }
    }
  }

  // ─────────────────────────── 祝福获取 ───────────────────────────

  applyOffer(offer: Offer) {
    const def = offer.blessing;
    if (def.id === 'consolationGold') {
      this.collectGold(25, 0);
      return;
    }
    if (def.id === 'consolationHeal') {
      this.healPlayer(this.stats.maxHp * 0.3);
      return;
    }
    if (def.id === 'consolationMagnet') {
      // 吸取全场金币
      for (const c of this.coins) {
        if (!c.fake) {
          this.collectGold(c.gold, c.xp);
          c.sprite.destroy();
        }
      }
      this.coins = this.coins.filter((c) => c.fake);
      return;
    }
    this.pool.take(offer);
    const level = this.pool.owned.get(def.id) ?? 1;
    const instance: BlessingInstance = { def, level, rarity: offer.rarity };

    // 羁绊选卡记录（duo 拆两条，spec §8.3）
    if (def.god === 'duo' && def.duoPair) {
      for (const s of def.duoPair) this.cardPicks.push({ source: s, isDuo: true });
    } else {
      this.cardPicks.push({ source: def.god, isLegendary: def.legendary });
    }
    // 选卡台词
    if (def.god !== 'duo' && def.god !== 'generic' && this.rng.chance(0.5)) {
      const lines = CARD_PICK_LINES[def.god as SourceId];
      if (lines) this.toast(this.rng.pick(lines));
    }

    if (def.kind === 'weapon') {
      this.weapons.add(instance);
      // 仰泳漂流：冲刺回充加速
      const p = this.weapons.paramsOf(def.upgradeOf ?? def.id);
      if (p?.rechargeBonus) this.dash.rechargeSec = 4 / (1 + p.rechargeBonus);
    } else if (def.kind === 'modifier') {
      const existing = this.modifierInstances.findIndex((m) => m.def.id === def.id);
      if (existing >= 0) this.modifierInstances[existing] = instance;
      else this.modifierInstances.push(instance);
      // 一次性 statMods 副作用
      if (def.statMods?.dashCharges && level === 1) this.dash.addMaxCharge(def.statMods.dashCharges);
      if (def.statMods?.shield) this.addShield(def.statMods.shield);
      if (def.statMods?.petPowerPct) this.pet.system.setPower((def.statMods.petPowerPct / 0.3) * magnitude(instance));
      this.registerModifier(instance);
      this.refreshStats();
    } else {
      // triggered：你笨走 QTE 特例（无 trigger 字段）
      if (def.id === 'niben') {
        this.nibenValue = magnitude(instance);
        this.startNibenQte();
      } else {
        this.engine.removeBlessing(def.id);
        this.engine.addBlessing(instance, this.gameTime);
      }
    }
  }

  private registerModifier(instance: BlessingInstance) {
    const def = instance.def;
    if (!def.condMult) return;
    const v = def.levelValues[instance.level - 1];
    if (def.condMult.when.perStatusCount) {
      this.dp.addModifier({
        id: def.id,
        when: (t, _c, sm) => sm.statusCount(t) > 0,
        mult: 1,
        dynMult: (t, _c, sm) => 1 + sm.statusCount(t) * v,
      });
    } else if (def.condMult.when.targetHas) {
      const need = def.condMult.when.targetHas;
      this.dp.addModifier({
        id: def.id,
        when: (t, _c, sm) => need.every((s) => sm.has(t, s)),
        mult: v,
      });
    }
  }

  private collectExtras(): ExtraMods[] {
    const extras: ExtraMods[] = [this.weatherExtras, this.homeBuffMods];
    if (this.nibenStacks > 0) extras.push({ allStatsPct: this.nibenStacks * this.nibenValue });
    if (this.contractMods.allStatsPct > 0) extras.push({ allStatsPct: this.contractMods.allStatsPct });
    if (this.charmId === 'goldTooth') extras.push({ goldPct: CHARM_BY_ID.get('goldTooth')!.passive.value ?? 0.08 });
    if (this.tea) extras.push(...this.tea.statExtras());
    return extras;
  }

  refreshStats() {
    const prevMax = this.stats?.maxHp ?? 0;
    this.stats = computeStats(saveStore.load(), this.modifierInstances, this.collectExtras());
    if (prevMax > 0 && this.stats.maxHp > prevMax) this.hp += this.stats.maxHp - prevMax;
    this.hp = Math.min(this.hp, this.stats.maxHp);
  }

  /** 婉拒拿到的属性卡：pool.decline() 已入账，这里应用面板 */
  applyDeclineCard(offer: Offer) {
    const def = offer.blessing;
    if (def.id.startsWith('consolation')) {
      // 属性卡全满级时的安慰兜底也要真发货（审查记录 #6）
      this.applyOffer(offer);
      return;
    }
    if (def.kind !== 'modifier') return;
    const level = this.pool.owned.get(def.id) ?? 1;
    const instance: BlessingInstance = { def, level, rarity: offer.rarity };
    const existing = this.modifierInstances.findIndex((m) => m.def.id === def.id);
    if (existing >= 0) this.modifierInstances[existing] = instance;
    else this.modifierInstances.push(instance);
    this.registerModifier(instance);
    this.refreshStats();
  }

  private openLevelUp() {
    if (this.ended || this.overlayPending) return;
    this.overlayPending = true;
    audio.levelUp();
    let roll = this.pool.rollLevelUp();
    // 书架家具：首次三选一必含科研卡
    if (this.firstRollScience) {
      this.firstRollScience = false;
      if (!roll.offers.some((o) => o.source === 'science')) {
        for (let i = 0; i < 5 && !roll.offers.some((o) => o.source === 'science'); i++) {
          roll = this.pool.rollLevelUp();
        }
      }
    }
    this.pauseGame('levelup');
    this.scene.launch('LevelUp', {
      roll,
      game: this,
      rerolls: this.contractMods.noReroll ? 0 : this.rerollsLeft,
      useReroll: () => --this.rerollsLeft,
    });
  }

  /** 直接授予一张卡（DFCI/契约传奇/MIT 属性卡） */
  grantBlessing(id: string) {
    const def = BLESSING_BY_ID.get(id);
    if (!def) return;
    this.pool.grant(id, 1);
    const level = this.pool.owned.get(id) ?? 1;
    this.applyOfferLike({ blessing: def, rarity: 1, source: def.god, isNewSource: false, isUpgrade: false }, level);
  }

  private applyOfferLike(offer: Offer, level: number) {
    const def = offer.blessing;
    const instance: BlessingInstance = { def, level, rarity: offer.rarity };
    if (def.kind === 'weapon') {
      this.weapons.add(instance);
    } else if (def.kind === 'modifier') {
      const existing = this.modifierInstances.findIndex((m) => m.def.id === def.id);
      if (existing >= 0) this.modifierInstances[existing] = instance;
      else this.modifierInstances.push(instance);
      this.registerModifier(instance);
      this.refreshStats();
    } else if (def.trigger) {
      this.engine.removeBlessing(def.id);
      this.engine.addBlessing(instance, this.gameTime);
    }
  }

  /** 随机一件已持有科研技能 +1 级（DFCI 地标） */
  levelUpRandomScience(): string | null {
    const owned = [...this.pool.owned.keys()]
      .map((id) => BLESSING_BY_ID.get(id))
      .filter((d) => d && d.god === 'science' && (this.pool.owned.get(d.id) ?? 0) < d.maxLevel);
    if (owned.length === 0) return null;
    const def = this.rng.pick(owned)!;
    this.grantBlessing(def.id);
    return def.nameZh;
  }

  // ── 你笨 QTE（spec §8.5）──
  private nibenTotalRun = 0;

  startNibenQte() {
    this.incStat('niben_total');
    this.nibenTotalRun++;
    this.pauseGame('qte');
    this.overlayPending = true;
    this.scene.launch('Qte', { game: this, successCount: this.tracker.get('niben_counter') });
  }

  nibenResult(success: boolean) {
    if (success) {
      this.nibenStacks++;
      this.incStat('niben_counter');
      this.refreshStats();
      this.toast(`“你才笨！” —— 全属性 +${Math.round(this.nibenValue * 100)}%`);
    } else {
      this.toast('（头头蔫了 2 秒……但依然很棒）');
    }
  }

  // ─────────────────────────── 时间线事件 ───────────────────────────

  private onTimelineEvent(kind: string, bossId?: string) {
    switch (kind) {
      case 'bell': {
        this.bellRipple();
        if (bossId) this.bossDirector.onBell(bossId);
        break;
      }
      case 'breather': {
        // 11:30 喘息清场（spec §7.2）
        for (const e of this.enemies) {
          if (!e.active || e.isBoss) continue;
          const dyingId = e.id; // 捕获 id：防止池复用后误杀新敌人（前作坑）
          this.tweens.add({
            targets: e,
            alpha: 0,
            duration: 1500,
            onComplete: () => {
              if (e.active && e.id === dyingId) this.killEnemy(e, false, 2, true);
            },
          });
        }
        // 金币全场吸附
        for (const c of this.coins) {
          if (!c.fake) {
            this.collectGold(c.gold, c.xp);
            c.sprite.destroy();
          }
        }
        this.coins = this.coins.filter((c) => c.fake);
        this.cameras.main.fadeFrom(1800, 8, 6, 16);
        this.toast('11:30 —— 办公室突然安静下来……');
        break;
      }
      case 'boss': {
        this.bellRipple();
        if (bossId) this.bossDirector.onBell(bossId);
        break;
      }
    }
  }

  bellRipple() {
    audio.bell();
    const ring = this.add.image(this.player.x, this.player.y, 'ring64')
      .setDepth(950).setTint(0xc9a227).setScale(0.5).setAlpha(0.9);
    this.tweens.add({ targets: ring, scale: 30, alpha: 0, duration: 1400, onComplete: () => ring.destroy() });
  }

  // ─────────────────────────── Storrowed! 世界事件 ───────────────────────────

  private runStorrowed(params: Record<string, number>) {
    this.toast('⚠ STORROWED! 有 U-Haul 上桥了！');
    this.shake(300, 0.003);
    audio.bossRoar();
    const cam = this.cameras.main;
    const laneY = this.player.y + this.rng.between(-100, 100);
    const truck = this.add.image(cam.scrollX - 200, laneY, 'uhaul').setDepth(this.relDepth(laneY) + 5);
    this.uhaul = truck;
    const stopX = this.player.x + 380;
    const crushed = new Set<number>();
    const tick = this.time.addEvent({
      delay: 16,
      repeat: 200,
      callback: () => {
        if (this.ended) {
          tick.remove();
          truck.destroy();
          this.uhaul = null;
          return;
        }
        truck.x += 620 * 0.016;
        for (const t of this.hash.query(truck.x + 40, truck.y, params.laneWidth / 2)) {
          const e = t as Enemy;
          if (crushed.has(e.id) || e.isBoss) continue;
          crushed.add(e.id);
          this.dealDamage(e, params.crushDamage, 'melee', 0);
        }
        if (truck.x >= stopX) {
          tick.remove();
          // 卡在桥下：蹦搬家箱 + 留 20s 掩体
          this.shake(200, 0.006);
          for (let i = 0; i < params.boxCount; i++) {
            this.spawnEnemy('movingBox', truck.x + this.rng.between(-60, 60), truck.y + this.rng.between(30, 60));
          }
          this.time.delayedCall(params.coverSec * 1000, () => {
            if (this.uhaul === truck) this.uhaul = null;
            this.tweens.add({ targets: truck, alpha: 0, duration: 800, onComplete: () => truck.destroy() });
          });
        }
      },
    });
  }

  // ─────────────────────────── 统计 ───────────────────────────

  incStat(key: StatKey, n = 1) {
    this.runStats.set(key, (this.runStats.get(key) ?? 0) + n);
  }

  private flushStats() {
    for (const [key, n] of this.runStats) {
      if (n > 0) this.tracker.inc(key, n);
    }
    this.runStats.clear();
  }

  // ─────────────────────────── HUD ───────────────────────────

  /** 居中提示条（2.2s 淡出） */
  toast(msg: string) {
    const text = this.add
      .text(640, 170, msg, { fontFamily: 'serif', fontSize: '22px', color: '#e8d8a0', stroke: '#000000', strokeThickness: 4 })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(1300);
    this.tweens.add({ targets: text, alpha: 0, y: 140, duration: 2200, ease: 'Cubic.easeIn', onComplete: () => text.destroy() });
  }

  hint(key: string, msg: string) {
    if (this.shownHints.has(key)) return;
    this.shownHints.add(key);
    this.toast(msg);
  }

  // ─────────────────────────── juice 演出（Task 17） ───────────────────────────

  /** 受击屏边红晕（径向渐变纹理脉冲；纹理缺失时退回相机 flash） */
  private hurtPulse(strength: number) {
    if (!this.hurtVignette) {
      this.cameras.main.flash(90, 120, 10, 10);
      return;
    }
    this.tweens.killTweensOf(this.hurtVignette);
    this.hurtVignette.setAlpha(strength);
    this.tweens.add({ targets: this.hurtVignette, alpha: 0, duration: 380, ease: 'Cubic.easeOut' });
  }

  /** 连击档位播报：档位文字弹跳 + 递进音效（spec §6 档位 25/50/100/200） */
  private comboTierPresentation(tierIdx: number, tier: number) {
    audio.comboTier(tierIdx);
    const colors = ['#80d8ff', '#a5d6a7', '#ffd54f', '#ff8a65'];
    const label = this.add.text(640, 214, `⚡ ${tier} 连击`, {
      fontFamily: 'serif', fontSize: `${30 + tierIdx * 6}px`, color: colors[tierIdx] ?? '#ffd54f',
      stroke: '#000', strokeThickness: 6,
    }).setOrigin(0.5).setScrollFactor(0).setDepth(1300).setScale(0);
    const line = this.add.text(640, 252, COMBO_TIER_LINES[tierIdx] ?? '', {
      fontFamily: 'serif', fontSize: '18px', color: '#e8d8a0', stroke: '#000', strokeThickness: 4,
    }).setOrigin(0.5).setScrollFactor(0).setDepth(1300).setAlpha(0);
    this.tweens.add({ targets: label, scale: 1, duration: 320, ease: 'Back.easeOut' });
    this.tweens.add({ targets: line, alpha: 1, duration: 200, delay: 140 });
    this.tweens.add({
      targets: [label, line], alpha: 0, y: '-=26', duration: 500, delay: 1100, ease: 'Cubic.easeIn',
      onComplete: () => { label.destroy(); line.destroy(); },
    });
  }

  /** 破防演出（BossDirector 回调）：HUD 韧性条碎裂闪光 + 金色碎片飞溅 */
  postureBreakFx() {
    // 韧性条位置（updateHud 中 340,72,600,6）
    const flash = this.add.rectangle(640, 75, 604, 12, 0xffe082, 1).setScrollFactor(0).setDepth(1005);
    this.tweens.add({ targets: flash, alpha: 0, scaleY: 3, duration: 360, ease: 'Cubic.easeOut', onComplete: () => flash.destroy() });
    if (this.lowFx) return;
    for (let i = 0; i < 10; i++) {
      const shard = this.add.rectangle(340 + Math.random() * 600, 75, 4 + Math.random() * 8, 4, 0xe8c86a, 1)
        .setScrollFactor(0).setDepth(1005).setAngle(Math.random() * 90 - 45);
      this.tweens.add({
        targets: shard,
        x: shard.x + (Math.random() - 0.5) * 140,
        y: shard.y + 30 + Math.random() * 90,
        angle: shard.angle + (Math.random() - 0.5) * 260,
        alpha: 0,
        duration: 520 + Math.random() * 260,
        ease: 'Cubic.easeIn',
        onComplete: () => shard.destroy(),
      });
    }
  }

  /** Boss 战外的火鸡环境咯咯声（节流在 AudioSystem，另加随机间隔） */
  private maybeGobble(now: number) {
    if (now < this.nextGobbleAt) return;
    this.nextGobbleAt = now + 9 + Math.random() * 8;
    if (this.bossDirector.activeBoss?.active) return; // Boss 战内不点缀
    const hasTurkey = this.enemies.some((e) => e.active && (e.def.id === 'turkeySmall' || e.def.id === 'turkeyBig'));
    if (hasTurkey) audio.turkeyGobble();
  }

  private createHud() {
    // 受击红晕层（HUD 之上、toast 之下）
    this.hurtVignette = this.textures.exists('hurtVignette')
      ? this.add.image(640, 360, 'hurtVignette').setDisplaySize(1280, 720).setScrollFactor(0).setDepth(1200).setAlpha(0)
      : null;
    this.hud = this.add.graphics().setScrollFactor(0).setDepth(1000);
    const mono = { fontFamily: 'monospace' };
    this.timeText = this.add.text(640, 26, '', { ...mono, fontSize: '26px', color: '#e8c86a' }).setOrigin(0.5).setScrollFactor(0).setDepth(1001);
    this.goldText = this.add.text(1210, 50, '', { ...mono, fontSize: '17px', color: '#ffd54a' }).setOrigin(1, 0.5).setScrollFactor(0).setDepth(1001);
    this.killText = this.add.text(1210, 74, '', { ...mono, fontSize: '15px', color: '#c8c8c8' }).setOrigin(1, 0.5).setScrollFactor(0).setDepth(1001);
    this.trayText = this.add.text(18, 700, '', { ...mono, fontSize: '13px', color: '#a8b8d8' }).setOrigin(0, 1).setScrollFactor(0).setDepth(1001);
    this.comboText = this.add.text(640, 60, '', { ...mono, fontSize: '18px', color: '#80d8ff' }).setOrigin(0.5).setScrollFactor(0).setDepth(1001);
    this.districtText = this.add.text(18, 92, '', { ...mono, fontSize: '14px', color: '#90a4ae' }).setScrollFactor(0).setDepth(1001);
    this.weatherIcon = this.add.image(28, 121, 'wx_overcast').setDisplaySize(24, 24).setScrollFactor(0).setDepth(1001).setVisible(false);
    this.weatherText = this.add.text(44, 114, '', { ...mono, fontSize: '13px', color: '#7a8a9a' }).setScrollFactor(0).setDepth(1001);
    this.buffText = this.add.text(18, 138, '', { ...mono, fontSize: '13px', color: '#ce93d8' }).setScrollFactor(0).setDepth(1001);
    this.add.image(1225, 50, 'goldCoin').setScrollFactor(0).setDepth(1001);
    // 已结缘来源头像托盘（spec §5.1 HUD 常驻）
    this.sourceChips = [];
    for (let i = 0; i < 4; i++) {
      const frame = this.add.rectangle(142 + i * 36, 64, 30, 30, 0x10141c, 0.75)
        .setStrokeStyle(2, 0x2a3a4a).setScrollFactor(0).setDepth(1001).setVisible(false);
      const img = this.add.image(142 + i * 36, 64, 'toutou_base').setDisplaySize(26, 26)
        .setScrollFactor(0).setDepth(1002).setVisible(false);
      this.sourceChips.push({ frame, img });
    }
    // 外带杯位（Q 键，spec §4）
    this.cupIcon = this.add.image(1002, 664, 'cup_generic_milk').setDisplaySize(40, 40).setScrollFactor(0).setDepth(1002).setVisible(false);
    this.cupLabel = this.add.text(1002, 692, '[Q]', { ...mono, fontSize: '12px', color: '#80d8ff' })
      .setOrigin(0.5).setScrollFactor(0).setDepth(1002).setVisible(false);
    this.add.text(1210, 700, '[Space] 冲刺  [Q] 外带  [Esc] 暂停', { ...mono, fontSize: '13px', color: '#58606a' })
      .setOrigin(1, 1).setScrollFactor(0).setDepth(1001);
  }

  private updateHud() {
    const g = this.hud;
    g.clear();
    // 血条
    g.fillStyle(0x000000, 0.6).fillRect(18, 18, 264, 20);
    g.fillStyle(0xc62828, 1).fillRect(20, 20, 260 * Math.max(0, this.hp / this.stats.maxHp), 16);
    if (this.shield > 0) g.fillStyle(0x9fd6e0, 0.9).fillRect(20, 16, Math.min(260, this.shield * 3), 3);
    // 经验条
    g.fillStyle(0x000000, 0.6).fillRect(18, 44, 264, 10);
    g.fillStyle(0x7a5fd0, 1).fillRect(20, 46, 260 * Math.min(1, this.xp / xpForLevel(this.level)), 6);
    // 冲刺充能
    for (let i = 0; i < this.dash.maxCharges; i++) {
      g.fillStyle(i < this.dash.currentCharges ? 0x80d8ff : 0x2a3a4a, 1).fillRect(18 + i * 22, 60, 18, 8);
    }
    // 时钟（12 分钟 = 一个工作日 0:00 → 12:00）
    const clockMin = Math.floor((this.gameTime / RUN_DURATION) * 12);
    const clockSec = Math.floor(((this.gameTime / RUN_DURATION) * 12 * 60) % 60);
    this.timeText.setText(`${clockMin}:${clockSec.toString().padStart(2, '0')}`);
    this.goldText.setText(`${this.gold}`);
    this.killText.setText(`击杀 ${this.kills}  Lv.${this.level}`);
    this.comboText.setText(this.combo.isActive(this.gameTime) ? `连击 ×${this.combo.count}` : '');
    this.districtText.setText(DISTRICT_BY_ID.get(this.currentDistrict)?.nameZh ?? '');
    const wx = this.weather.active;
    this.weatherText.setText(wx.id === 'overcast' ? '' : wx.nameZh);
    if (wx.id === 'overcast') {
      this.weatherIcon.setVisible(false);
    } else {
      this.weatherIcon.setVisible(true);
      if (this.weatherIcon.texture.key !== wx.icon && this.textures.exists(wx.icon)) {
        this.weatherIcon.setTexture(wx.icon).setDisplaySize(24, 24);
      }
    }
    this.buffText.setText(this.tea.hudLine());
    // 外带杯位
    const takeout = this.tea.takeoutItem;
    if (takeout) {
      g.fillStyle(0x000000, 0.6).fillRoundedRect(978, 640, 48, 48, 8);
      g.lineStyle(2, 0x80d8ff, 0.9).strokeRoundedRect(978, 640, 48, 48, 8);
      const cupTex = cupTexture(this, takeout.id);
      if (this.cupIcon.texture.key !== cupTex) this.cupIcon.setTexture(cupTex).setDisplaySize(40, 40);
      this.cupIcon.setVisible(true);
      this.cupLabel.setVisible(true);
    } else {
      this.cupIcon.setVisible(false);
      this.cupLabel.setVisible(false);
    }
    // 结缘来源头像芯片
    for (let i = 0; i < this.sourceChips.length; i++) {
      const chip = this.sourceChips[i];
      if (i >= this.pool.slots) {
        chip.frame.setVisible(false);
        chip.img.setVisible(false);
        continue;
      }
      chip.frame.setVisible(true);
      const src = this.pool.bondedSources[i];
      if (src) {
        chip.frame.setStrokeStyle(2, SOURCE_BY_ID.get(src)?.color ?? 0xe8c86a);
        const tex = SOURCE_PORTRAIT[src];
        if (chip.img.texture.key !== tex) chip.img.setTexture(tex).setDisplaySize(26, 26);
        chip.img.setVisible(true);
      } else {
        chip.frame.setStrokeStyle(2, 0x2a3a4a);
        chip.img.setVisible(false);
      }
    }
    // Boss 血条 + 韧性条（BossDirector 提供读数）
    const boss = this.bossDirector.activeBoss;
    if (boss?.active) {
      g.fillStyle(0x000000, 0.7).fillRect(340, 54, 600, 16);
      g.fillStyle(0x8a1a4a, 1).fillRect(342, 56, 596 * Math.max(0, boss.hp / boss.maxHp), 12);
      g.fillStyle(0x000000, 0.7).fillRect(340, 72, 600, 6);
      g.fillStyle(0xe8c86a, 1).fillRect(342, 73, 596 * this.posture.ratio(boss.id), 4);
    }
    // 结缘来源托盘
    const lines: string[] = [];
    const byGod = new Map<string, string[]>();
    for (const [id, level] of this.pool.owned) {
      const d = BLESSING_BY_ID.get(id) ?? UPGRADE_BY_ID.get(id) ?? DUO_BY_ID.get(id);
      if (!d) continue;
      const list = byGod.get(d.god) ?? [];
      list.push(level > 1 ? `${d.nameZh}${level}` : d.nameZh);
      byGod.set(d.god, list);
    }
    for (const [god, names] of byGod) {
      const label = god === 'duo' ? '双重' : god === 'generic' ? '补给' : SOURCE_BY_ID.get(god as SourceId)?.nameZh ?? god;
      lines.push(`${label}｜${names.join(' ')}`);
    }
    if (this.relicsOwned.length > 0) lines.push(`遗物｜${this.relicsOwned.map((r) => r.nameZh).join(' ')}`);
    this.trayText.setText(lines.join('\n'));
    this.landmarks.updateHud();
  }

  // ─────────────────────────── 契约（Task 14 ContractOverlay 调用） ───────────────────────────

  applyContract(contractId: string) {
    const def = CONTRACT_BY_ID.get(contractId);
    if (!def) return;
    this.signedContracts.push(contractId);
    const mods = { ...def.cost.mods, ...def.reward.mods };
    if (mods.spawnRateMult) {
      this.contractMods.spawnRateMult *= mods.spawnRateMult;
      this.director.setRateMult('contract', this.contractMods.spawnRateMult);
    }
    if (mods.goldMult) this.contractMods.goldMult *= mods.goldMult;
    if (mods.damageTakenMult) this.contractMods.damageTakenMult *= mods.damageTakenMult;
    if (mods.teaPriceMult) this.contractMods.teaPriceMult *= mods.teaPriceMult;
    if (mods.allStatsPct) this.contractMods.allStatsPct += mods.allStatsPct;
    if (mods.noReroll) this.contractMods.noReroll = true;
    if (mods.extraSourceSlot) this.pool.grantContractSlot();
    if (mods.legendaryCard) {
      const legendaries = BLESSINGS.filter((b) => b.legendary && !b.hidden && !this.pool.owned.has(b.id));
      if (legendaries.length > 0) {
        const def2 = this.rng.pick(legendaries);
        this.grantBlessing(def2.id);
        this.toast(`背锅换来的传奇：${def2.nameZh}！`);
      }
    }
    this.refreshStats();
    this.toast(`已签署「${def.nameZh}」`);
  }

  // ─────────────────────────── 结束 ───────────────────────────

  victory() {
    this.endRun(true);
  }

  abandonRun() {
    this.defeat();
  }

  private defeat() {
    this.endRun(false);
  }

  private endRun(won: boolean) {
    if (this.ended) return;
    this.ended = true;
    audio.stinger(won);
    audio.stopAmbient();
    this.flushStats();
    if (won) this.tracker.inc('wins');

    const save = saveStore.load();
    save.stats.kills += this.kills;
    save.stats.runs += 1;
    if (won) save.stats.wins += 1;
    save.stats.bestTime = Math.max(save.stats.bestTime, Math.floor(this.gameTime));
    save.stats.nibenTotal += this.nibenTotalRun;
    save.stats.nibenCounter += this.nibenStacks;
    // 天气解锁：第 2 次通关后（spec §3.5）
    if (save.stats.wins >= 2) save.settings.weatherUnlocked = true;

    // 金币结算（带回 70% + 防挫败四件套）
    const comfort = settleRunRewards(save, {
      goldEarned: this.goldEarnedTotal,
      won,
      date: new Date().toISOString().slice(0, 10),
      newPigFound: this.pigFoundThisRun,
    });
    // 羁绊结算
    const bondResult = this.bonds.settleRun(save, this.cardPicks, { petKills: this.petKills, petHeals: this.petHeals });
    // 解锁矩阵
    const freshUnlocks = this.unlocks.check(save);
    const nearest = this.unlocks.nearest(save, 2);
    saveStore.persist(save);

    this.time.delayedCall(won ? 1200 : 600, () => {
      this.scene.stop('LevelUp');
      this.scene.stop('PauseMenu');
      this.scene.stop('TeaShop');
      this.scene.stop('Contract');
      this.scene.stop('Qte');
      this.scene.start('Result', {
        won,
        time: Math.floor(this.gameTime),
        kills: this.kills,
        gold: this.goldEarnedTotal,
        goldFinal: comfort.goldFinal,
        comforts: comfort.comforts,
        level: this.level,
        cause: this.lastHitBy,
        bossesDefeated: this.bossesDefeated,
        landmarksFound: this.landmarkSys.discovered.length,
        freshUnlocks: freshUnlocks.map((u) => u.hintText),
        nearestUnlocks: nearest.map((n) => `${n.def.hintText}（${n.progress}/${n.def.threshold}）`),
        bondGains: bondResult.gains,
        nibenStacks: this.nibenStacks,
        // ── Task 15 结算页/拍立得追加字段 ──
        nibenTotal: this.nibenTotalRun,
        seed: getRunSeed(),
        daily: this.dailyRun,
        charmId: this.charmId,
        build: [...this.pool.owned.entries()].map(([id, level]) => ({ id, level })),
      });
    });
  }

  private drawAoe(x: number, y: number, radius: number, color: number) {
    const ring = this.add.image(x, y, 'ring64').setTint(color).setDepth(35).setScale(0.3).setAlpha(0.9);
    this.tweens.add({ targets: ring, scale: (radius * 2) / 64, alpha: 0, duration: 300, onComplete: () => ring.destroy() });
  }

  private drawZap(x1: number, y1: number, x2: number, y2: number, color: number) {
    const g = this.add.graphics().setDepth(45);
    g.lineStyle(3, color, 0.95);
    const segs = 4;
    g.beginPath();
    g.moveTo(x1, y1);
    for (let i = 1; i <= segs; i++) {
      const t = i / segs;
      const mx = x1 + (x2 - x1) * t + (i < segs ? this.rng.between(-14, 14) : 0);
      const my = y1 + (y2 - y1) * t + (i < segs ? this.rng.between(-14, 14) : 0);
      g.lineTo(mx, my);
    }
    g.strokePath();
    this.tweens.add({ targets: g, alpha: 0, duration: 180, onComplete: () => g.destroy() });
  }
}
