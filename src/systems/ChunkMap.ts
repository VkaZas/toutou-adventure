import { Rng } from '../core/rng';

// 无限分块地图（spec §3.1/§3.2）。纯逻辑：spawn/despawn 决策与内容掷骰，渲染由 GameScene 做。
export const CHUNK_SIZE = 512;
/** 视野内保留圈数；超出 KEEP_RINGS+1 的回收 */
const KEEP_RINGS = 2;

export type DistrictId = 'longwood' | 'chinatown' | 'backbay' | 'cambridge';

export interface DecorationSpec {
  key: string;
  x: number;
  y: number;
}

export interface LandmarkSpec {
  type: string; // landmarks.ts 的地标类型 id
  brand?: string; // 奶茶店品牌 id
  x: number;
  y: number;
  uid: string; // chunk 唯一（限次/CD 追踪键）
}

export interface ChunkSpec {
  key: string;
  cx: number;
  cy: number;
  district: DistrictId;
  landmark: LandmarkSpec | null;
  decorations: DecorationSpec[];
}

export interface ChunkContentTables {
  /** 地标类型 → 权重（district 覆盖后） */
  landmarkWeights(district: DistrictId): Record<string, number>;
  /** 奶茶品牌池（已解锁的） */
  teaBrands(): string[];
  /** 街区装饰键集 */
  decorationKeys(district: DistrictId): string[];
}

/** 每 chunk 出地标的概率（≈每 3×3 chunk 一个） */
const LANDMARK_CHANCE = 1 / 9;
const DECOR_PER_CHUNK_MAX = 4;
/** district 噪声块尺寸（8×8 chunk） */
const DISTRICT_BLOCK = 8;
const DISTRICTS: DistrictId[] = ['longwood', 'chinatown', 'backbay', 'cambridge'];

export class ChunkMap {
  private active = new Map<string, ChunkSpec>();

  constructor(
    private runSeed: string,
    private tables: ChunkContentTables,
  ) {}

  districtAt(cx: number, cy: number): DistrictId {
    const bx = Math.floor(cx / DISTRICT_BLOCK);
    const by = Math.floor(cy / DISTRICT_BLOCK);
    const rng = new Rng(`${this.runSeed}|district|${bx}|${by}`);
    return DISTRICTS[rng.int(0, DISTRICTS.length - 1)];
  }

  /** 每帧调用：返回需生成与需回收的 chunk */
  update(px: number, py: number): { spawn: ChunkSpec[]; despawn: string[] } {
    const ccx = Math.floor(px / CHUNK_SIZE);
    const ccy = Math.floor(py / CHUNK_SIZE);
    const spawn: ChunkSpec[] = [];
    const wanted = new Set<string>();
    for (let dy = -KEEP_RINGS; dy <= KEEP_RINGS; dy++) {
      for (let dx = -KEEP_RINGS; dx <= KEEP_RINGS; dx++) {
        const cx = ccx + dx;
        const cy = ccy + dy;
        const key = `${cx}|${cy}`;
        wanted.add(key);
        if (!this.active.has(key)) {
          const spec = this.generate(cx, cy);
          this.active.set(key, spec);
          spawn.push(spec);
        }
      }
    }
    const despawn: string[] = [];
    for (const key of this.active.keys()) {
      if (!wanted.has(key)) {
        despawn.push(key);
        this.active.delete(key);
      }
    }
    return { spawn, despawn };
  }

  /** 浮动原点平移后调用：所有 chunk 世界坐标整体偏移 */
  shiftOrigin(dx: number, dy: number): void {
    // chunk 键是网格坐标+种子derived，世界坐标由 GameScene 计算时加偏移；
    // 逻辑层记录的 spec 内坐标是"chunk 内偏移"，无需变更。
    void dx;
    void dy;
  }

  private generate(cx: number, cy: number): ChunkSpec {
    const district = this.districtAt(cx, cy);
    const rng = new Rng(`${this.runSeed}|chunk|${cx}|${cy}`);
    let landmark: LandmarkSpec | null = null;
    if (rng.chance(LANDMARK_CHANCE)) {
      const weights = this.tables.landmarkWeights(district);
      const type = weightedPick(rng, weights);
      if (type) {
        landmark = {
          type,
          brand: type === 'teashop' ? rng.pick(this.tables.teaBrands()) : undefined,
          x: rng.between(CHUNK_SIZE * 0.25, CHUNK_SIZE * 0.75),
          y: rng.between(CHUNK_SIZE * 0.25, CHUNK_SIZE * 0.75),
          uid: `${cx}|${cy}|${type}`,
        };
      }
    }
    const decorations: DecorationSpec[] = [];
    const keys = this.tables.decorationKeys(district);
    const n = rng.int(1, DECOR_PER_CHUNK_MAX);
    for (let i = 0; i < n; i++) {
      decorations.push({
        key: rng.pick(keys),
        x: rng.between(16, CHUNK_SIZE - 16),
        y: rng.between(16, CHUNK_SIZE - 16),
      });
    }
    return { key: `${cx}|${cy}`, cx, cy, district, landmark, decorations };
  }
}

function weightedPick(rng: Rng, weights: Record<string, number>): string | null {
  const entries = Object.entries(weights).filter(([, w]) => w > 0);
  const total = entries.reduce((s, [, w]) => s + w, 0);
  if (total <= 0) return null;
  let roll = rng.next() * total;
  for (const [k, w] of entries) {
    roll -= w;
    if (roll <= 0) return k;
  }
  return entries[entries.length - 1][0];
}
