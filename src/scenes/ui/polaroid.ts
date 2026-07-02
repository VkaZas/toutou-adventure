import type Phaser from 'phaser';
import { iconKey, fmtTime } from './kit';

// 拍立得成绩卡（spec §8.7）：canvas 合成构筑 icon + 地标足迹 + 你笨统计 + 日期 + 种子，
// 一键下载 PNG——发给 vkazas 比谁先下班。

export interface PolaroidData {
  won: boolean;
  timeSec: number;
  level: number;
  kills: number;
  gold: number;
  landmarksFound: number;
  nibenTotal: number;
  nibenStacks: number;
  seed: string;
  date: string;
  daily?: boolean;
  /** 构筑 icon 贴图键（获得顺序） */
  buildIcons: string[];
  charmIcon?: string;
}

export const POLAROID_W = 460;
export const POLAROID_H = 580;

/** 合成拍立得 canvas（供预览贴图 + 下载共用） */
export function renderPolaroid(scene: Phaser.Scene, data: PolaroidData): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = POLAROID_W;
  canvas.height = POLAROID_H;
  const ctx = canvas.getContext('2d')!;

  // ── 相纸 ──
  ctx.fillStyle = '#f4efe4';
  ctx.fillRect(0, 0, POLAROID_W, POLAROID_H);
  ctx.strokeStyle = 'rgba(120,100,70,0.35)';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, POLAROID_W - 2, POLAROID_H - 2);

  // ── 相片区 ──
  const px = 22, py = 22, pw = POLAROID_W - 44, ph = 424;
  const grad = ctx.createLinearGradient(0, py, 0, py + ph);
  grad.addColorStop(0, data.won ? '#2a2440' : '#221c30');
  grad.addColorStop(1, '#141020');
  ctx.fillStyle = grad;
  ctx.fillRect(px, py, pw, ph);

  // 标题
  ctx.fillStyle = '#e8c86a';
  ctx.font = 'bold 24px serif';
  ctx.textAlign = 'center';
  ctx.fillText(data.won ? '🎉 成功下班证明' : '加班记录（明天再战）', POLAROID_W / 2, py + 40);
  ctx.fillStyle = 'rgba(232,200,106,0.55)';
  ctx.fillRect(px + 40, py + 52, pw - 80, 1);

  // 头头表情芯片（成功=得意 / 失败=蔫）
  drawSheetFrame(scene, ctx, 'toutou_faces', data.won ? 1 : 2, 128, px + 14, py + 62, 96);

  // 统计
  ctx.textAlign = 'left';
  ctx.font = '17px serif';
  ctx.fillStyle = '#e0d8c8';
  const lines = [
    `⏱ 工时 ${fmtTime(data.timeSec)}   Lv.${data.level}`,
    `⚔ 击杀 ${data.kills}   💰 ${data.gold}`,
    `📍 地标足迹 ${data.landmarksFound} 处`,
    `“你笨” ${data.nibenTotal} 次 / counter ${data.nibenStacks} 次`,
  ];
  lines.forEach((l, i) => ctx.fillText(l, px + 124, py + 88 + i * 26));

  // 构筑 icon 网格
  ctx.fillStyle = '#b8a878';
  ctx.font = '13px serif';
  ctx.fillText('—— 本局构筑 ——', px + 16, py + 206);
  const cell = 44;
  const perRow = 8;
  const icons = data.buildIcons.slice(0, 24);
  icons.forEach((key, i) => {
    const ix = px + 16 + (i % perRow) * (cell + 4);
    const iy = py + 216 + Math.floor(i / perRow) * (cell + 4);
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.fillRect(ix, iy, cell, cell);
    drawTexture(scene, ctx, iconKey(scene, key), ix + 2, iy + 2, cell - 4);
    ctx.strokeStyle = 'rgba(201,162,39,0.5)';
    ctx.lineWidth = 1;
    ctx.strokeRect(ix + 0.5, iy + 0.5, cell - 1, cell - 1);
  });
  if (icons.length === 0) {
    ctx.fillStyle = '#8a8292';
    ctx.fillText('（两手空空地上了一天班）', px + 16, py + 236);
  }

  // 佩戴护符
  if (data.charmIcon && scene.textures.exists(data.charmIcon)) {
    drawTexture(scene, ctx, data.charmIcon, px + pw - 62, py + 62, 48);
    ctx.fillStyle = '#b8a878';
    ctx.font = '11px serif';
    ctx.textAlign = 'center';
    ctx.fillText('护符', px + pw - 38, py + 124);
    ctx.textAlign = 'left';
  }

  // ── 白边手写区 ──
  ctx.fillStyle = '#4a3a26';
  ctx.font = 'italic 22px serif';
  ctx.textAlign = 'center';
  ctx.fillText('头头依然很棒', POLAROID_W / 2, POLAROID_H - 72);
  ctx.font = '14px monospace';
  ctx.fillStyle = '#7a6a4e';
  const tag = data.daily ? '·今日下班挑战' : '';
  ctx.fillText(`${data.date}${tag}   seed: ${data.seed}`, POLAROID_W / 2, POLAROID_H - 40);
  return canvas;
}

/** 触发浏览器下载 PNG；返回 dataURL（测试断言用，同时挂到 window.__lastPolaroid） */
export function downloadPolaroid(canvas: HTMLCanvasElement, filename: string): string {
  const url = canvas.toDataURL('image/png');
  (window as unknown as { __lastPolaroid?: string }).__lastPolaroid = url;
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  return url;
}

function drawTexture(scene: Phaser.Scene, ctx: CanvasRenderingContext2D, key: string, x: number, y: number, size: number) {
  if (!scene.textures.exists(key)) return;
  const src = scene.textures.get(key).getSourceImage();
  try {
    ctx.drawImage(src as CanvasImageSource, x, y, size, size);
  } catch {
    /* 贴图源不可绘（极端情况），跳过 */
  }
}

function drawSheetFrame(
  scene: Phaser.Scene,
  ctx: CanvasRenderingContext2D,
  key: string,
  frame: number,
  cellPx: number,
  x: number,
  y: number,
  size: number,
) {
  if (!scene.textures.exists(key)) return;
  const src = scene.textures.get(key).getSourceImage();
  try {
    ctx.drawImage(src as CanvasImageSource, frame * cellPx, 0, cellPx, cellPx, x, y, size, size);
  } catch {
    /* skip */
  }
}
