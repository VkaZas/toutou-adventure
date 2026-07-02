import { describe, it, expect } from 'vitest';
import { defaultSave } from '../src/meta/save';
import { GALLERY, syncGallery, recordDuos, duoSeen } from '../src/scenes/ui/gallery';
import { forecastWeather, dailySeed } from '../src/scenes/ui/forecast';
import { WEATHERS } from '../src/data/weather';

// Task 15/16 UI 层纯逻辑：胜利插画解锁 / 双重祝福图鉴记录 / 天气预报 / 每日种子

describe('gallery（胜利插画图鉴）', () => {
  it('四张插画定义齐全且 id 唯一', () => {
    expect(GALLERY.length).toBe(4);
    expect(new Set(GALLERY.map((g) => g.id)).size).toBe(4);
  });

  it('条件未达成时不解锁', () => {
    const save = defaultSave();
    expect(syncGallery(save)).toEqual([]);
    expect(save.gallery).toEqual([]);
  });

  it('首通解锁 end_family，且只触发一次', () => {
    const save = defaultSave();
    save.unlockStats.wins = 1;
    const fresh = syncGallery(save);
    expect(fresh.map((g) => g.id)).toEqual(['end_family']);
    expect(save.gallery).toContain('end_family');
    expect(syncGallery(save)).toEqual([]); // 二次扫描不重复
  });

  it('低门槛条件各自独立解锁', () => {
    const save = defaultSave();
    save.unlockStats.tea_cups = 10;
    save.unlockStats.swan_rides = 2;
    save.unlockStats.kills_total = 500;
    const ids = syncGallery(save).map((g) => g.id);
    expect(ids).toContain('end_teashop');
    expect(ids).toContain('end_swanboat');
    expect(ids).toContain('end_turkeys');
    expect(ids).not.toContain('end_family');
  });

  it('双重祝福首次触发记录（duo_ 前缀入 gallery，去重）', () => {
    const save = defaultSave();
    recordDuos(save, ['icedBoba', 'poolParty']);
    recordDuos(save, ['icedBoba']);
    expect(duoSeen(save, 'icedBoba')).toBe(true);
    expect(duoSeen(save, 'catQuake')).toBe(false);
    expect(save.gallery.filter((g) => g === 'duo_icedBoba').length).toBe(1);
  });
});

describe('forecast（出门天气预报）', () => {
  it('未解锁天气时固定阴天（首局信息降载 §3.5）', () => {
    expect(forecastWeather('anyseed', false).id).toBe('overcast');
  });

  it('同种子预报确定（seeded）', () => {
    const a = forecastWeather('toutou42', true);
    const b = forecastWeather('toutou42', true);
    expect(a.id).toBe(b.id);
    expect(WEATHERS.some((w) => w.id === a.id)).toBe(true);
  });

  it('不同种子能掷出不同天气（100 个种子覆盖 ≥3 种）', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 100; i++) seen.add(forecastWeather(`seed-${i}`, true).id);
    expect(seen.size).toBeGreaterThanOrEqual(3);
  });

  it('每日挑战种子按日期生成', () => {
    expect(dailySeed(new Date('2026-07-02T12:00:00Z'))).toBe('daily-2026-07-02');
  });
});
