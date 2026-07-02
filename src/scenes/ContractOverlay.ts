import Phaser from 'phaser';

/** 骨架场景——后续任务填充 */
export class ContractOverlay extends Phaser.Scene {
  constructor() {
    super('Contract');
  }

  create() {
    this.add
      .text(640, 360, 'Contract（建设中）', { fontFamily: 'serif', fontSize: '28px', color: '#e8c86a' })
      .setOrigin(0.5);
  }
}
