/**
 * 浮动原点（spec §3.1，审查 #1 修正）：
 * 玩家离原点超过阈值时，把整个世界（含相机）平移回原点附近，
 * 防止大坐标下深度排序/浮点精度/物理退化。
 * chunk 网格键不受影响——GameScene 维护 worldOffset（累计平移量），
 * 逻辑坐标 = 渲染坐标 + worldOffset。
 */
export const ORIGIN_LIMIT = 8192;

export interface OriginShift {
  dx: number;
  dy: number;
}

export class FloatingOrigin {
  /** 累计平移量：逻辑世界坐标 = 渲染坐标 + offset */
  offsetX = 0;
  offsetY = 0;

  /** 渲染坐标超界时返回需要施加到所有显示对象上的平移量 */
  check(renderX: number, renderY: number): OriginShift | null {
    if (Math.abs(renderX) < ORIGIN_LIMIT && Math.abs(renderY) < ORIGIN_LIMIT) return null;
    const dx = -Math.round(renderX / CHUNKY) * CHUNKY;
    const dy = -Math.round(renderY / CHUNKY) * CHUNKY;
    this.offsetX -= dx;
    this.offsetY -= dy;
    return { dx, dy };
  }

  /** 渲染坐标 → 逻辑坐标（chunk 计算用） */
  toLogicalX(renderX: number): number {
    return renderX + this.offsetX;
  }

  toLogicalY(renderY: number): number {
    return renderY + this.offsetY;
  }
}

/** 平移量对齐到 chunk 尺寸的整数倍，保证 chunk 网格无缝 */
const CHUNKY = 512;
