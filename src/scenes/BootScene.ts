import Phaser from 'phaser';
import { createRuntimeTextures } from '../core/textures';

const GEN = 'assets/gen';

/** 资源加载（素材条目随 batch 1/2 逐步补齐） */
export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  preload() {
    const bar = this.add.rectangle(640, 360, 4, 8, 0xe8c86a);
    this.load.on('progress', (v: number) => bar.setSize(400 * v, 8));
    this.load.on('loaderror', (file: Phaser.Loader.File) => {
      console.warn('asset missing:', file.key);
    });
    void GEN; // batch 1 生成后在此登记 spritesheet/image
  }

  create() {
    createRuntimeTextures(this);
    this.scene.start('Home');
  }
}
