import Phaser from 'phaser';

/** 骨架场景——后续任务填充 */
export class HomeScene extends Phaser.Scene {
  constructor() {
    super('Home');
  }

  create() {
    this.add
      .text(640, 360, 'Home（建设中）', { fontFamily: 'serif', fontSize: '28px', color: '#e8c86a' })
      .setOrigin(0.5);
  }
}
