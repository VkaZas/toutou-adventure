import Phaser from 'phaser';
import { saveStore } from '../meta/save';
import { FurnitureSystem } from '../systems/FurnitureSystem';
import { BLESSING_BY_ID } from '../data/blessings';
import { UPGRADE_BY_ID } from '../data/upgrades';
import { DUO_BY_ID } from '../data/duos';
import { BOND_BY_ID } from '../data/bonds';
import { syncGallery, recordDuos } from './ui/gallery';
import { renderPolaroid, downloadPolaroid, POLAROID_W, POLAROID_H } from './ui/polaroid';
import { drawPanel, makeButton, fmtTime } from './ui/kit';

interface ResultData {
  won: boolean;
  time: number;
  kills: number;
  gold: number;
  goldFinal: number;
  comforts: string[];
  level: number;
  cause: string;
  bossesDefeated: string[];
  landmarksFound: number;
  freshUnlocks: string[];
  nearestUnlocks: string[];
  bondGains: Record<string, number>;
  nibenStacks: number;
  nibenTotal: number;
  seed: string;
  daily?: boolean;
  charmId: string | null;
  build: { id: string; level: number }[];
}

const COMFORT_LABELS: Record<string, string> = {
  overtime_pay: '加班费：败局金币 +20%',
  morning_bonus: '早安头头：每日首局 ×1.5',
  bento_next: '连败关怀：下局爱心便当已备好',
  pig_pity: '猪玩具保底已激活（下局必掉新猪）',
};

/**
 * 结算页完整版（Task 15，spec §8.6/§8.7）：
 * 好消息优先排序（收获 → 解锁进度最近 2 条 → 羁绊增量 → 家具存钱条 → 死亡信息）
 * + “你笨”统计行 + 拍立得成绩卡（canvas 合成，一键下载 PNG）。
 */
export class ResultScene extends Phaser.Scene {
  constructor() {
    super('Result');
  }

  create(data: ResultData) {
    // ── meta 落账：每日挑战最佳 / 双重祝福图鉴 / 胜利插画 ──
    const save = saveStore.load();
    if (data.daily) {
      // 每日挑战最佳按天滚动：跨天（种子已换）后昨日成绩作废
      const today = new Date().toISOString().slice(0, 10);
      if (save.daily.bestDate !== today) save.daily.best = 0;
      save.daily.best = Math.max(save.daily.best, data.time);
      save.daily.bestDate = today;
    }
    recordDuos(save, data.build.filter((b) => DUO_BY_ID.has(b.id)).map((b) => b.id));
    const freshGallery = syncGallery(save);
    saveStore.persist(save);

    // ── 背景 ──
    this.add.rectangle(640, 360, 1280, 720, 0x100c18);
    const bgGlow = this.add.image(640, 260, 'glow64').setDisplaySize(1400, 800)
      .setTint(data.won ? 0x3a5a3a : 0x2a2440).setAlpha(0.35).setBlendMode(Phaser.BlendModes.ADD);
    this.tweens.add({ targets: bgGlow, alpha: 0.2, duration: 1600, yoyo: true, repeat: -1 });

    const title = data.won ? '🎉 成功下班！' : '加班到力竭……';
    this.add.text(370, 66, title, {
      fontFamily: 'serif', fontSize: '42px', color: data.won ? '#a5d6a7' : '#e8c86a', stroke: '#000', strokeThickness: 5,
    }).setOrigin(0.5);
    if (data.daily) {
      this.add.text(370, 104, `今日下班挑战 · 个人最佳 ${fmtTime(save.daily.best)}`, {
        fontFamily: 'monospace', fontSize: '14px', color: '#80d8ff',
      }).setOrigin(0.5);
    }

    // ── 左列：好消息优先（spec §8.6 固定顺序）──
    drawPanel(this, 370, 400, 620, 540);
    let y = 158;
    const line = (text: string, color = '#e0d8c8', size = 17, indent = 0) => {
      this.add.text(96 + indent, y, text, { fontFamily: 'serif', fontSize: `${size}px`, color, wordWrap: { width: 540 - indent } });
      y += size + 9;
    };
    const header = (text: string) => {
      y += 6;
      this.add.text(90, y, text, { fontFamily: 'serif', fontSize: '15px', color: '#c9a227' });
      const g = this.add.graphics();
      g.lineStyle(1, 0xc9a227, 0.4).lineBetween(90 + text.length * 16 + 12, y + 10, 648, y + 10);
      y += 26;
    };

    // ① 收获
    header('▍收获');
    line(`本局总获得 ${data.gold} 金币 → 带回 ${data.goldFinal} 💰`, '#ffd54a', 19);
    for (const c of data.comforts) line(`☆ ${COMFORT_LABELS[c] ?? c}`, '#a5d6a7', 14, 8);
    line(`等级 Lv.${data.level}　击杀 ${data.kills}　工时 ${fmtTime(data.time)}　地标足迹 ${data.landmarksFound} 处`, '#c8c0b0', 14);
    if (data.bossesDefeated.length > 0) line(`击败同事：${data.bossesDefeated.join('、')}`, '#ce93d8', 14);

    // ② 长线进度：新解锁 → 最近 2 条 → 羁绊 → 家具存钱条
    header('▍长线进度');
    for (const u of data.freshUnlocks) line(`✔ 新解锁：${u}`, '#ffe082', 15);
    for (const g of freshGallery) line(`✔ 新插画入册：《${g.nameZh}》`, '#ffe082', 15);
    for (const u of data.nearestUnlocks) line(`▹ 快达成：${u}`, '#90caf9', 14);
    const bondLines = Object.entries(data.bondGains).filter(([, v]) => v > 0);
    for (const [k, v] of bondLines) {
      const name = BOND_BY_ID.get(k as never)?.nameZh ?? k;
      line(`♥ 羁绊 ${name} +${v}（累计 ${save.bonds[k] ?? 0}）`, '#f48fb1', 14);
    }
    const saving = this.furnitureSaving(save);
    if (saving) line(`🛋 装修基金：${saving}`, '#bcaaa4', 14);

    // ③ “你笨”统计行（spec §8.5：头头依然很棒）
    y += 6;
    line(
      data.nibenTotal > 0
        ? `本局被说了 ${data.nibenTotal} 次“你笨”，counter 成功 ${data.nibenStacks} 次 —— 头头依然很棒`
        : '本局没人说“你笨” —— 头头依然很棒',
      '#e8c86a', 15,
    );

    // ④ 死亡信息（最后才提）
    if (!data.won && data.cause) line(`死因：被${data.cause}纠缠到下班失败`, '#ef9a9a', 14);

    // ── 右列：拍立得成绩卡（spec §8.7）──
    const polaroidData = {
      won: data.won,
      timeSec: data.time,
      level: data.level,
      kills: data.kills,
      gold: data.goldFinal,
      landmarksFound: data.landmarksFound,
      nibenTotal: data.nibenTotal,
      nibenStacks: data.nibenStacks,
      seed: data.seed,
      date: new Date().toISOString().slice(0, 10),
      daily: data.daily,
      buildIcons: data.build
        .map((b) => (BLESSING_BY_ID.get(b.id) ?? UPGRADE_BY_ID.get(b.id) ?? DUO_BY_ID.get(b.id))?.icon)
        .filter((i): i is string => !!i),
      charmIcon: data.charmId ? `pig_${data.charmId}` : undefined,
    };
    const canvas = renderPolaroid(this, polaroidData);
    const texKey = `polaroid_${Date.now()}`;
    this.textures.addCanvas(texKey, canvas);
    const photo = this.add.image(985, 350, texKey).setScale(0.78).setAngle(2.5);
    photo.setAlpha(0).setY(320);
    this.tweens.add({ targets: photo, alpha: 1, y: 350, duration: 500, delay: 250, ease: 'Back.easeOut' });
    // 阴影
    const shadow = this.add.graphics().setDepth(photo.depth - 1);
    shadow.fillStyle(0x000000, 0.4).fillRoundedRect(985 - (POLAROID_W * 0.78) / 2 + 10, 350 - (POLAROID_H * 0.78) / 2 + 12, POLAROID_W * 0.78, POLAROID_H * 0.78, 6);

    makeButton(this, 985, 618, '⬇ 下载拍立得', () => {
      const stamp = new Date().toISOString().slice(0, 10);
      downloadPolaroid(canvas, `toutou_${stamp}_${data.seed}.png`);
      this.add.text(985, 648, '已保存！发给 vkazas 比谁先下班', { fontFamily: 'serif', fontSize: '13px', color: '#a5d6a7' }).setOrigin(0.5);
    }, { width: 220, fontSize: 16 });

    // ── 底部按钮 ──
    makeButton(this, 250, 688, '[R] 再来一局', () => this.again(), { width: 220, color: '#a5d6a7' });
    makeButton(this, 500, 688, '[Enter] 回家', () => this.home(), { width: 220 });
    this.add.text(640, 20, `今日路线编号 ${data.seed}`, { fontFamily: 'monospace', fontSize: '12px', color: '#4a4456' }).setOrigin(0.5, 0);

    const kb = this.input.keyboard!;
    kb.on('keydown-ENTER', () => this.home());
    kb.on('keydown-R', () => this.again());
  }

  /** 家具存钱条（spec §8.6）：离得最近（最便宜的未购已上架家具）的攒钱进度 */
  private furnitureSaving(save: ReturnType<typeof saveStore.load>): string | null {
    const furn = new FurnitureSystem();
    const next = furn
      .catalog(save)
      .filter((f) => !save.furniture.includes(f.id))
      .sort((a, b) => a.price - b.price)[0];
    if (!next) return null;
    const pct = Math.min(100, Math.round((save.gold / next.price) * 100));
    const bar = '▰'.repeat(Math.round(pct / 10)) + '▱'.repeat(10 - Math.round(pct / 10));
    return `${next.nameZh} ${bar} ${Math.min(save.gold, next.price)}/${next.price}${save.gold >= next.price ? '（可以买啦！）' : ''}`;
  }

  private home() {
    this.scene.start('Home');
  }

  private again() {
    this.scene.start('Game', {});
  }
}
