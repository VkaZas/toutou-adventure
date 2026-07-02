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
  // 小小猫 / 蛋挞（生成图为 2×2 小格：单帧 64×32，见 RECT_SHEETS）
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

/** 非正方形帧的动画表（128×64 图 = 4 帧 64×32：猫的小跑姿态） */
const RECT_SHEETS: [string, string, number, number][] = [
  ['xxm_run', 'xxm_run', 64, 32],
  ['xxm_pounce', 'xxm_pounce', 64, 32],
  ['danta_dash', 'danta_dash', 64, 32],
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

/** 技能/升阶/属性 icon（blessings/upgrades 表 icon 键，与文件名一致）——70 枚 */
const ICON_KEYS = [
  // 属性小卡
  'ic_attrAtk', 'ic_attrCooldown', 'ic_attrCrit', 'ic_attrGold', 'ic_attrHp', 'ic_attrPickup', 'ic_attrSpeed',
  // 五来源基技能 + 解锁/传奇/隐藏
  'ic_freestyle', 'ic_ballet', 'ic_iceStep', 'ic_breathe', 'ic_ligament', 'ic_tripleAxel',
  'ic_scSeq', 'ic_volcanoPlot', 'ic_diffExpr', 'ic_clustering', 'ic_cytof', 'ic_rstudioSuite',
  'ic_summonBug', 'ic_forLoop', 'ic_lectureAura', 'ic_niben', 'ic_buyDress', 'ic_refactor',
  'ic_pooMine', 'ic_howl', 'ic_dantaDash', 'ic_furAura', 'ic_catAssist', 'ic_demolition',
  'ic_pigCharge', 'ic_pigStomp', 'ic_rootUp', 'ic_humWave', 'ic_boarBlood', 'ic_boarKing', 'ic_boarTrueForm',
  // 升阶镀金变体 ×20
  'ic_up_balletBlack', 'ic_up_balletWhite', 'ic_up_dashButterfly', 'ic_up_dashBackstroke',
  'ic_up_seqWholeGenome', 'ic_up_seqSpatial', 'ic_up_volcanoTwoTail', 'ic_up_volcanoSignif',
  'ic_up_forRecursion', 'ic_up_forWhileTrue', 'ic_up_lectureMegaphone', 'ic_up_lecturePointBlank',
  'ic_up_mineBio', 'ic_up_mineChain', 'ic_up_furStatic', 'ic_up_furMoltSeason',
  'ic_up_chargeTwin', 'ic_up_chargeWild', 'ic_up_stompQuake', 'ic_up_stompTreasure',
  // 双重祝福 ×8（duos.ts icon 键，Task 17）
  'ic_iceBallet', 'ic_seqStorm', 'ic_scooperAlliance', 'ic_codePigRush',
  'ic_catQuake', 'ic_labBoar', 'ic_poolParty', 'ic_icedBoba',
  // 加班契约 ×4（contracts.ts icon 键，Task 17）
  'ic_contract996', 'ic_scapegoat', 'ic_crossDept', 'ic_inflation',
];

/** batch 2：UI 框/天气/家具/遗物/奶茶杯/猪玩具/胜利插画/来源配图（键=文件名） */
const IMAGES_BATCH2 = [
  // UI 底图
  'ui_cardframe', 'ui_panel', 'ui_button',
  // 天气图标（weather.ts icon 键）
  'wx_overcast', 'wx_sunny', 'wx_noreaster', 'wx_rainy', 'wx_muggy', 'wx_fourSeasons',
  // 家具贴片（furniture.ts sprite 键）
  'home_tv', 'home_sofa', 'home_catTree', 'home_fishTank', 'home_scratchBoard',
  'home_bookshelf', 'home_medalWall', 'home_fridge', 'home_balconyGarden', 'home_bigBed',
  // 遗物（relics.ts icon 键）
  'relic_earplugs', 'relic_bigPie', 'relic_pastaFork', 'relic_ooo', 'relic_coffeeCoupon',
  'relic_labGloves', 'relic_redSoxCap', 'relic_charlieCard', 'relic_pigHairpin', 'relic_waterproofBuds',
  // 奶茶杯（HUD 外带位/图鉴）
  'cup_ht_grape', 'cup_gc_panda', 'cup_yf_mango', 'cup_cx_oolong', 'cup_ts_paw', 'cup_kf_hug',
  'cup_dk_iced', 'cup_dk_munchkin', 'cup_generic_milk', 'cup_generic_fruit',
  // 猪玩具（charms.ts 12 只 + 底图；图鉴/护符页用 pig_<charmId>）
  'pig_base', 'pig_frostMane', 'pig_flameHoof', 'pig_moonHum', 'pig_kingPig', 'pig_mudRoller',
  'pig_goldTooth', 'pig_pajamaPig', 'pig_scholarPig', 'pig_springPig', 'pig_bobaPig', 'pig_gardenPig', 'pig_discoPig',
  // 胜利插画（gallery.ts）
  'end_family', 'end_teashop', 'end_swanboat', 'end_turkeys',
  // 运动/科研来源配图（卡面角标/QTE 用）
  'card_sport', 'card_science',
];

/** 资源加载（batch 1 + batch 2 UI/icon/家具/猪/插画；vfx_* 精灵 Task 17 接入） */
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
    for (const [key, file, w, h] of RECT_SHEETS) {
      this.load.spritesheet(key, `${GEN}/${file}.png`, { frameWidth: w, frameHeight: h });
    }
    for (const [key, file] of IMAGES) {
      this.load.image(key, `${GEN}/${file}.png`);
    }
    // batch 2（Task 15/16 UI 全家桶 + 家场景素材）
    for (const key of [...ICON_KEYS, ...IMAGES_BATCH2]) {
      this.load.image(key, `${GEN}/${key}.png`);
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
