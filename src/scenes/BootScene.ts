import Phaser from 'phaser';
import { createRuntimeTextures } from '../core/textures';
import { createGameTextures } from './game/extraTextures';

const GEN = 'assets/gen';

/** [贴图键, 文件名(不含 .png), 单元尺寸] —— 键名以 data 表引用为准，文件名以 manifest 为准 */
const SHEETS: [string, string, number][] = [
  // 头头
  ['toutou_walk', 'toutou_walk', 96],
  ['toutou_idle', 'toutou_idle', 96],
  ['toutou_dash', 'toutou_dash', 96],
  ['toutou_cast', 'toutou_cast', 96],
  ['toutou_faces', 'toutou_faces', 128],
  // 小小猫 / 蛋挞
  ['xxm_run', 'xxm_run', 64],
  ['xxm_pounce', 'xxm_pounce', 64],
  ['danta_dash', 'danta_dash', 64],
  // 敌种（enemies.ts sprite 键）
  ['turkeySmall', 'turkey_small', 64],
  ['turkeyBig', 'turkey_big', 96],
  ['poopMan', 'poopman', 80],
  ['movingBox', 'movingbox', 80],
  ['seagull', 'seagull', 64],
  // Boss（bosses.ts sprite 键；终 Boss 文件名 finale）
  ['boss_joanna', 'boss_joanna', 128],
  ['boss_dave', 'boss_dave', 128],
  ['boss_giuseppe', 'boss_giuseppe', 128],
  ['boss_bigBoss', 'boss_finale', 144],
];

const IMAGES: [string, string][] = [
  ['toutou_base', 'toutou_base'],
  ['toutou_hurt', 'toutou_hurt'],
  ['xxm_base', 'xxm_base'],
  ['xxm_fluff', 'xxm_fluff'],
  ['danta_base', 'danta_base'],
  // 立绘（bosses.ts portrait 键）
  ['portrait_joanna', 'portrait_joanna'],
  ['portrait_dave', 'portrait_dave'],
  ['portrait_giuseppe', 'portrait_giuseppe'],
  ['portrait_bigBoss', 'portrait_finale'],
  ['portrait_vkazas', 'portrait_vkazas'],
  ['portrait_danta', 'portrait_danta'],
  ['portrait_boarfairy', 'portrait_boarfairy'],
  // 奶茶店门面（teaMenus.ts facade 键）
  ['shop_heytea', 'shop_heytea'],
  ['shop_gongcha', 'shop_gongcha'],
  ['shop_yifang', 'shop_yifang'],
  ['shop_cixi', 'shop_cixi'],
  ['shop_tigersugar', 'shop_tiger'],
  ['shop_kungfupanda', 'shop_kungfu'],
  ['shop_dunkin', 'shop_dunkin'],
  // 地标（landmarks.ts sprite 键）
  ['lm_mailbox', 'lm_mailbox'],
  ['lm_fenway', 'lm_fenway'],
  ['lm_swanBoat', 'lm_swanboat'],
  ['lm_mitDome', 'lm_mit'],
  ['lm_tStation', 'lm_tstation'],
  ['lm_quincy', 'lm_quincy'],
  ['lm_traderJoes', 'lm_tjs'],
  ['lm_dfci', 'lm_dfci'],
  // 街区地面（districts.ts ground 键）
  ['ground_longwood', 'ground_longwood'],
  ['ground_chinatown', 'ground_chinatown'],
  ['ground_backbay', 'ground_backbay'],
  ['ground_cambridge', 'ground_cambridge'],
];

/** 资源加载（batch 1 已就绪；icon/VFX 等 batch 2 素材 Task 17 接入） */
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
    for (const [key, file, cell] of SHEETS) {
      this.load.spritesheet(key, `${GEN}/${file}.png`, { frameWidth: cell, frameHeight: cell });
    }
    for (const [key, file] of IMAGES) {
      this.load.image(key, `${GEN}/${file}.png`);
    }
  }

  create() {
    createRuntimeTextures(this);
    createGameTextures(this);
    this.createAnims();
    this.scene.start('Home');
  }

  private createAnims() {
    const mk = (key: string, tex: string, end: number, rate: number) => {
      if (this.anims.exists(key)) return;
      this.anims.create({
        key,
        frames: this.anims.generateFrameNumbers(tex, { start: 0, end }),
        frameRate: rate,
        repeat: -1,
      });
    };
    mk('toutou-walk', 'toutou_walk', 3, 10);
    mk('toutou-idle', 'toutou_idle', 1, 3);
    mk('toutou-cast', 'toutou_cast', 1, 8);
  }
}
