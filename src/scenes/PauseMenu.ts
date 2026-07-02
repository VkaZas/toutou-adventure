import Phaser from 'phaser';
import type { GameScene } from './GameScene';

/**
 * 暂停菜单（最小可用版：ESC 继续 / A 放弃本局）。
 * TODO(Task15): 音量/震动/低特效设置项。
 */
export class PauseMenu extends Phaser.Scene {
  constructor() {
    super('PauseMenu');
  }

  create(data: { game: GameScene }) {
    this.add.rectangle(640, 360, 1280, 720, 0x000000, 0.6);
    this.add.text(640, 300, '⏸ 暂停', { fontFamily: 'serif', fontSize: '40px', color: '#e8c86a' }).setOrigin(0.5);
    this.add.text(640, 380, '[Esc] 继续上班    [A] 提前跑路（放弃本局）', {
      fontFamily: 'monospace', fontSize: '17px', color: '#c8c8c8',
    }).setOrigin(0.5);
    this.input.keyboard!.on('keydown-ESC', () => {
      this.scene.stop();
      data.game.resumeGame('menu');
    });
    this.input.keyboard!.on('keydown-A', () => {
      this.scene.stop();
      data.game.resumeGame('menu');
      data.game.abandonRun();
    });
  }
}
