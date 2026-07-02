import Phaser from 'phaser';
import type { LetterDef } from '../data/letters';

interface LetterData {
  letter: LetterDef;
  onClose: () => void;
}

/** 邮筒信件 UI（spec §8.4）：简单一屏文字，点击/Enter 收好 */
export class LetterOverlay extends Phaser.Scene {
  constructor() {
    super('Letter');
  }

  create(data: LetterData) {
    this.add.rectangle(640, 360, 1280, 720, 0x000000, 0.65);
    this.add.rectangle(640, 360, 640, 480, 0xf5efdc, 0.98).setStrokeStyle(3, 0xc9a227);
    this.add.text(640, 170, `✉ ${data.letter.title}`, { fontFamily: 'serif', fontSize: '28px', color: '#5a4a2a' }).setOrigin(0.5);
    this.add.text(640, 360, data.letter.body, {
      fontFamily: 'serif', fontSize: '20px', color: '#3a3226', align: 'center', lineSpacing: 12, wordWrap: { width: 540 },
    }).setOrigin(0.5);
    this.add.text(640, 560, '[点击 / Enter] 小心收好', { fontFamily: 'monospace', fontSize: '14px', color: '#8a7a5a' }).setOrigin(0.5);
    const close = () => {
      this.scene.stop();
      data.onClose();
    };
    this.input.keyboard!.once('keydown-ENTER', close);
    this.input.once('pointerdown', close);
  }
}
