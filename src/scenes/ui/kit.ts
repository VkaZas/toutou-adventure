import Phaser from 'phaser';
import type { SourceId } from '../../data/blessingTypes';

// UI 工具箱（Task 15/16 共用）：图标兜底、来源头像映射、面板/按钮工厂、剪影。
// 画面目标对标 Death Must Die 卡面完成度（spec §11）。

/** 来源 → 立绘贴图键（sport/science 用技能卡配图，三守护者用 pro 立绘） */
export const SOURCE_PORTRAIT: Record<SourceId, string> = {
  sport: 'card_sport',
  science: 'card_science',
  vkazas: 'portrait_vkazas',
  danta: 'portrait_danta',
  boar: 'portrait_boarfairy',
};

export const RARITY_LABELS = ['普通', '稀有', '史诗'] as const;
export const RARITY_COLORS = [0xcfd8dc, 0x64b5f6, 0xce93d8] as const;
export const LEGENDARY_COLOR = 0xffb300;
export const GOLD = 0xe8c86a;
export const GOLD_DARK = 0xc9a227;
export const PANEL_BG = 0x1a1622;
export const PANEL_BG_LIGHT = 0x241e30;

/** 缺失图标兜底：一次性生成 '？' 占位贴图（duo/契约 icon 属 Task 17 批次） */
export function iconKey(scene: Phaser.Scene, key: string): string {
  if (scene.textures.exists(key)) return key;
  const fallback = 'ic__missing';
  if (!scene.textures.exists(fallback)) {
    const g = scene.add.graphics();
    g.fillStyle(0x2a2438, 1).fillRoundedRect(0, 0, 96, 96, 14);
    g.lineStyle(3, GOLD_DARK, 0.9).strokeRoundedRect(2, 2, 92, 92, 13);
    g.fillStyle(GOLD, 0.9);
    // 手绘一个 “?”：圆弧 + 点
    g.slice(48, 40, 17, Phaser.Math.DegToRad(-200), Phaser.Math.DegToRad(55), false);
    g.fillPath();
    g.fillStyle(0x2a2438, 1).fillCircle(48, 40, 9);
    g.fillStyle(GOLD, 0.9).fillRect(44, 52, 8, 14).fillCircle(48, 76, 5);
    g.generateTexture(fallback, 96, 96);
    g.destroy();
  }
  return fallback;
}

/** 外带杯位图标：优先专属杯贴图，缺则按饮品类型走通用杯 */
export function cupTexture(scene: Phaser.Scene, itemId: string): string {
  const exact = `cup_${itemId}`;
  if (scene.textures.exists(exact)) return exact;
  const fruity = /fruit|mango|grape|cane|red|storm/.test(itemId);
  return fruity ? 'cup_generic_fruit' : 'cup_generic_milk';
}

export interface PanelOpts {
  fill?: number;
  fillAlpha?: number;
  stroke?: number;
  radius?: number;
  /** 双线描金（Death Must Die 式面板） */
  doubleLine?: boolean;
}

/** 深色描金圆角面板 */
export function drawPanel(
  scene: Phaser.Scene,
  x: number,
  y: number,
  w: number,
  h: number,
  opts: PanelOpts = {},
): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics();
  const r = opts.radius ?? 14;
  g.fillStyle(opts.fill ?? PANEL_BG, opts.fillAlpha ?? 0.97);
  g.fillRoundedRect(x - w / 2, y - h / 2, w, h, r);
  g.lineStyle(2.5, opts.stroke ?? GOLD_DARK, 0.95);
  g.strokeRoundedRect(x - w / 2, y - h / 2, w, h, r);
  if (opts.doubleLine !== false) {
    g.lineStyle(1, opts.stroke ?? GOLD_DARK, 0.45);
    g.strokeRoundedRect(x - w / 2 + 5, y - h / 2 + 5, w - 10, h - 10, Math.max(4, r - 5));
  }
  return g;
}

export interface ButtonOpts {
  width?: number;
  height?: number;
  fontSize?: number;
  color?: string;
  fill?: number;
  disabled?: boolean;
  mono?: boolean;
}

export interface UiButton {
  zone: Phaser.GameObjects.Rectangle;
  label: Phaser.GameObjects.Text;
  setEnabled(on: boolean): void;
  setText(t: string): void;
  destroy(): void;
}

/** 描金按钮（hover 提亮，禁用置灰） */
export function makeButton(
  scene: Phaser.Scene,
  x: number,
  y: number,
  text: string,
  onClick: () => void,
  opts: ButtonOpts = {},
): UiButton {
  const w = opts.width ?? 190;
  const h = opts.height ?? 44;
  let disabled = opts.disabled ?? false;
  const zone = scene.add
    .rectangle(x, y, w, h, opts.fill ?? PANEL_BG_LIGHT, 0.96)
    .setStrokeStyle(2, disabled ? 0x4a4456 : GOLD_DARK, 0.95);
  const label = scene.add
    .text(x, y, text, {
      fontFamily: opts.mono ? 'monospace' : 'serif',
      fontSize: `${opts.fontSize ?? 18}px`,
      color: disabled ? '#6a6474' : (opts.color ?? '#e8d8a8'),
    })
    .setOrigin(0.5);
  zone.setInteractive({ useHandCursor: true });
  zone.on('pointerover', () => {
    if (!disabled) zone.setFillStyle(0x342c44, 1).setStrokeStyle(2, GOLD, 1);
  });
  zone.on('pointerout', () => {
    zone.setFillStyle(opts.fill ?? PANEL_BG_LIGHT, 0.96).setStrokeStyle(2, disabled ? 0x4a4456 : GOLD_DARK, 0.95);
  });
  zone.on('pointerdown', () => {
    if (!disabled) onClick();
  });
  return {
    zone,
    label,
    setEnabled(on: boolean) {
      disabled = !on;
      label.setColor(disabled ? '#6a6474' : (opts.color ?? '#e8d8a8'));
      zone.setStrokeStyle(2, disabled ? 0x4a4456 : GOLD_DARK, 0.95);
    },
    setText(t: string) {
      label.setText(t);
    },
    destroy() {
      zone.destroy();
      label.destroy();
    },
  };
}

/** 未解锁剪影（防剧透 §8.8）：整图压成暗色剪影 */
export function silhouette(img: Phaser.GameObjects.Image): Phaser.GameObjects.Image {
  return img.setTintFill(0x171221).setAlpha(0.92);
}

export function fmtTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}
