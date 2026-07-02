import Phaser from 'phaser';
import { saveStore } from '../meta/save';

// 伪 RStudio 开机仪式（spec §2）：只在第一次启动播放——拆礼物的那一刻。
const LINES = [
  { text: 'R version 4.4.1 (2026-07-02) -- "Toutou Edition"', delay: 200, color: '#8a8a92' },
  { text: '> install.packages("toutou.adventure")', delay: 600, color: '#d8d8e0', type: true },
  { text: '正在解析依赖关系...', delay: 500, color: '#8a8a92' },
  { text: '  加载 猪猪核心包 (1.2.0) ... OK', delay: 420, color: '#7ec87e' },
  { text: '  加载 奶茶依赖 (BOBA >= 3.0) ... OK', delay: 420, color: '#7ec87e' },
  { text: '  加载 单细胞测序模块 (scRNA) ... OK', delay: 420, color: '#7ec87e' },
  { text: '  加载 波士顿地图数据 (火鸡出没注意) ... OK', delay: 480, color: '#7ec87e' },
  { text: '警告: 检测到 2 只布偶猫进程占用内存', delay: 700, color: '#e8b04a' },
  { text: '  > 蛋挞.exe 拒绝被结束任务', delay: 550, color: '#e8b04a' },
  { text: '  > 小小猫.exe 正在蹭 CPU', delay: 550, color: '#e8b04a' },
  { text: '编译中: [##########----------] 50%', delay: 600, color: '#8ab4d8', bar: true },
  { text: '> library(头头历险记)', delay: 700, color: '#d8d8e0', type: true },
  { text: '✔ 载入完成。祝头头下班顺利。', delay: 900, color: '#e8c86a' },
];

export class BootRitual extends Phaser.Scene {
  private idx = 0;
  private yPos = 120;
  private done = false;

  constructor() {
    super('BootRitual');
  }

  create() {
    const save = saveStore.load();
    if (save.settings.firstBootDone) {
      this.scene.start('Boot');
      return;
    }
    this.add.rectangle(640, 360, 1280, 720, 0x14141c);
    this.add
      .text(24, 16, 'RStudio — toutou_adventure.Rproj', { fontFamily: 'monospace', fontSize: '14px', color: '#5a5a68' });
    this.add.rectangle(640, 44, 1280, 2, 0x2a2a38);
    this.add
      .text(640, 690, '[ 按任意键跳过 ]', { fontFamily: 'monospace', fontSize: '13px', color: '#44444f' })
      .setOrigin(0.5);
    this.input.keyboard!.once('keydown', () => this.finish());
    this.input.once('pointerdown', () => this.finish());
    this.next();
  }

  private next() {
    if (this.done) return;
    if (this.idx >= LINES.length) {
      this.time.delayedCall(700, () => this.finish());
      return;
    }
    const line = LINES[this.idx++];
    if (line.bar) {
      // 进度条动画行
      const text = this.add.text(60, this.yPos, '', { fontFamily: 'monospace', fontSize: '16px', color: line.color });
      this.yPos += 26;
      let pct = 0;
      const timer = this.time.addEvent({
        delay: 60,
        repeat: 19,
        callback: () => {
          pct += 5;
          const filled = Math.round(pct / 5);
          text.setText(`编译中: [${'#'.repeat(filled)}${'-'.repeat(20 - filled)}] ${pct}%`);
          if (pct >= 100) {
            timer.remove();
            this.time.delayedCall(line.delay, () => this.next());
          }
        },
      });
      return;
    }
    if (line.type) {
      // 打字机行
      const text = this.add.text(60, this.yPos, '', { fontFamily: 'monospace', fontSize: '16px', color: line.color });
      this.yPos += 26;
      let i = 0;
      const timer = this.time.addEvent({
        delay: 35,
        repeat: line.text.length - 1,
        callback: () => {
          text.setText(line.text.slice(0, ++i));
          if (i >= line.text.length) {
            timer.remove();
            this.time.delayedCall(line.delay, () => this.next());
          }
        },
      });
      return;
    }
    this.add.text(60, this.yPos, line.text, { fontFamily: 'monospace', fontSize: '16px', color: line.color });
    this.yPos += 26;
    this.time.delayedCall(line.delay, () => this.next());
  }

  private finish() {
    if (this.done) return;
    this.done = true;
    const save = saveStore.load();
    save.settings.firstBootDone = true;
    saveStore.persist(save);
    // “编译炸开”转场
    this.cameras.main.flash(500, 232, 200, 106);
    this.time.delayedCall(450, () => this.scene.start('Boot'));
  }
}
