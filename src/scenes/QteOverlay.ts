import Phaser from 'phaser';
import type { GameScene } from './GameScene';
import { QTE_LINES } from '../data/dialogue';
import { audio } from '../systems/AudioSystem';
import { saveStore } from '../meta/save';

interface QteData {
  game: GameScene;
  successCount: number;
}

/**
 * "你笨" QTE 完整版（Task 15，spec §8.5）：
 * portrait_vkazas 渐入 + 逐字念出 "你——笨——" + 收缩判定条 + Space 判定；
 * 成功 = 头头得意表情芯片 + 全屏金闪 + "你才笨！"；miss = 蔫芯片 2s（纯演出无惩罚）。
 * 窗口宽度随累计 counter 成功次数微缩。结果经 game.nibenResult 回写。
 */
export class QteOverlay extends Phaser.Scene {
  private game2!: GameScene;
  private windowMs = 1200;
  private elapsed = 0;
  private started = false;
  private resolved = false;
  private bar!: Phaser.GameObjects.Rectangle;
  private barFrame!: Phaser.GameObjects.Graphics;
  private windupText!: Phaser.GameObjects.Text;
  private windupFull = '';
  private revealed = 0;

  constructor() {
    super('Qte');
  }

  create(data: QteData) {
    this.game2 = data.game;
    this.resolved = false;
    this.started = false;
    this.elapsed = 0;
    this.revealed = 0;
    // 窗口随累计成功次数微微变窄（spec §8.5）
    this.windowMs = Math.max(600, 1200 - data.successCount * 40);

    this.add.rectangle(640, 360, 1280, 720, 0x000000, 0.62);
    // 上下压黑边（电影感对峙）
    this.add.rectangle(640, 40, 1280, 80, 0x000000, 0.85);
    this.add.rectangle(640, 680, 1280, 80, 0x000000, 0.85);

    // vkazas 立绘渐入（左侧）
    const portrait = this.add.image(300, 340, 'portrait_vkazas').setScale(1.15).setAlpha(0);
    const pGlow = this.add.image(300, 340, 'glow64').setDisplaySize(420, 420)
      .setTint(0xffd54f).setAlpha(0).setBlendMode(Phaser.BlendModes.ADD);
    this.tweens.add({ targets: portrait, alpha: 1, x: 330, duration: 420, ease: 'Cubic.easeOut' });
    this.tweens.add({ targets: pGlow, alpha: 0.35, x: 330, duration: 420 });
    this.add.text(330, 480, 'vkazas', {
      fontFamily: 'serif', fontSize: '18px', color: '#ffd54f', stroke: '#000', strokeThickness: 4,
    }).setOrigin(0.5);

    // 逐字台词（气泡）
    this.windupFull = QTE_LINES.windup[Math.floor(Math.random() * QTE_LINES.windup.length)];
    const bubble = this.add.graphics();
    bubble.fillStyle(0x1a1622, 0.94).fillRoundedRect(510, 220, 520, 96, 18);
    bubble.lineStyle(2.5, 0xc9a227, 0.95).strokeRoundedRect(510, 220, 520, 96, 18);
    bubble.fillStyle(0x1a1622, 0.94).fillTriangle(510, 290, 470, 320, 540, 306);
    this.windupText = this.add.text(770, 268, '', {
      fontFamily: 'serif', fontSize: '42px', color: '#ffd54f', stroke: '#000', strokeThickness: 6,
    }).setOrigin(0.5);

    // 判定条
    this.add.text(770, 356, '窗口关闭前按 [Space] 反驳！', {
      fontFamily: 'monospace', fontSize: '16px', color: '#d8c8a8',
    }).setOrigin(0.5);
    this.barFrame = this.add.graphics();
    this.barFrame.fillStyle(0x000000, 0.85).fillRoundedRect(566, 386, 408, 26, 8);
    this.barFrame.lineStyle(2, 0xc9a227, 0.9).strokeRoundedRect(566, 386, 408, 26, 8);
    this.bar = this.add.rectangle(770, 399, 400, 16, 0xffd54f).setOrigin(0.5);

    // 立绘渐入完成后才开始收缩计时（演出先行）
    this.time.delayedCall(380, () => {
      this.started = true;
    });

    this.input.keyboard!.on('keydown-SPACE', () => this.tryCounter());
    this.input.on('pointerdown', () => this.tryCounter());
  }

  update(_t: number, dtMs: number) {
    if (this.resolved) return;
    // 逐字念出（占窗口前半段）
    const revealDur = Math.min(700, this.windowMs * 0.55);
    const totalChars = this.windupFull.length;
    const shouldShow = this.started
      ? Math.min(totalChars, Math.ceil(((this.elapsed + dtMs) / revealDur) * totalChars))
      : Math.min(totalChars, this.revealed);
    if (shouldShow > this.revealed) {
      this.revealed = shouldShow;
      this.windupText.setText(this.windupFull.slice(0, this.revealed));
    }
    if (!this.started) return;
    this.elapsed += dtMs;
    const pct = Math.max(0, 1 - this.elapsed / this.windowMs);
    this.bar.setSize(400 * pct, 16);
    this.bar.setFillStyle(pct < 0.3 ? 0xef5350 : 0xffd54f);
    if (pct <= 0) this.resolve(false);
  }

  private tryCounter() {
    if (this.resolved) return;
    this.resolve(true);
  }

  private resolve(success: boolean) {
    if (this.resolved) return;
    this.resolved = true;

    const line = (success ? QTE_LINES.success : QTE_LINES.miss)[
      Math.floor(Math.random() * (success ? QTE_LINES.success : QTE_LINES.miss).length)
    ];

    // 头头表情芯片（1=得意 / 2=蔫）
    const chip = this.add.sprite(950, 400, 'toutou_faces', success ? 1 : 2).setScale(0).setDepth(10);
    this.tweens.add({ targets: chip, scale: success ? 1.5 : 1.2, duration: 260, ease: 'Back.easeOut' });

    const text = this.add.text(770, 500, line, {
      fontFamily: 'serif', fontSize: success ? '38px' : '26px',
      color: success ? '#a5d6a7' : '#8a8a92', stroke: '#000', strokeThickness: 6,
    }).setOrigin(0.5).setScale(0.6).setAlpha(0);
    this.tweens.add({ targets: text, alpha: 1, scale: 1, duration: 200, ease: 'Back.easeOut' });

    if (success) {
      // 全屏金闪
      const flash = this.add.rectangle(640, 360, 1280, 720, 0xffd54f, 0.75).setDepth(20);
      this.tweens.add({ targets: flash, alpha: 0, duration: 420, ease: 'Cubic.easeOut' });
      if (saveStore.load().settings.shake) this.cameras.main.shake(160, 0.004);
      audio.qteSuccess();
      // 金色星屑
      for (let i = 0; i < 14; i++) {
        const s = this.add.image(950 + (Math.random() - 0.5) * 60, 400, 'glow64')
          .setDisplaySize(22, 22).setTint(0xffe082).setBlendMode(Phaser.BlendModes.ADD).setDepth(11);
        this.tweens.add({
          targets: s,
          x: s.x + (Math.random() - 0.5) * 320,
          y: s.y + (Math.random() - 0.5) * 260,
          alpha: 0, duration: 600 + Math.random() * 300, ease: 'Cubic.easeOut',
          onComplete: () => s.destroy(),
        });
      }
    } else {
      chip.setTint(0xb0b0c0);
      audio.qteFail();
    }

    // miss 蔫 2s；成功稍快收场
    this.time.delayedCall(success ? 950 : 2000, () => {
      this.game2.nibenResult(success);
      this.scene.stop();
      this.game2.overlayClosed();
      this.game2.resumeGame('qte');
    });
  }
}
