import type { ChunkSpec } from '../../systems/ChunkMap';
import type { RelicDef } from '../../data/relics';
import type { GameScene } from '../GameScene';

/**
 * 地标实体控制器 —— Task 13 完整实现。
 * 当前为接口占位：chunk 生成/回收与 GameScene 的挂点已接好。
 */
export class LandmarkController {
  constructor(private game: GameScene) {
    void this.game;
  }

  spawnLandmark(spec: ChunkSpec, baseX: number, baseY: number): void {
    void spec;
    void baseX;
    void baseY;
  }

  despawnChunk(key: string): void {
    void key;
  }

  update(dt: number, now: number): void {
    void dt;
    void now;
  }

  updateHud(): void {}

  shiftOrigin(dx: number, dy: number): void {
    void dx;
    void dy;
  }

  setNightFactor(f: number): void {
    void f;
  }

  spawnRelicDrop(relic: RelicDef, x: number, y: number): void {
    void relic;
    void x;
    void y;
  }

  spawnPigDrop(pigId: string, x: number, y: number): void {
    void pigId;
    void x;
    void y;
  }

  hasDateLetterToday(): boolean {
    return false;
  }
}
