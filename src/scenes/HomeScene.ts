import Phaser from 'phaser';
import { saveStore } from '../meta/save';

/**
 * 家场景（最小可用版：出门上班入口 + 金币显示）。
 * TODO(Task16): 家具贴片/活猫状态机/网购/装修/图鉴/信箱/解锁页/每日挑战。
 */
export class HomeScene extends Phaser.Scene {
  constructor() {
    super('Home');
  }

  create() {
    const save = saveStore.load();
    this.add.rectangle(640, 360, 1280, 720, 0x181420);
    this.add.text(640, 220, '头头历险记', { fontFamily: 'serif', fontSize: '56px', color: '#e8c86a' }).setOrigin(0.5);
    this.add.text(640, 290, '波士顿的日常之怪不会自己下班', { fontFamily: 'serif', fontSize: '19px', color: '#8a8a92' }).setOrigin(0.5);
    this.add.image(560, 400, 'toutou_base').setScale(1.4);
    this.add.image(660, 430, 'xxm_base').setScale(1.2);
    this.add.text(640, 520, `💰 ${save.gold}`, { fontFamily: 'monospace', fontSize: '22px', color: '#ffd54a' }).setOrigin(0.5);
    this.add.text(640, 580, '[Enter / 点击] 出门上班', { fontFamily: 'monospace', fontSize: '20px', color: '#e0d8c8' }).setOrigin(0.5);

    this.input.keyboard!.once('keydown-ENTER', () => this.scene.start('Game', {}));
    this.input.once('pointerdown', () => this.scene.start('Game', {}));
  }
}
