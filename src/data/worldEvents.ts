// 世界事件（spec §3.4）：演出型事件模板。v1 只启用 Storrowed!，
// 马拉松/鸭子铜像巡游等 v1.1 内容往这张表加（enabled: false 占位）。

export interface WorldEventDef {
  id: string;
  nameZh: string;
  desc: string;
  /** 一局最多触发次数 */
  maxPerRun: number;
  /** 最早触发时间（秒） */
  minTime: number;
  /** v1 是否启用 */
  enabled: boolean;
  /** 演出脚本键（WorldEventSystem 按 key 实现） */
  script: string;
  params: Record<string, number>;
}

export const WORLD_EVENTS: WorldEventDef[] = [
  {
    id: 'storrowed', nameZh: 'Storrowed!', enabled: true,
    desc: '警报响起：超高 U-Haul 沿马路冲过碾压敌人，卡在桥下动弹不得，蹦出 3 个搬家箱，车体留 20 秒当掩体',
    maxPerRun: 1, minTime: 120, script: 'storrowed',
    params: { crushDamage: 200, boxCount: 3, coverSec: 20, laneWidth: 140 },
  },
  {
    id: 'marathon', nameZh: '马拉松日', enabled: false, // v1.1
    desc: '一群跑者横穿街区，跟着跑有顺风加速，逆着跑会被人流推开',
    maxPerRun: 1, minTime: 180, script: 'marathon',
    params: { durationSec: 15, speedBoost: 0.3 },
  },
  {
    id: 'duckParade', nameZh: '鸭子铜像巡游', enabled: false, // v1.1
    desc: 'Make Way for Ducklings！铜鸭列队路过，敌人礼貌让路（短暂停火）',
    maxPerRun: 1, minTime: 240, script: 'duck_parade',
    params: { durationSec: 8, duckCount: 9 },
  },
];

export const WORLD_EVENT_BY_ID = new Map(WORLD_EVENTS.map((e) => [e.id, e]));
