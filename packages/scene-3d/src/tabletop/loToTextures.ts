import * as THREE from 'three';
import { makeCanvas } from '../board/proceduralTextureFactory';
import { getLoToBallPalette } from './loToMotion';

/** Owned CanvasTexture bundle for a glossy numbered Lô Tô sphere. */
export interface LoToBallTextureBundle {
  readonly texture: THREE.CanvasTexture;
  readonly dispose: () => void;
}

function drawBallNumberMedallion(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  ballNumber: number,
  textHex: string,
): void {
  ctx.fillStyle = '#fffdf7';
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(251, 191, 36, 0.85)';
  ctx.lineWidth = Math.max(2, radius * 0.09);
  ctx.beginPath();
  ctx.arc(cx, cy, radius * 0.86, 0, Math.PI * 2);
  ctx.stroke();

  const label = String(ballNumber);
  const fontSize = label.length >= 2 ? radius * 1.05 : radius * 1.25;
  ctx.fillStyle = textHex;
  ctx.font = `900 ${Math.round(fontSize)}px "Be Vietnam Pro", system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, cx, cy + radius * 0.06);
}

/** Generate an equirectangular glossy numbered Lô Tô ball texture readable on both sides. */
export function createLoToBallTexture(
  ballNumber: number,
  width = 512,
  height = 256,
): LoToBallTextureBundle {
  const palette = getLoToBallPalette(ballNumber);
  const [canvas, ctx] = makeCanvas(width, height);

  const bg = ctx.createLinearGradient(0, 0, 0, height);
  bg.addColorStop(0, palette.baseHex);
  bg.addColorStop(0.55, palette.baseHex);
  bg.addColorStop(1, palette.darkHex);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Subtle decorative cream equator stripe framing both medallions.
  ctx.fillStyle = 'rgba(254, 243, 199, 0.28)';
  ctx.fillRect(0, height * 0.44, width, height * 0.12);

  // Repeat crisp number medallion on opposite hemispheres (+Z and -Z under SphereGeometry UVs).
  const medR = height * 0.29;
  drawBallNumberMedallion(ctx, width * 0.25, height * 0.5, medR, ballNumber, palette.textHex);
  drawBallNumberMedallion(ctx, width * 0.75, height * 0.5, medR, ballNumber, palette.textHex);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;

  return {
    texture,
    dispose: () => texture.dispose(),
  };
}
