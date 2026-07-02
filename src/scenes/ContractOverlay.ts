import Phaser from 'phaser';
import type { GameScene } from './GameScene';
import type { ContractDef } from '../data/contracts';

interface ContractData {
  game: GameScene;
  contract: ContractDef;
}

/**
 * 加班契约（spec §5.7）：钟声 Boss 战胜后弹一张，可拒绝、完全 opt-in。
 * [S] 签署 / [N] 婉拒。
 */
export class ContractOverlay extends Phaser.Scene {
  private data2!: ContractData;

  constructor() {
    super('Contract');
  }

  create(data: ContractData) {
    this.data2 = data;
    const c = data.contract;
    this.add.rectangle(640, 360, 1280, 720, 0x000000, 0.6);
    this.add.rectangle(640, 360, 560, 420, 0x201a14, 0.97).setStrokeStyle(3, 0xc9a227);
    this.add.text(640, 200, '📄 加班契约送达', { fontFamily: 'serif', fontSize: '26px', color: '#c9a227' }).setOrigin(0.5);
    this.add.text(640, 260, c.nameZh, { fontFamily: 'serif', fontSize: '34px', color: '#e8c86a' }).setOrigin(0.5);
    this.add.text(640, 330, `代价：${c.cost.desc}`, { fontFamily: 'serif', fontSize: '20px', color: '#ef9a9a' }).setOrigin(0.5);
    this.add.text(640, 370, `报酬：${c.reward.desc}`, { fontFamily: 'serif', fontSize: '20px', color: '#a5d6a7' }).setOrigin(0.5);
    this.add.text(640, 430, c.flavor, { fontFamily: 'serif', fontSize: '15px', color: '#8a8a92', fontStyle: 'italic', wordWrap: { width: 480 }, align: 'center' }).setOrigin(0.5);

    this.add.text(520, 510, '[S] 签！', { fontFamily: 'monospace', fontSize: '22px', color: '#a5d6a7' })
      .setOrigin(0.5).setInteractive({ useHandCursor: true }).on('pointerdown', () => this.sign());
    this.add.text(760, 510, '[N] 拒绝加班', { fontFamily: 'monospace', fontSize: '22px', color: '#ef9a9a' })
      .setOrigin(0.5).setInteractive({ useHandCursor: true }).on('pointerdown', () => this.close(false));
    this.input.keyboard!.on('keydown-S', () => this.sign());
    this.input.keyboard!.on('keydown-N', () => this.close(false));
  }

  sign() {
    this.data2.game.applyContract(this.data2.contract.id);
    this.close(true);
  }

  private close(signed: boolean) {
    if (!signed) this.data2.game.toast('“不了，我要准时下班。”');
    this.scene.stop();
    this.data2.game.overlayClosed();
    this.data2.game.resumeGame('contract');
  }
}
