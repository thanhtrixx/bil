import * as THREE from 'three';
import { makeCanvas } from '../../board/proceduralTextureFactory';
import { createDiceAtlasMaterialFromDrawer, type DiceMaterialBundle } from '../diceTextures';
import { drawBauCuaMascotMedallion } from './bauCuaMascotDrawers';
import { BAU_CUA_MASCOT_ORDER, type BauCuaMascotKey } from './bauCuaMotion';

/** Owned GPU bundle for a single CanvasTexture with explicit disposal. */
export interface OwnedTextureBundle {
  texture: THREE.CanvasTexture;
  dispose: () => void;
}

const DEFAULT_MASCOT_LABELS: Record<BauCuaMascotKey, string> = {
  bau: 'BẦU',
  cua: 'CUA',
  tom: 'TÔM',
  ca: 'CÁ',
  ga: 'GÀ',
  nai: 'NAI',
};

/** Creates the 3x2 ivory folk-art mascot dice atlas material owned by BauCuaStage3D. */
export function createBauCuaDiceAtlasMaterial(): DiceMaterialBundle {
  return createDiceAtlasMaterialFromDrawer(
    (aCtx, bCtx, value, cell) => {
      const mascot = BAU_CUA_MASCOT_ORDER[value - 1] ?? 'bau';
      const bg = aCtx.createRadialGradient(
        cell * 0.45,
        cell * 0.4,
        16,
        cell * 0.5,
        cell * 0.5,
        cell * 0.72,
      );
      bg.addColorStop(0, '#fffdf6');
      bg.addColorStop(0.75, '#f9f0da');
      bg.addColorStop(1, '#e7d8b5');
      aCtx.fillStyle = bg;
      aCtx.fillRect(0, 0, cell, cell);

      aCtx.strokeStyle = 'rgba(180, 128, 32, 0.35)';
      aCtx.lineWidth = 6;
      aCtx.strokeRect(10, 10, cell - 20, cell - 20);

      drawBauCuaMascotMedallion(aCtx, mascot, cell / 2, cell / 2, cell * 0.78);

      bCtx.fillStyle = '#707070';
      bCtx.fillRect(0, 0, cell, cell);
      bCtx.fillStyle = '#a8a8a8';
      bCtx.beginPath();
      bCtx.arc(cell / 2, cell / 2, cell * 0.34, 0, Math.PI * 2);
      bCtx.fill();
      bCtx.strokeStyle = '#d4d4d4';
      bCtx.lineWidth = 10;
      bCtx.stroke();
    },
    { cellSize: 256, bumpScale: 0.014, roughness: 0.22, metalness: 0.05 },
  );
}

/** Creates the cobalt-blue lotus porcelain plate texture owned by BauCuaStage3D. */
export function createBauCuaPlateTexture(): OwnedTextureBundle {
  const size = 512;
  const [canvas, ctx] = makeCanvas(size);
  const cx = size / 2;
  const grad = ctx.createRadialGradient(cx, cx, 30, cx, cx, cx);
  grad.addColorStop(0, '#fffdf8');
  grad.addColorStop(0.7, '#f8f4ea');
  grad.addColorStop(1, '#e2e8f0');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = '#1d4ed8';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(cx, cx, 214, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = '#60a5fa';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(cx, cx, 198, 0, Math.PI * 2);
  ctx.stroke();

  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    ctx.save();
    ctx.translate(cx + Math.cos(a) * 232, cx + Math.sin(a) * 232);
    ctx.rotate(a + Math.PI / 2);
    ctx.fillStyle = i % 2 === 0 ? '#1e40af' : '#3b82f6';
    ctx.beginPath();
    ctx.ellipse(0, 0, 10, 18, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return { texture, dispose: () => texture.dispose() };
}

/** Creates the glossy lacquered vermilion & gold rim texture for the Bầu Cua shaker bowl. */
export function createBauCuaBowlTexture(): OwnedTextureBundle {
  const [canvas, ctx] = makeCanvas(512, 256);
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#7f1d1d');
  grad.addColorStop(0.32, '#b91c1c');
  grad.addColorStop(0.68, '#991b1b');
  grad.addColorStop(1, '#450a0a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(0, 28, 512, 10);
  ctx.fillRect(0, 212, 512, 14);
  ctx.fillStyle = '#fde68a';
  ctx.fillRect(0, 229, 512, 4);

  ctx.strokeStyle = '#fcd34d';
  ctx.lineWidth = 3;
  for (let x = 16; x < 512; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 128);
    ctx.lineTo(x + 12, 114);
    ctx.lineTo(x + 24, 128);
    ctx.lineTo(x + 12, 142);
    ctx.closePath();
    ctx.stroke();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return { texture, dispose: () => texture.dispose() };
}

/** Creates a festive parchment-and-gold betting mat zone texture displaying mascot emblem and label. */
export function createBauCuaZoneTexture(
  mascot: BauCuaMascotKey,
  labelOverride?: string,
): OwnedTextureBundle {
  const [canvas, ctx] = makeCanvas(512, 384);
  const bg = ctx.createLinearGradient(0, 0, 0, 384);
  bg.addColorStop(0, '#fffaf0');
  bg.addColorStop(1, '#f3e5c3');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 384);

  ctx.strokeStyle = '#b45309';
  ctx.lineWidth = 10;
  ctx.strokeRect(14, 14, 484, 356);
  ctx.strokeStyle = '#d97706';
  ctx.lineWidth = 3;
  ctx.strokeRect(28, 28, 456, 328);

  drawBauCuaMascotMedallion(ctx, mascot, 256, 158, 224);

  ctx.fillStyle = '#7f1d1d';
  ctx.font = '800 54px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText((labelOverride ?? DEFAULT_MASCOT_LABELS[mascot]).toUpperCase(), 256, 318);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return { texture, dispose: () => texture.dispose() };
}
