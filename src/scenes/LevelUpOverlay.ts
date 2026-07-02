import Phaser from 'phaser';
import type { LevelUpRoll, Offer } from '../systems/BlessingPool';
import type { GameScene } from './GameScene';
import { SOURCE_BY_ID } from '../data/sources';
import { CARD_PICK_LINES } from '../data/dialogue';
import type { SourceId } from '../data/blessingTypes';
import {
  SOURCE_PORTRAIT, RARITY_LABELS, RARITY_COLORS, LEGENDARY_COLOR,
  iconKey, makeButton, type UiButton,
} from './ui/kit';

interface LevelUpData {
  roll: LevelUpRoll;
  game: GameScene;
  rerolls: number;
  useReroll: () => number;
}

const CARD_X = [340, 640, 940];
const CARD_Y = 348;
/** 数字键持久监听（前作教训：keyboard.once 会吞掉后续升级的按键，一律用 on） */
const NUM_KEYS = ['keydown-ONE', 'keydown-TWO', 'keydown-THREE', 'keydown-FOUR'] as const;

/**
 * 升级三选一完整版（Task 15，spec §5.1/§5.5）：
 * ui_cardframe 卡底 + ic_ 图标 + 来源色描边 + 来源头像角标；
 * 未结缘卡 “❤ 新结缘 (n/3)”；结缘位剩 1 时选新来源需二次点击轻确认；
 * 升阶卡镀金 + “进化”；婉拒/重掷按钮；hover 台词条。
 */
export class LevelUpOverlay extends Phaser.Scene {
  private ctx2!: LevelUpData;
  private roll!: LevelUpRoll;
  private cards: Phaser.GameObjects.Container[] = [];
  private confirmIdx: number | null = null;
  private picked = false;
  private quoteText!: Phaser.GameObjects.Text;
  private bondText!: Phaser.GameObjects.Text;
  private rerollBtn!: UiButton;

  constructor() {
    super('LevelUp');
  }

  create(data: LevelUpData) {
    this.ctx2 = data;
    this.roll = data.roll;
    this.cards = [];
    this.confirmIdx = null;
    this.picked = false;

    this.add.rectangle(640, 360, 1280, 720, 0x000000, 0.78);
    // 顶部横幅
    const title = this.add.text(640, 96, '☕ 升级！挑一张带走', {
      fontFamily: 'serif', fontSize: '34px', color: '#e8c86a', stroke: '#000', strokeThickness: 5,
    }).setOrigin(0.5);
    this.tweens.add({ targets: title, y: 88, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.bondText = this.add.text(640, 134, '', { fontFamily: 'monospace', fontSize: '14px', color: '#a89ac0' }).setOrigin(0.5);

    // 台词条（hover 显示来源台词，spec §5.1 可读性）
    this.quoteText = this.add.text(640, 668, '', {
      fontFamily: 'serif', fontSize: '17px', color: '#c8b8a0', fontStyle: 'italic',
      wordWrap: { width: 980 }, align: 'center',
    }).setOrigin(0.5);

    this.renderOffers();

    // 底部按钮
    makeButton(this, 470, 600, '[D] 婉拒 → 属性小卡', () => this.decline(), { width: 250, fontSize: 16 });
    this.rerollBtn = makeButton(this, 810, 600, `[R] 重掷 ×${data.rerolls}`, () => this.reroll(), {
      width: 250, fontSize: 16, disabled: data.rerolls <= 0,
    });

    const kb = this.input.keyboard!;
    NUM_KEYS.forEach((key, i) => kb.on(key, () => this.pick(i)));
    kb.on('keydown-R', () => this.reroll());
    kb.on('keydown-D', () => this.decline());
  }

  // ─────────────────────────── 卡面 ───────────────────────────

  private renderOffers() {
    for (const c of this.cards) c.destroy();
    this.cards = [];
    this.confirmIdx = null;
    const pool = this.ctx2.game.pool;
    this.bondText.setText(`已结缘 ${pool.bondedSources.length}/${pool.slots} 位来源`);
    this.roll.offers.forEach((o, i) => {
      const card = this.buildCard(o, i);
      card.setScale(0.92).setAlpha(0);
      this.tweens.add({ targets: card, alpha: 1, scale: 1, duration: 220, delay: i * 70, ease: 'Back.easeOut' });
      this.cards.push(card);
    });
  }

  private buildCard(o: Offer, idx: number): Phaser.GameObjects.Container {
    const def = o.blessing;
    const legendary = !!def.legendary;
    const srcDef = o.source !== 'duo' && o.source !== 'generic' ? SOURCE_BY_ID.get(o.source as SourceId) : undefined;
    const edgeColor = o.isUpgrade || legendary ? LEGENDARY_COLOR : srcDef?.color ?? (o.source === 'duo' ? 0xf48fb1 : 0x90a4ae);

    const c = this.add.container(CARD_X[idx], CARD_Y);

    // 来源色描边光晕（升阶=镀金）
    const glow = this.add.graphics();
    glow.fillStyle(edgeColor, o.isUpgrade ? 0.32 : 0.2).fillRoundedRect(-136, -188, 272, 376, 20);
    glow.lineStyle(o.isUpgrade ? 5 : 3, edgeColor, 0.95).strokeRoundedRect(-132, -184, 264, 368, 18);
    c.add(glow);

    // 卡框
    c.add(this.add.image(0, 0, 'ui_cardframe'));

    // 图标（上方大格）
    const icon = this.add.image(0, -58, iconKey(this, def.icon)).setDisplaySize(150, 150);
    if (o.isUpgrade || legendary) {
      const halo = this.add.image(0, -58, 'glow64').setDisplaySize(190, 190).setTint(0xffd54f).setAlpha(0.55).setBlendMode(Phaser.BlendModes.ADD);
      c.add(halo);
      this.tweens.add({ targets: halo, alpha: 0.25, duration: 700, yoyo: true, repeat: -1 });
    }
    c.add(icon);

    // 名称（框体中缝深色带上，金字）
    const level = this.ctx2.game.pool.owned.get(def.id) ?? 0;
    const lvTag = level > 0 && !o.isUpgrade ? `  Lv.${level}→${Math.min(def.maxLevel, level + 1)}` : '';
    c.add(this.add.text(0, 34, def.nameZh + lvTag, {
      fontFamily: 'serif', fontSize: '21px', color: legendary || o.isUpgrade ? '#ffd54f' : '#f0e6c8',
      stroke: '#000', strokeThickness: 3,
    }).setOrigin(0.5));

    // 描述（下方羊皮纸格，深棕字）
    c.add(this.add.text(0, 92, def.desc, {
      fontFamily: 'serif', fontSize: '13px', color: '#41321e', wordWrap: { width: 176 }, align: 'center', lineSpacing: 3,
    }).setOrigin(0.5));

    // 稀有度缎带（顶部）
    const rarityLabel = legendary ? '传奇' : o.isUpgrade ? '进化' : RARITY_LABELS[o.rarity];
    const rarityColor = legendary || o.isUpgrade ? LEGENDARY_COLOR : RARITY_COLORS[o.rarity];
    const ribbon = this.add.graphics();
    ribbon.fillStyle(0x120e1a, 0.92).fillRoundedRect(-44, -184, 88, 26, 8);
    ribbon.lineStyle(1.5, rarityColor, 1).strokeRoundedRect(-44, -184, 88, 26, 8);
    c.add(ribbon);
    c.add(this.add.text(0, -171, o.isUpgrade ? '★ 进化 ★' : rarityLabel, {
      fontFamily: 'serif', fontSize: '15px',
      color: `#${rarityColor.toString(16).padStart(6, '0')}`,
    }).setOrigin(0.5));

    // 来源头像角标（左上）+ 来源名
    if (srcDef) {
      const pf = this.add.graphics();
      pf.fillStyle(0x120e1a, 1).fillRoundedRect(-124, -176, 52, 52, 8);
      pf.lineStyle(2, srcDef.color, 1).strokeRoundedRect(-124, -176, 52, 52, 8);
      c.add(pf);
      c.add(this.add.image(-98, -150, SOURCE_PORTRAIT[srcDef.id]).setDisplaySize(46, 46));
      c.add(this.add.text(-98, -117, srcDef.nameZh, {
        fontFamily: 'serif', fontSize: '12px', color: `#${srcDef.color.toString(16).padStart(6, '0')}`,
        stroke: '#000', strokeThickness: 3,
      }).setOrigin(0.5));
    } else if (o.source === 'duo') {
      c.add(this.add.text(-98, -150, '双重\n祝福', {
        fontFamily: 'serif', fontSize: '14px', color: '#f48fb1', align: 'center', stroke: '#000', strokeThickness: 3,
      }).setOrigin(0.5));
    }

    // ❤ 新结缘角标（右上，spec §5.1）
    if (o.isNewSource) {
      const pool = this.ctx2.game.pool;
      const badge = this.add.container(76, -148);
      const bg = this.add.graphics();
      bg.fillStyle(0x7a1f3d, 0.95).fillRoundedRect(-52, -14, 104, 30, 10);
      bg.lineStyle(1.5, 0xff8a80, 1).strokeRoundedRect(-52, -14, 104, 30, 10);
      badge.add(bg);
      badge.add(this.add.text(0, 1, `❤ 新结缘 (${pool.bondedSources.length + 1}/${pool.slots})`, {
        fontFamily: 'serif', fontSize: '12px', color: '#ffcdd2',
      }).setOrigin(0.5));
      this.tweens.add({ targets: badge, scale: 1.08, duration: 500, yoyo: true, repeat: -1 });
      c.add(badge);
    }

    // 轻确认横幅（默认隐藏）
    const confirm = this.add.container(0, 150).setVisible(false).setName('confirm');
    const cbg = this.add.graphics();
    cbg.fillStyle(0x8a1a2a, 0.96).fillRoundedRect(-118, -18, 236, 36, 10);
    cbg.lineStyle(2, 0xffd54f, 1).strokeRoundedRect(-118, -18, 236, 36, 10);
    confirm.add(cbg);
    confirm.add(this.add.text(0, 0, '最后的结缘位！再选一次确认', {
      fontFamily: 'serif', fontSize: '14px', color: '#ffe082',
    }).setOrigin(0.5));
    c.add(confirm);

    // 键位提示
    c.add(this.add.text(0, 172, `[${idx + 1}]`, { fontFamily: 'monospace', fontSize: '13px', color: '#7a7284' }).setOrigin(0.5));

    // 交互
    c.setSize(272, 376);
    c.setInteractive({ useHandCursor: true });
    c.on('pointerover', () => {
      if (this.picked) return;
      this.tweens.add({ targets: c, scale: 1.05, y: CARD_Y - 8, duration: 120 });
      this.showQuote(o);
    });
    c.on('pointerout', () => {
      if (this.picked) return;
      this.tweens.add({ targets: c, scale: 1, y: CARD_Y, duration: 120 });
    });
    c.on('pointerdown', () => this.pick(idx));
    return c;
  }

  private showQuote(o: Offer) {
    if (o.source === 'duo' || o.source === 'generic') {
      this.quoteText.setText(o.source === 'duo' ? '“两股力量在这张卡上握手言和。”' : '');
      return;
    }
    const lines = CARD_PICK_LINES[o.source as SourceId];
    if (lines) this.quoteText.setText(lines[Math.floor(Math.random() * lines.length)]);
  }

  // ─────────────────────────── 选取 ───────────────────────────

  pick(i: number) {
    if (this.picked) return;
    const offer = this.roll.offers[i];
    if (!offer) return;
    // 结缘位剩 1 时选新来源 → 轻确认（二次点击/按键确认，spec §5.1）
    const pool = this.ctx2.game.pool;
    const lastSlot = pool.bondedSources.length === pool.slots - 1;
    if (offer.isNewSource && lastSlot && this.confirmIdx !== i) {
      this.setConfirm(i);
      return;
    }
    this.picked = true;
    this.showQuote(offer);
    // 选中演出：本卡上浮发光，其余淡出
    this.cards.forEach((c, j) => {
      if (j === i) {
        this.tweens.add({ targets: c, scale: 1.1, y: CARD_Y - 16, duration: 140, ease: 'Back.easeOut' });
      } else {
        this.tweens.add({ targets: c, alpha: 0.15, scale: 0.94, duration: 140 });
      }
    });
    this.cameras.main.flash(140, 232, 200, 106, false);
    this.time.delayedCall(190, () => {
      this.ctx2.game.applyOffer(offer);
      this.close();
    });
  }

  private setConfirm(i: number) {
    this.confirmIdx = i;
    this.cards.forEach((c, j) => {
      const banner = c.getByName('confirm') as Phaser.GameObjects.Container | null;
      banner?.setVisible(j === i);
    });
  }

  private reroll() {
    if (this.picked || this.ctx2.rerolls <= 0) return;
    this.ctx2.rerolls = this.ctx2.useReroll();
    this.rerollBtn.setText(`[R] 重掷 ×${this.ctx2.rerolls}`);
    this.rerollBtn.setEnabled(this.ctx2.rerolls > 0);
    this.roll = this.ctx2.game.pool.rollLevelUp();
    this.quoteText.setText('');
    this.renderOffers();
  }

  private decline() {
    if (this.picked) return;
    this.picked = true;
    const offer = this.ctx2.game.pool.decline();
    this.ctx2.game.applyDeclineCard(offer);
    this.ctx2.game.toast(`婉拒整轮 —— 换来了 ${offer.blessing.nameZh}`);
    this.close();
  }

  private close() {
    this.scene.stop();
    this.ctx2.game.overlayClosed();
    this.ctx2.game.resumeGame('levelup');
  }
}
