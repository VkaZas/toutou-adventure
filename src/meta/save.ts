// 存档 v2（spec §8/§10）：localStorage 优先，异常降级内存模式
const KEY = 'toutou_save';

export interface SaveData {
  version: number;
  gold: number;
  /** 网购（属性商店）等级 */
  shopLevels: Record<string, number>;
  /** 已购家具 id */
  furniture: string[];
  /** StatTracker 统计键（解锁矩阵地基） */
  unlockStats: Record<string, number>;
  /** 已达成解锁 id（避免重复触发通知） */
  unlocked: string[];
  /** 羁绊点数 per 轨 */
  bonds: Record<string, number>;
  charms: { equipped: string | null; owned: string[] };
  letters: { found: string[] };
  /** 已解锁胜利插画 id */
  gallery: string[];
  /** 已收集猪玩具 id */
  pigs: string[];
  streak: { losses: number; pigDrought: number };
  /** date：最近一次结算的日期（早安头头首局判定）；best/bestDate：每日挑战当日最佳（跨天作废） */
  daily: { date: string; best: number; bestDate: string };
  stats: { kills: number; bestTime: number; runs: number; wins: number; nibenTotal: number; nibenCounter: number };
  settings: { volume: number; shake: boolean; lowFx: boolean; firstBootDone: boolean; weatherUnlocked: boolean };
}

export function defaultSave(): SaveData {
  return {
    version: 2,
    gold: 0,
    shopLevels: {},
    furniture: [],
    unlockStats: {},
    unlocked: [],
    bonds: {},
    charms: { equipped: null, owned: [] },
    letters: { found: [] },
    gallery: [],
    pigs: [],
    streak: { losses: 0, pigDrought: 0 },
    daily: { date: '', best: 0, bestDate: '' },
    stats: { kills: 0, bestTime: 0, runs: 0, wins: 0, nibenTotal: 0, nibenCounter: 0 },
    settings: { volume: 0.7, shake: true, lowFx: false, firstBootDone: false, weatherUnlocked: false },
  };
}

export function migrate(raw: unknown): SaveData {
  const d = defaultSave();
  if (typeof raw !== 'object' || raw === null) return d;
  const r = raw as Record<string, unknown>;
  if (typeof r.gold === 'number') d.gold = r.gold;
  if (r.shopLevels && typeof r.shopLevels === 'object') d.shopLevels = { ...(r.shopLevels as Record<string, number>) };
  for (const key of ['furniture', 'unlocked', 'gallery', 'pigs'] as const) {
    if (Array.isArray(r[key])) d[key] = [...(r[key] as string[])];
  }
  for (const key of ['unlockStats', 'bonds'] as const) {
    if (r[key] && typeof r[key] === 'object') d[key] = { ...(r[key] as Record<string, number>) };
  }
  if (r.charms && typeof r.charms === 'object') d.charms = { ...d.charms, ...(r.charms as SaveData['charms']) };
  if (r.letters && typeof r.letters === 'object') d.letters = { ...d.letters, ...(r.letters as SaveData['letters']) };
  if (r.streak && typeof r.streak === 'object') d.streak = { ...d.streak, ...(r.streak as SaveData['streak']) };
  if (r.daily && typeof r.daily === 'object') d.daily = { ...d.daily, ...(r.daily as SaveData['daily']) };
  if (r.stats && typeof r.stats === 'object') d.stats = { ...d.stats, ...(r.stats as SaveData['stats']) };
  if (r.settings && typeof r.settings === 'object') d.settings = { ...d.settings, ...(r.settings as SaveData['settings']) };
  return d;
}

export class SaveStore {
  degraded = false;
  private memory: SaveData | null = null;

  constructor(private storage: Storage | null = defaultStorage()) {}

  load(): SaveData {
    if (this.memory) return this.memory;
    if (!this.storage) {
      this.degraded = true;
      this.memory = defaultSave();
      return this.memory;
    }
    try {
      const raw = this.storage.getItem(KEY);
      this.memory = raw ? migrate(JSON.parse(raw)) : defaultSave();
    } catch {
      this.degraded = true;
      this.memory = defaultSave();
    }
    return this.memory;
  }

  persist(s: SaveData): void {
    this.memory = s;
    if (!this.storage || this.degraded) return;
    try {
      this.storage.setItem(KEY, JSON.stringify(s));
    } catch {
      this.degraded = true;
    }
  }
}

function defaultStorage(): Storage | null {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.getItem('__probe__');
      return localStorage;
    }
  } catch {
    // 隐身模式/禁用
  }
  return null;
}

export const saveStore = new SaveStore();
