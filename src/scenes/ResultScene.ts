import Phaser from 'phaser';

interface ResultData {
  won: boolean;
  time: number;
  kills: number;
  gold: number;
  goldFinal: number;
  comforts: string[];
  level: number;
  cause: string;
  bossesDefeated: string[];
  landmarksFound: number;
  freshUnlocks: string[];
  nearestUnlocks: string[];
  bondGains: Record<string, number>;
  nibenStacks: number;
}

const COMFORT_LABELS: Record<string, string> = {
  overtime_pay: '加班费：败局金币 +20%',
  morning_bonus: '早安头头：每日首局 ×1.5',
  bento_next: '连败关怀：下局爱心便当已备好',
  pig_pity: '猪玩具保底已激活',
};

/**
 * 结算页（最小可用版：好消息优先排序，spec §8.6）。
 * TODO(Task15): 拍立得成绩卡 / 羁绊增量动画 / 完整排版。
 */
export class ResultScene extends Phaser.Scene {
  constructor() {
    super('Result');
  }

  create(data: ResultData) {
    const title = data.won ? '🎉 成功下班！' : '加班到力竭……';
    this.add.text(640, 90, title, { fontFamily: 'serif', fontSize: '42px', color: data.won ? '#a5d6a7' : '#e8c86a' }).setOrigin(0.5);

    // 好消息优先：收获 → 长线进度 → 死亡信息（spec §8.6）
    const lines: string[] = [
      `本局总获得 ${data.gold} 金币 → 带回 ${data.goldFinal}`,
      ...data.comforts.map((c) => `☆ ${COMFORT_LABELS[c] ?? c}`),
      `等级 Lv.${data.level}   击杀 ${data.kills}   发现地标 ${data.landmarksFound} 处`,
      data.bossesDefeated.length > 0 ? `击败同事：${data.bossesDefeated.join('、')}` : '',
      data.nibenStacks > 0 ? `“你才笨”反驳成功 ${data.nibenStacks} 次 —— 头头依然很棒` : '头头依然很棒',
      '',
      ...data.freshUnlocks.map((u) => `✔ 新解锁：${u}`),
      ...data.nearestUnlocks.map((u) => `▹ 快达成：${u}`),
      ...Object.entries(data.bondGains)
        .filter(([, v]) => v > 0)
        .map(([k, v]) => `♥ 羁绊 ${k} +${v}`),
    ];
    if (!data.won && data.cause) lines.push('', `死因：被${data.cause}纠缠到下班失败`);

    this.add.text(320, 160, lines.filter((l) => l !== undefined).join('\n'), {
      fontFamily: 'serif', fontSize: '19px', color: '#e0d8c8', lineSpacing: 8, wordWrap: { width: 720 },
    });

    this.add.text(640, 660, '[Enter / 点击] 回家', { fontFamily: 'monospace', fontSize: '17px', color: '#8a8a92' }).setOrigin(0.5);
    this.input.keyboard!.once('keydown-ENTER', () => this.scene.start('Home'));
    this.input.once('pointerdown', () => this.scene.start('Home'));
  }
}
