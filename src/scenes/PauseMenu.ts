import Phaser from 'phaser';
import type { GameScene } from './GameScene';
import { saveStore } from '../meta/save';
import { drawPanel, makeButton, type UiButton, GOLD_DARK } from './ui/kit';

const VOLUME_STEPS = [0, 25, 50, 75, 100];

/**
 * 暂停菜单完整版（Task 15）：音量 0/25/50/75/100 循环、震动开关、低特效开关、
 * 放弃本局（二次确认）。设置项即时写存档（AudioSystem 每次播放读 volume）。
 */
export class PauseMenu extends Phaser.Scene {
  private game2!: GameScene;
  private volumeBtn!: UiButton;
  private shakeBtn!: UiButton;
  private lowFxBtn!: UiButton;
  private abandonBtn!: UiButton;
  private abandonArmed = false;

  constructor() {
    super('PauseMenu');
  }

  create(data: { game: GameScene }) {
    this.game2 = data.game;
    this.abandonArmed = false;
    this.add.rectangle(640, 360, 1280, 720, 0x000000, 0.66);
    drawPanel(this, 640, 368, 460, 470);
    this.add.text(640, 186, '⏸ 摸鱼中', { fontFamily: 'serif', fontSize: '36px', color: '#e8c86a' }).setOrigin(0.5);
    this.add.text(640, 226, '（波士顿的怪也停下来等你）', { fontFamily: 'serif', fontSize: '14px', color: '#8a8292' }).setOrigin(0.5);

    const save = saveStore.load();
    this.volumeBtn = makeButton(this, 640, 288, this.volumeLabel(save.settings.volume), () => this.cycleVolume(), { width: 340 });
    this.shakeBtn = makeButton(this, 640, 344, `震动　${save.settings.shake ? '开' : '关'}`, () => this.toggleShake(), { width: 340 });
    this.lowFxBtn = makeButton(this, 640, 400, `低特效模式　${save.settings.lowFx ? '开' : '关'}`, () => this.toggleLowFx(), { width: 340 });

    makeButton(this, 640, 472, '[Esc] 继续上班', () => this.resume(), { width: 340, color: '#a5d6a7' });
    this.abandonBtn = makeButton(this, 640, 528, '[A] 提前跑路（放弃本局）', () => this.tryAbandon(), {
      width: 340, color: '#ef9a9a',
    });

    const kb = this.input.keyboard!;
    kb.on('keydown-ESC', () => this.resume());
    kb.on('keydown-A', () => this.tryAbandon());
    kb.on('keydown-M', () => this.cycleVolume());
  }

  private volumeLabel(v: number): string {
    return `音量　${Math.round(v * 100)}%`;
  }

  private cycleVolume() {
    const save = saveStore.load();
    const cur = Math.round(save.settings.volume * 100);
    // 循环到下一档（非档位值如默认 70% 归入最近的上一档语义：下一档取第一个 > cur）
    const next = VOLUME_STEPS.find((s) => s > cur) ?? VOLUME_STEPS[0];
    save.settings.volume = next / 100;
    saveStore.persist(save);
    this.volumeBtn.setText(this.volumeLabel(save.settings.volume));
  }

  private toggleShake() {
    const save = saveStore.load();
    save.settings.shake = !save.settings.shake;
    saveStore.persist(save);
    this.shakeBtn.setText(`震动　${save.settings.shake ? '开' : '关'}`);
  }

  private toggleLowFx() {
    const save = saveStore.load();
    save.settings.lowFx = !save.settings.lowFx;
    saveStore.persist(save);
    this.lowFxBtn.setText(`低特效模式　${save.settings.lowFx ? '开' : '关'}`);
  }

  private tryAbandon() {
    if (!this.abandonArmed) {
      this.abandonArmed = true;
      this.abandonBtn.setText('确定不干了？再按一次');
      this.abandonBtn.zone.setStrokeStyle(2, 0xef5350, 1);
      this.time.delayedCall(2500, () => {
        if (this.abandonArmed && this.scene.isActive()) {
          this.abandonArmed = false;
          this.abandonBtn.setText('[A] 提前跑路（放弃本局）');
          this.abandonBtn.zone.setStrokeStyle(2, GOLD_DARK, 0.95);
        }
      });
      return;
    }
    this.scene.stop();
    this.game2.resumeGame('menu');
    this.game2.abandonRun();
  }

  private resume() {
    this.scene.stop();
    this.game2.resumeGame('menu');
  }
}
