import type { Enemy } from '../entities/Enemy';
import type { GameScene } from '../scenes/GameScene';

/**
 * Boss 导演 —— Task 14 完整实现（钟声→清场→立绘登场→招式→绩效评估/遗物/契约）。
 * 当前为接口占位：钟声只做刷怪抑制与播报。
 */
export class BossDirector {
  activeBoss: Enemy | null = null;

  constructor(private game: GameScene) {}

  onBell(bossId: string): void {
    this.game.director.suppress(this.game.gameTime + 4);
    this.game.toast(`钟声响起……（${bossId} 即将登场 — Task 14）`);
  }

  update(dt: number, now: number): void {
    void dt;
    void now;
  }

  shiftOrigin(dx: number, dy: number): void {
    void dx;
    void dy;
  }

  onPostureBreak(e: Enemy): void {
    void e;
  }

  modifyBossDamage(e: Enemy, amount: number): number {
    void e;
    return amount;
  }

  onBossKilled(e: Enemy, x: number, y: number): void {
    void e;
    void x;
    void y;
  }
}
