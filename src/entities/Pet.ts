import Phaser from 'phaser';
import { PetSystem, type PetIntent, PET_ATTACK_RANGE } from '../systems/PetSystem';
import type { TargetRef } from '../systems/WeaponSystem';

const PET_SPEED = 260;

/**
 * 小小猫渲染壳（spec §10 PetSystem 驱动）：状态机在 PetSystem（已测），
 * 本类只做位置推进 + 贴图切换（xxm_run / xxm_pounce / xxm_fluff）。
 */
export class Pet extends Phaser.GameObjects.Sprite {
  readonly system = new PetSystem();
  private animTimer = 0;
  private frameIdx = 0;

  constructor(scene: Phaser.Scene, x: number, y: number) {
    super(scene, x, y, 'xxm_run', 0);
    scene.add.existing(this);
  }

  /** 返回本帧意图（attack/heal 由 GameScene 落地） */
  tick(dt: number, now: number, playerX: number, playerY: number, playerMoved: boolean, nearestEnemy: TargetRef | null): PetIntent {
    const intent = this.system.update({
      now,
      petX: this.x,
      petY: this.y,
      playerX,
      playerY,
      playerMoved,
      nearestEnemy,
    });

    if (intent.kind === 'moveTo') {
      const dx = intent.x - this.x;
      const dy = intent.y - this.y;
      const d = Math.hypot(dx, dy);
      // 回位时不用贴脸，留 24px 跟随距离
      const stop = this.system.state === 'seek' ? PET_ATTACK_RANGE * 0.8 : 24;
      if (d > stop) {
        this.x += (dx / d) * PET_SPEED * dt;
        this.y += (dy / d) * PET_SPEED * dt;
        if (dx !== 0) this.setFlipX(dx < 0);
      }
    }

    // 贴图/动画
    const state = this.system.state;
    if (state === 'fluffed') {
      this.setTexture('xxm_fluff', 0);
    } else if (state === 'attack') {
      this.playSheet('xxm_pounce', dt, 0.18);
    } else {
      this.playSheet('xxm_run', dt, 0.2);
    }
    return intent;
  }

  private playSheet(key: string, dt: number, interval: number): void {
    if (this.texture.key !== key) {
      this.setTexture(key, 0);
      this.frameIdx = 0;
      this.animTimer = 0;
      return;
    }
    this.animTimer += dt;
    if (this.animTimer >= interval) {
      this.animTimer = 0;
      this.frameIdx = 1 - this.frameIdx;
      this.setFrame(this.frameIdx);
    }
  }
}
