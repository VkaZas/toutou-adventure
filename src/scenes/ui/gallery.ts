import type { SaveData } from '../../meta/save';

// 胜利插画图鉴（spec §8.8：v1 四张，低门槛条件解锁；未解锁剪影+???）。
// 纯逻辑模块（无 Phaser 依赖）——解锁判定可无头测试。
// save.gallery 同时承载：插画 id（end_*）+ 双重祝福首次触发记录（duo_<id>）。

export interface GalleryDef {
  id: string;
  image: string;
  nameZh: string;
  /** 未解锁时的提示（不剧透画面内容） */
  hint: string;
  cond: (save: SaveData) => boolean;
}

const stat = (save: SaveData, key: string): number => save.unlockStats[key] ?? 0;

export const GALLERY: GalleryDef[] = [
  {
    id: 'end_family', image: 'end_family', nameZh: '下班后的晚上',
    hint: '成功下班 1 次',
    cond: (s) => stat(s, 'wins') >= 1,
  },
  {
    id: 'end_teashop', image: 'end_teashop', nameZh: '奶茶常客',
    hint: '累计喝掉 10 杯奶茶',
    cond: (s) => stat(s, 'tea_cups') >= 10,
  },
  {
    id: 'end_swanboat', image: 'end_swanboat', nameZh: '天鹅船之约',
    hint: '乘坐天鹅船 2 次',
    cond: (s) => stat(s, 'swan_rides') >= 2,
  },
  {
    id: 'end_turkeys', image: 'end_turkeys', nameZh: '火鸡的敬意',
    hint: '累计击杀 500 个日常之怪',
    cond: (s) => stat(s, 'kills_total') >= 500,
  },
];

/** 扫描并写入新达成的插画（写 save.gallery，持久化由调用方负责）；返回本次新解锁 */
export function syncGallery(save: SaveData): GalleryDef[] {
  const fresh: GalleryDef[] = [];
  for (const g of GALLERY) {
    if (save.gallery.includes(g.id)) continue;
    if (g.cond(save)) {
      save.gallery.push(g.id);
      fresh.push(g);
    }
  }
  return fresh;
}

/** 双重祝福首次触发记录（图鉴页读取；ResultScene 写入） */
export function recordDuos(save: SaveData, duoIds: string[]): void {
  for (const id of duoIds) {
    const key = `duo_${id}`;
    if (!save.gallery.includes(key)) save.gallery.push(key);
  }
}

export function duoSeen(save: SaveData, duoId: string): boolean {
  return save.gallery.includes(`duo_${duoId}`);
}
