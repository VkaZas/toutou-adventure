import Phaser from 'phaser';
import type { GameScene } from './GameScene';
import { QTE_LINES } from '../data/dialogue';

interface QteData {
  game: GameScene;
  successCount: number;
}

/**
 * "你笨" QTE（spec §8.5，最小可用版）：判定条收缩，窗口内任意键 = "你才笨！"。
 * 窗口随累计成功次数微微变窄。miss 纯演出无惩罚。
 * TODO(Task15): vkazas 头像慢念演出 + 表情芯片 + 音效。
 */
export class QteOverlay extends Phaser.Scene {
  private game2!: GameScene;
  private windowMs = 1200;
  private elapsed = 0;
  private resolved = false;
  private bar!: Phaser.GameObjects.Rectangle;

  constructor() {
    super('Qte');
  }

  create(data: QteData) {
    this.game2 = data.game;
    this.resolved = false;
    this.elapsed = 0;
    this.windowMs = Math.max(600, 1200 - data.successCount * 40);
    this.add.rectangle(640, 360, 1280, 720, 0x000000, 0.55);
    const lines = QTE_LINES.windup;
    this.add.text(640, 280, lines[Math.floor(Math.random() * lines.length)], {
      fontFamily: 'serif', fontSize: '44px', color: '#ffd54f', stroke: '#000', strokeThickness: 6,
    }).setOrigin(0.5);
    this.add.text(640, 350, '（按任意键反驳！）', { fontFamily: 'monospace', fontSize: '17px', color: '#c8c8c8' }).setOrigin(0.5);
    this.add.rectangle(640, 410, 404, 18, 0x000000, 0.8);
    this.bar = this.add.rectangle(640, 410, 400, 14, 0xffd54f);
    this.input.keyboard!.once('keydown', () => this.resolve(true));
    this.input.once('pointerdown', () => this.resolve(true));
  }

  update(_t: number, dtMs: number) {
    if (this.resolved) return;
    this.elapsed += dtMs;
    const pct = Math.max(0, 1 - this.elapsed / this.windowMs);
    this.bar.setSize(400 * pct, 14);
    if (pct <= 0) this.resolve(false);
  }

  private resolve(success: boolean) {
    if (this.resolved) return;
    this.resolved = true;
    const lines = success ? QTE_LINES.success : QTE_LINES.miss;
    const text = this.add.text(640, 480, lines[Math.floor(Math.random() * lines.length)], {
      fontFamily: 'serif', fontSize: '32px', color: success ? '#a5d6a7' : '#8a8a92', stroke: '#000', strokeThickness: 5,
    }).setOrigin(0.5);
    this.tweens.add({ targets: text, alpha: 0.9, duration: 600 });
    this.time.delayedCall(700, () => {
      this.game2.nibenResult(success);
      this.scene.stop();
      this.game2.overlayClosed();
      this.game2.resumeGame('qte');
    });
  }
}
