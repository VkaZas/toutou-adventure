import Phaser from 'phaser';
import type { LevelUpRoll, Offer } from '../systems/BlessingPool';
import type { GameScene } from './GameScene';
import { SOURCE_BY_ID } from '../data/sources';
import type { SourceId } from '../data/blessingTypes';

interface LevelUpData {
  roll: LevelUpRoll;
  game: GameScene;
  rerolls: number;
  useReroll: () => number;
}

/**
 * 升级三选一（最小可用版：键盘 1/2/3 选卡、R 重掷、D 婉拒）。
 * TODO(Task15): 完整卡面 UI（来源角标/新结缘❤/升阶金卡/轻确认/icon）。
 */
export class LevelUpOverlay extends Phaser.Scene {
  private data2!: LevelUpData;
  private roll!: LevelUpRoll;
  private texts: Phaser.GameObjects.Text[] = [];

  constructor() {
    super('LevelUp');
  }

  create(data: LevelUpData) {
    this.data2 = data;
    this.roll = data.roll;
    this.texts = [];
    this.add.rectangle(640, 360, 1280, 720, 0x000000, 0.6);
    this.add.rectangle(640, 340, 760, 420, 0x1a1a26, 0.95).setStrokeStyle(2, 0xe8c86a);
    this.add.text(640, 170, '☕ 升级！选一张卡', { fontFamily: 'serif', fontSize: '30px', color: '#e8c86a' }).setOrigin(0.5);
    this.renderOffers();
    this.add.text(640, 528, `[1/2/3] 选择   [R] 重掷×${data.rerolls}   [D] 婉拒换属性小卡`, {
      fontFamily: 'monospace', fontSize: '15px', color: '#8a8a92',
    }).setOrigin(0.5);

    const kb = this.input.keyboard!;
    kb.on('keydown-ONE', () => this.pick(0));
    kb.on('keydown-TWO', () => this.pick(1));
    kb.on('keydown-THREE', () => this.pick(2));
    kb.on('keydown-R', () => this.reroll());
    kb.on('keydown-D', () => this.decline());
  }

  private renderOffers() {
    for (const t of this.texts) t.destroy();
    this.texts = [];
    this.roll.offers.forEach((o, i) => {
      const label = this.offerLabel(o, i);
      const t = this.add
        .text(300, 230 + i * 90, label, { fontFamily: 'serif', fontSize: '19px', color: '#e8e0d0', wordWrap: { width: 680 } })
        .setInteractive({ useHandCursor: true })
        .on('pointerdown', () => this.pick(i));
      this.texts.push(t);
    });
  }

  private offerLabel(o: Offer, i: number): string {
    const src =
      o.source === 'duo' ? '双重' : o.source === 'generic' ? '补给' : SOURCE_BY_ID.get(o.source as SourceId)?.nameZh ?? o.source;
    const badges = [
      o.isNewSource ? '❤新结缘' : '',
      o.isUpgrade ? '★升阶' : '',
      o.blessing.legendary ? '传奇' : ['普通', '稀有', '史诗'][o.rarity],
    ].filter(Boolean).join('·');
    return `${i + 1}. [${src}｜${badges}] ${o.blessing.nameZh}\n   ${o.blessing.desc}`;
  }

  pick(i: number) {
    const offer = this.roll.offers[i];
    if (!offer) return;
    this.data2.game.applyOffer(offer);
    this.close();
  }

  private reroll() {
    if (this.data2.rerolls <= 0) return;
    this.data2.rerolls = this.data2.useReroll();
    this.roll = this.data2.game.pool.rollLevelUp();
    this.renderOffers();
  }

  private decline() {
    const offer = this.data2.game.pool.decline();
    this.data2.game.applyDeclineCard(offer);
    this.close();
  }

  private close() {
    this.scene.stop();
    this.data2.game.overlayClosed();
    this.data2.game.resumeGame('levelup');
  }
}
