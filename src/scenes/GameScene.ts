import Phaser from 'phaser';

/** 骨架场景——后续任务填充 */
export class GameScene extends Phaser.Scene {
  constructor() {
    super('Game');
  }

  create() {
    this.add
      .text(640, 360, 'Game（建设中）', { fontFamily: 'serif', fontSize: '28px', color: '#e8c86a' })
      .setOrigin(0.5);
  }
}
