import Phaser from 'phaser';

/**
 * 本作补充运行时纹理（金币/装饰/道具等未走 AI 生图的小件）。
 * 与 core/textures.ts 的引擎基元分开维护，BootScene create 时调用一次。
 */
export function createGameTextures(scene: Phaser.Scene): void {
  if (scene.textures.exists('goldCoin')) return;
  const g = scene.make.graphics({ x: 0, y: 0 }, false);

  // 金币（外圈深金 + 内圈亮金 + 高光）
  g.fillStyle(0xb8860b, 1).fillCircle(9, 9, 8);
  g.fillStyle(0xffd54a, 1).fillCircle(9, 9, 6.5);
  g.fillStyle(0xfff3b0, 1).fillCircle(6.5, 6.5, 2);
  g.generateTexture('goldCoin', 18, 18);
  g.clear();

  // 假金币（画大饼：微微发绿，spec §7.2）
  g.fillStyle(0x6b8e23, 1).fillCircle(9, 9, 8);
  g.fillStyle(0xc0d860, 1).fillCircle(9, 9, 6.5);
  g.generateTexture('fakeGold', 18, 18);
  g.clear();

  // 需求便签（小 Dave）
  g.fillStyle(0xfff176, 1).fillRect(0, 0, 16, 16);
  g.fillStyle(0xc9a227, 1).fillRect(0, 0, 16, 3);
  g.generateTexture('stickyNote', 16, 16);
  g.clear();

  // 会议邀请地面件（印度老板）
  g.fillStyle(0xffffff, 1).fillRect(0, 0, 30, 22);
  g.fillStyle(0xd32f2f, 1).fillRect(0, 0, 30, 6);
  g.lineStyle(2, 0x888888, 1).strokeRect(1, 1, 28, 20);
  g.generateTexture('meetingInvite', 30, 22);
  g.clear();

  // 邮件弹幕（deadline mail）
  g.fillStyle(0xf5f5f5, 1).fillRect(0, 0, 22, 15);
  g.lineStyle(2, 0xd32f2f, 1).strokeRect(1, 1, 20, 13);
  g.lineStyle(2, 0xd32f2f, 1);
  g.beginPath();
  g.moveTo(1, 1);
  g.lineTo(11, 9);
  g.lineTo(21, 1);
  g.strokePath();
  g.generateTexture('mailBullet', 22, 15);
  g.clear();

  // 意面回旋镖（古赛皮）
  g.fillStyle(0xf3c377, 1);
  g.slice(16, 16, 14, Phaser.Math.DegToRad(-60), Phaser.Math.DegToRad(120), false);
  g.fillPath();
  g.fillStyle(0xd32f2f, 1).fillCircle(10, 10, 3).fillCircle(20, 14, 3);
  g.generateTexture('pastaBoomerang', 32, 32);
  g.clear();

  // 棒球（Fenway 棒球雨）
  g.fillStyle(0xf5f5f5, 1).fillCircle(8, 8, 7);
  g.lineStyle(1.5, 0xd32f2f, 1).strokeCircle(8, 8, 4.5);
  g.generateTexture('baseball', 16, 16);
  g.clear();

  // U-Haul 车体（Storrowed!）
  g.fillStyle(0xf28b30, 1).fillRect(0, 20, 150, 60);
  g.fillStyle(0xffffff, 1).fillRect(6, 26, 138, 40);
  g.fillStyle(0x37474f, 1).fillRect(150, 34, 42, 46);
  g.fillStyle(0x90caf9, 1).fillRect(156, 40, 22, 16);
  g.fillStyle(0x1a1a1a, 1).fillCircle(30, 84, 10).fillCircle(120, 84, 10).fillCircle(170, 84, 10);
  g.generateTexture('uhaul', 192, 96);
  g.clear();

  // 打烊卷帘门（地标歇业覆盖片）
  g.fillStyle(0x9e9e9e, 1).fillRect(0, 0, 96, 64);
  g.fillStyle(0x757575, 1);
  for (let y = 0; y < 64; y += 10) g.fillRect(0, y, 96, 4);
  g.generateTexture('shutter', 96, 64);
  g.clear();

  // 说教/闲聊气泡（vkazas 光环、Joanna 弹幕）
  g.fillStyle(0xffffff, 0.95).fillCircle(12, 10, 9);
  g.fillTriangle(8, 17, 14, 17, 9, 23);
  g.fillStyle(0x37474f, 1).fillCircle(8, 10, 1.5).fillCircle(12, 10, 1.5).fillCircle(16, 10, 1.5);
  g.generateTexture('chatBubble', 24, 24);
  g.clear();

  // 猫屎地雷
  g.fillStyle(0x6d4c41, 1).fillCircle(10, 13, 7);
  g.fillStyle(0x8d6e63, 1).fillCircle(10, 9, 5);
  g.fillStyle(0x8d6e63, 1).fillCircle(10, 6, 3);
  g.generateTexture('pooMine', 20, 20);
  g.clear();

  // 小猪（冲锋/野猪王共用底图，跑动靠缩放晃动）
  g.fillStyle(0xf8bbd0, 1).fillEllipse(14, 12, 22, 15);
  g.fillStyle(0xf48fb1, 1).fillCircle(24, 10, 6);
  g.fillStyle(0xef9a9a, 1).fillEllipse(26, 11, 5, 4);
  g.fillStyle(0x4e342e, 1).fillCircle(23, 8, 1.2);
  g.generateTexture('pigMissile', 32, 24);
  g.clear();

  // 街区装饰基元（deco_* 生图未排期 → 程序化剪影，district tint 由场景着色）
  // 灯柱
  g.fillStyle(0x455a64, 1).fillRect(6, 8, 4, 40);
  g.fillStyle(0xffe082, 1).fillCircle(8, 6, 6);
  g.generateTexture('decoLamp', 16, 48);
  g.clear();
  // 树/灌木
  g.fillStyle(0x4e342e, 1).fillRect(13, 26, 6, 14);
  g.fillStyle(0x558b2f, 1).fillCircle(16, 16, 14);
  g.fillStyle(0x689f38, 1).fillCircle(10, 20, 8).fillCircle(23, 19, 8);
  g.generateTexture('decoTree', 32, 40);
  g.clear();
  // 杂物箱/报刊亭
  g.fillStyle(0x546e7a, 1).fillRect(0, 8, 28, 24);
  g.fillStyle(0x78909c, 1).fillRect(2, 10, 24, 10);
  g.fillStyle(0x37474f, 1).fillRect(2, 22, 24, 8);
  g.generateTexture('decoBox', 28, 32);
  g.clear();
  // 消防栓
  g.fillStyle(0xc62828, 1).fillRect(6, 10, 8, 16).fillCircle(10, 9, 5);
  g.fillStyle(0xef5350, 1).fillRect(2, 14, 16, 4);
  g.generateTexture('decoHydrant', 20, 28);
  g.clear();

  // 天鹅船（乘船无敌演出）
  g.fillStyle(0xf5f5f5, 1).fillEllipse(28, 26, 48, 16);
  g.fillStyle(0xffffff, 1).fillCircle(44, 14, 8);
  g.fillStyle(0xffb300, 1).fillTriangle(52, 12, 58, 14, 52, 17);
  g.fillStyle(0x90caf9, 0.6).fillEllipse(28, 34, 56, 8);
  g.generateTexture('swanRide', 64, 40);
  g.clear();

  // 遗物拾取物底座
  g.fillStyle(0x4a3a6a, 1).fillRoundedRect(0, 0, 26, 26, 6);
  g.fillStyle(0xe8c86a, 1).fillRoundedRect(3, 3, 20, 20, 4);
  g.generateTexture('relicDrop', 26, 26);
  g.clear();

  // 猪玩具掉落
  g.fillStyle(0xf8bbd0, 1).fillCircle(10, 10, 9);
  g.fillStyle(0xf48fb1, 1).fillEllipse(10, 12, 8, 6);
  g.fillStyle(0x4e342e, 1).fillCircle(7, 8, 1.2).fillCircle(13, 8, 1.2);
  g.generateTexture('pigToy', 20, 20);
  g.clear();

  g.destroy();

  // 受击屏边红晕（替代全屏 flash 的高级反馈，Task 17）：径向渐变 canvas 纹理
  if (!scene.textures.exists('hurtVignette')) {
    const canvas = scene.textures.createCanvas('hurtVignette', 320, 180);
    if (canvas) {
      const ctx = canvas.getContext();
      const grad = ctx.createRadialGradient(160, 90, 55, 160, 90, 185);
      grad.addColorStop(0, 'rgba(140,12,12,0)');
      grad.addColorStop(0.55, 'rgba(140,12,12,0.06)');
      grad.addColorStop(0.85, 'rgba(150,14,14,0.5)');
      grad.addColorStop(1, 'rgba(160,16,16,0.95)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 320, 180);
      canvas.refresh();
    }
  }
}

/** 街区装饰键 → 程序化纹理映射（districts.ts 的 deco_* 键落到 4 类剪影） */
const DECO_FALLBACK: Record<string, string> = {
  deco_ambulance: 'decoBox',
  deco_labSign: 'decoLamp',
  deco_scrubsPerson: 'decoHydrant',
  deco_coffeeCart: 'decoBox',
  deco_paifang: 'decoBox',
  deco_hmart: 'decoBox',
  deco_lantern: 'decoLamp',
  deco_menuBoard: 'decoHydrant',
  deco_brownstone: 'decoBox',
  deco_gaslamp: 'decoLamp',
  deco_flowerbox: 'decoTree',
  deco_cobblestone: 'decoHydrant',
  deco_bikeRack: 'decoBox',
  deco_chalkFormula: 'decoHydrant',
  deco_freeBooks: 'decoBox',
  deco_squirrel: 'decoTree',
};

export function decoTexture(key: string): string {
  return DECO_FALLBACK[key] ?? 'decoTree';
}
