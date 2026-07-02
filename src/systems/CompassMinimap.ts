import Phaser from 'phaser';

export interface MapDot {
  x: number;
  y: number;
  type: string;
  closed: boolean;
}

const MAP_RADIUS = 66;
const MAP_RANGE = 3200;
const MAP_CX = 1180;
const MAP_CY = 600;

/**
 * 极简小地图 + 罗盘（spec §3.4 导航兜底）：
 * 已发现地标圆点 + 指向最近未打烊奶茶店的指针与距离文本。
 */
export class CompassMinimap {
  private g: Phaser.GameObjects.Graphics;
  private distText: Phaser.GameObjects.Text;

  constructor(scene: Phaser.Scene) {
    this.g = scene.add.graphics().setScrollFactor(0).setDepth(1002);
    this.distText = scene.add
      .text(MAP_CX, MAP_CY + MAP_RADIUS + 14, '', { fontFamily: 'monospace', fontSize: '13px', color: '#ffd54a' })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(1002);
  }

  update(px: number, py: number, dots: MapDot[], teaTarget: { x: number; y: number } | null, lockdown: boolean): void {
    const g = this.g;
    g.clear();
    // 底盘
    g.fillStyle(0x000000, 0.45).fillCircle(MAP_CX, MAP_CY, MAP_RADIUS);
    g.lineStyle(2, 0x4a5a6a, 0.9).strokeCircle(MAP_CX, MAP_CY, MAP_RADIUS);
    // 地标点
    for (const d of dots) {
      const dx = d.x - px;
      const dy = d.y - py;
      const dist = Math.hypot(dx, dy);
      if (dist > MAP_RANGE) continue;
      const mx = MAP_CX + (dx / MAP_RANGE) * MAP_RADIUS;
      const my = MAP_CY + (dy / MAP_RANGE) * MAP_RADIUS;
      const isTea = d.type === 'teashop' || d.type === 'dunkin';
      const color = d.closed ? 0x555555 : isTea ? 0xffd54a : 0x90caf9;
      g.fillStyle(color, 1).fillCircle(mx, my, isTea ? 3 : 2.4);
    }
    // 玩家
    g.fillStyle(0xffffff, 1).fillCircle(MAP_CX, MAP_CY, 3.4);

    // 罗盘：最近未打烊奶茶店
    if (lockdown) {
      this.distText.setText('☾ 全城歇业中');
      return;
    }
    if (!teaTarget) {
      this.distText.setText('');
      return;
    }
    const dx = teaTarget.x - px;
    const dy = teaTarget.y - py;
    const dist = Math.hypot(dx, dy);
    const a = Math.atan2(dy, dx);
    const tipX = MAP_CX + Math.cos(a) * (MAP_RADIUS + 8);
    const tipY = MAP_CY + Math.sin(a) * (MAP_RADIUS + 8);
    g.fillStyle(0xffd54a, 1);
    g.fillTriangle(
      tipX + Math.cos(a) * 8, tipY + Math.sin(a) * 8,
      tipX + Math.cos(a + 2.5) * 6, tipY + Math.sin(a + 2.5) * 6,
      tipX + Math.cos(a - 2.5) * 6, tipY + Math.sin(a - 2.5) * 6,
    );
    this.distText.setText(`奶茶 ${Math.round(dist)}m`);
  }
}
