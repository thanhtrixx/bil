import {
  COLOR_GROUP_HEX,
  getBoardConfig,
  type Language,
  type MapId,
  type TileConfig,
} from '@bil/engine';
import * as THREE from 'three';

const ATLAS_SIZE = 2048;
const ATLAS_COLS = 8;
const ATLAS_ROWS = 5;
const CELL_W = 256;
const CELL_H = 409;

const atlasCache = new Map<string, THREE.CanvasTexture>();

function drawWrappedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
): number {
  const words = text.split(' ');
  let line = '';
  let curY = y;

  for (let i = 0; i < words.length; i++) {
    const test = line ? `${line} ${words[i]}` : words[i]!;
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, curY);
      line = words[i]!;
      curY += lineHeight;
    } else {
      line = test;
    }
  }
  if (line) {
    ctx.fillText(line, x, curY);
  }
  return curY;
}

function traceDiamondOutline(ctx: CanvasRenderingContext2D): void {
  ctx.beginPath();
  ctx.moveTo(0, 34);
  ctx.lineTo(-34, -4);
  ctx.lineTo(-20, -26);
  ctx.lineTo(20, -26);
  ctx.lineTo(34, -4);
  ctx.closePath();
}

function drawDiamondIcon(ctx: CanvasRenderingContext2D): void {
  traceDiamondOutline(ctx);
  ctx.fillStyle = '#38bdf8';
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(-20, -26);
  ctx.lineTo(20, -26);
  ctx.lineTo(12, -4);
  ctx.lineTo(-12, -4);
  ctx.closePath();
  ctx.fillStyle = '#bae6fd';
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(-12, -4);
  ctx.lineTo(12, -4);
  ctx.lineTo(0, 34);
  ctx.closePath();
  ctx.fillStyle = '#0284c7';
  ctx.fill();

  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 3;
  traceDiamondOutline(ctx);
  ctx.moveTo(-34, -4);
  ctx.lineTo(34, -4);
  ctx.stroke();
}

function drawCardstockBase(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  tileIndex: number,
): void {
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#fbf8ef');
  grad.addColorStop(1, '#f0e9d7');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Fine deterministic linen paper micro-grain
  let s = (tileIndex * 2654435761 + 1013904223) >>> 0;
  for (let i = 0; i < 160; i++) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    const px = (s % (w - 16)) + 8;
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    const py = (s % (h - 16)) + 8;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(140, 122, 92, 0.08)' : 'rgba(255, 255, 255, 0.22)';
    ctx.fillRect(px, py, 3, 1.5);
  }

  // Outer crisp slate frame + inner warm gilt hairline
  ctx.strokeStyle = '#293548';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, w - 8, h - 8);

  ctx.strokeStyle = 'rgba(180, 152, 102, 0.55)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(10, 10, w - 20, h - 20);
}

function drawStreetBanner(ctx: CanvasRenderingContext2D, w: number, groupHex: string): void {
  const bannerH = 82;
  ctx.fillStyle = groupHex;
  ctx.fillRect(6, 6, w - 12, bannerH);

  const sheen = ctx.createLinearGradient(0, 6, 0, 6 + bannerH);
  sheen.addColorStop(0, 'rgba(255, 255, 255, 0.28)');
  sheen.addColorStop(0.45, 'rgba(255, 255, 255, 0.04)');
  sheen.addColorStop(1, 'rgba(0, 0, 0, 0.16)');
  ctx.fillStyle = sheen;
  ctx.fillRect(6, 6, w - 12, bannerH);

  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(6, 6 + bannerH);
  ctx.lineTo(w - 6, 6 + bannerH);
  ctx.stroke();
}

function drawTileIcon(
  ctx: CanvasRenderingContext2D,
  tile: TileConfig,
  cx: number,
  cy: number,
  lang: Language,
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  switch (tile.kind) {
    case 'go':
      ctx.fillStyle = '#dc2626';
      ctx.font = 'bold 54px sans-serif';
      ctx.fillText(lang === 'vi' ? 'GO' : 'GO', 0, -16);
      ctx.fillStyle = '#15803d';
      ctx.font = 'bold 26px sans-serif';
      ctx.fillText('+$200', 0, 32);
      break;
    case 'jail':
      ctx.fillStyle = '#f97316';
      ctx.fillRect(-36, -38, 72, 72);
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 5;
      ctx.strokeRect(-36, -38, 72, 72);
      for (let i = -20; i <= 20; i += 20) {
        ctx.beginPath();
        ctx.moveTo(i, -38);
        ctx.lineTo(i, 34);
        ctx.stroke();
      }
      break;
    case 'freeParking':
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.arc(0, 0, 40, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 44px sans-serif';
      ctx.fillText('P', 0, 3);
      break;
    case 'goToJail':
      ctx.fillStyle = '#1d4ed8';
      ctx.beginPath();
      ctx.arc(0, 0, 40, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 36px sans-serif';
      ctx.fillText('!', 0, 2);
      break;
    case 'chance':
      ctx.fillStyle = '#ea580c';
      ctx.font = 'bold 84px Georgia, serif';
      ctx.fillText('?', 0, 6);
      break;
    case 'chest':
      ctx.fillStyle = '#0284c7';
      ctx.fillRect(-34, -26, 68, 50);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(-34, -8, 68, 10);
      ctx.fillRect(-6, -12, 12, 20);
      break;
    case 'station':
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(-28, -26, 56, 42);
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(-18, -16, 36, 16);
      ctx.fillStyle = '#334155';
      ctx.beginPath();
      ctx.arc(-14, 24, 7, 0, Math.PI * 2);
      ctx.arc(14, 24, 7, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'utility':
      ctx.fillStyle = '#eab308';
      ctx.beginPath();
      ctx.arc(0, -6, 28, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#475569';
      ctx.fillRect(-10, 20, 20, 12);
      break;
    case 'tax':
      drawDiamondIcon(ctx);
      break;
    default:
      break;
  }

  ctx.restore();
}

function drawTileCell(
  ctx: CanvasRenderingContext2D,
  tile: TileConfig,
  lang: Language,
  ox: number,
  oy: number,
  w: number,
  h: number,
): void {
  ctx.save();
  ctx.translate(ox, oy);
  ctx.beginPath();
  ctx.rect(0, 0, w, h);
  ctx.clip();

  const isCorner = tile.index % 10 === 0;
  drawCardstockBase(ctx, w, h, tile.index);

  if (tile.kind === 'street') {
    drawStreetBanner(ctx, w, COLOR_GROUP_HEX[tile.group]);

    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 28px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    drawWrappedText(ctx, tile.name[lang], w / 2, 112, w - 28, 34);

    ctx.fillStyle = '#334155';
    ctx.font = 'bold 28px system-ui, -apple-system, sans-serif';
    ctx.textBaseline = 'bottom';
    ctx.fillText(`$${tile.price}`, w / 2, h - 22);
  } else if (isCorner) {
    drawTileIcon(ctx, tile, w / 2, h / 2 - 28, lang);
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 28px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    drawWrappedText(ctx, tile.name[lang], w / 2, h - 54, w - 32, 32);
  } else {
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 25px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    drawWrappedText(ctx, tile.name[lang], w / 2, 28, w - 26, 30);

    drawTileIcon(ctx, tile, w / 2, h / 2 + 16, lang);

    if (tile.kind === 'station' || tile.kind === 'utility') {
      ctx.fillStyle = '#334155';
      ctx.font = 'bold 26px system-ui, -apple-system, sans-serif';
      ctx.textBaseline = 'bottom';
      ctx.fillText(`$${tile.price}`, w / 2, h - 20);
    } else if (tile.kind === 'tax') {
      ctx.fillStyle = '#b91c1c';
      ctx.font = 'bold 26px system-ui, -apple-system, sans-serif';
      ctx.textBaseline = 'bottom';
      ctx.fillText(`-$${tile.amount}`, w / 2, h - 20);
    }
  }

  ctx.restore();
}

/** Computes normalized UV coordinates for a single tile cell in the 40-tile atlas. */
export function getTileAtlasUV(tileIndex: number): {
  u0: number;
  v0: number;
  u1: number;
  v1: number;
} {
  const idx = ((tileIndex % 40) + 40) % 40;
  const col = idx % ATLAS_COLS;
  const row = Math.floor(idx / ATLAS_COLS);
  const pad = 1.5;

  const u0 = (col * CELL_W + pad) / ATLAS_SIZE;
  const u1 = ((col + 1) * CELL_W - pad) / ATLAS_SIZE;
  const v1 = 1 - (row * CELL_H + pad) / ATLAS_SIZE;
  const v0 = 1 - ((row + 1) * CELL_H - pad) / ATLAS_SIZE;

  return { u0, v0, u1, v1 };
}

/** Generates and caches the 2048x2048 40-tile cardstock texture atlas for the active map and language. */
export function getTileAtlasTexture(mapId: MapId, lang: Language): THREE.CanvasTexture {
  const key = `${mapId}:${lang}`;
  const existing = atlasCache.get(key);
  if (existing) return existing;

  disposeUnusedTileTextures(key);

  const canvas = document.createElement('canvas');
  canvas.width = ATLAS_SIZE;
  canvas.height = ATLAS_SIZE;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#f7f3e8';
  ctx.fillRect(0, 0, ATLAS_SIZE, ATLAS_SIZE);

  const board = getBoardConfig(mapId);
  for (let i = 0; i < board.tiles.length && i < ATLAS_COLS * ATLAS_ROWS; i++) {
    const col = i % ATLAS_COLS;
    const row = Math.floor(i / ATLAS_COLS);
    drawTileCell(ctx, board.tiles[i]!, lang, col * CELL_W, row * CELL_H, CELL_W, CELL_H);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  atlasCache.set(key, texture);
  return texture;
}

/** Disposes cached tile atlas textures except an optional active cache key. */
export function disposeUnusedTileTextures(keepKey?: string): void {
  for (const [key, tex] of atlasCache.entries()) {
    if (key === keepKey) continue;
    tex.dispose();
    atlasCache.delete(key);
  }
}
