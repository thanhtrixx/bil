import type { BauCuaMascotKey } from './bauCuaMotion';

function drawMedallionBase(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  bgHex: string,
): void {
  ctx.fillStyle = bgHex;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#fcd34d';
  ctx.lineWidth = r * 0.1;
  ctx.stroke();
}

function drawBauMascot(ctx: CanvasRenderingContext2D): void {
  drawMedallionBase(ctx, 32, 32, 28, '#064e3b');
  ctx.fillStyle = '#a16207';
  ctx.beginPath();
  ctx.ellipse(32, 14, 3, 4.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#34d399';
  ctx.beginPath();
  ctx.ellipse(38, 13, 5.5, 2.5, -0.35, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#22c55e';
  ctx.strokeStyle = '#dcfce7';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(32, 25, 7.5, 0, Math.PI * 2);
  ctx.arc(32, 41, 12.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#86efac';
  ctx.beginPath();
  ctx.ellipse(26.5, 41, 2.8, 5.8, 0.15, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#fde047';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(24.5, 29.5);
  ctx.lineTo(39.5, 29.5);
  ctx.stroke();
  ctx.fillStyle = '#dc2626';
  ctx.beginPath();
  ctx.arc(32, 32.5, 2.4, 0, Math.PI * 2);
  ctx.fill();
}

function drawCuaMascot(ctx: CanvasRenderingContext2D): void {
  drawMedallionBase(ctx, 32, 32, 28, '#7f1d1d');
  ctx.strokeStyle = '#fda4af';
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(32 + s * 14, 35);
    ctx.lineTo(32 + s * 22, 38);
    ctx.lineTo(32 + s * 24, 44);
    ctx.moveTo(32 + s * 14, 41);
    ctx.lineTo(32 + s * 22, 45);
    ctx.lineTo(32 + s * 23, 50);
    ctx.stroke();
  }
  ctx.fillStyle = '#ef4444';
  ctx.strokeStyle = '#fecaca';
  ctx.lineWidth = 1.6;
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(32 + s * 13, 21, 7.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.fillStyle = '#dc2626';
  ctx.strokeStyle = '#fecaca';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(32, 38, 15, 11, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  for (const ex of [26, 38]) {
    ctx.fillStyle = '#fef3c7';
    ctx.beginPath();
    ctx.arc(ex, 28, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1c1917';
    ctx.beginPath();
    ctx.arc(ex, 28, 1.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = '#fef08a';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(27, 40);
  ctx.quadraticCurveTo(32, 44, 37, 40);
  ctx.stroke();
}

function drawTomMascot(ctx: CanvasRenderingContext2D): void {
  drawMedallionBase(ctx, 32, 32, 28, '#7c2d12');
  ctx.strokeStyle = '#fed7aa';
  ctx.lineWidth = 1.9;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(21, 20);
  ctx.quadraticCurveTo(13, 13, 10, 10);
  ctx.moveTo(24, 19);
  ctx.quadraticCurveTo(18, 12, 18, 7);
  ctx.stroke();

  ctx.fillStyle = '#fb923c';
  ctx.strokeStyle = '#ffedd5';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(34, 32, 13, -Math.PI * 0.9, Math.PI * 0.55);
  ctx.quadraticCurveTo(24, 49, 17, 44);
  ctx.quadraticCurveTo(28, 41, 31, 32);
  ctx.quadraticCurveTo(25, 29, 20, 27);
  ctx.quadraticCurveTo(18, 18, 30, 16);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = '#9a3412';
  ctx.lineWidth = 2.1;
  ctx.beginPath();
  ctx.moveTo(35, 21);
  ctx.lineTo(39, 27);
  ctx.moveTo(41, 27);
  ctx.lineTo(40, 35);
  ctx.moveTo(38, 36);
  ctx.lineTo(32, 40);
  ctx.stroke();

  ctx.fillStyle = '#1c1917';
  ctx.beginPath();
  ctx.arc(25, 22, 2.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(25.7, 21.3, 0.85, 0, Math.PI * 2);
  ctx.fill();
}

function drawCaMascot(ctx: CanvasRenderingContext2D): void {
  drawMedallionBase(ctx, 32, 32, 28, '#0c4a6e');
  ctx.fillStyle = '#f97316';
  ctx.strokeStyle = '#fef3c7';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(43, 32);
  ctx.lineTo(55, 22);
  ctx.lineTo(52, 32);
  ctx.lineTo(55, 42);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#fbbf24';
  ctx.beginPath();
  ctx.ellipse(33, 21, 7, 4, -0.15, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#38bdf8';
  ctx.strokeStyle = '#e0f2fe';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(29, 32, 16, 11.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#fde047';
  ctx.beginPath();
  ctx.moveTo(27, 32);
  ctx.lineTo(34, 27);
  ctx.lineTo(33, 37);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(20, 30, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.arc(19.4, 30, 1.5, 0, Math.PI * 2);
  ctx.fill();
}

function drawGaMascot(ctx: CanvasRenderingContext2D): void {
  drawMedallionBase(ctx, 32, 32, 28, '#78350f');
  ctx.fillStyle = '#ea580c';
  ctx.strokeStyle = '#fef08a';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(40, 36);
  ctx.quadraticCurveTo(49, 33, 50, 41);
  ctx.quadraticCurveTo(44, 44, 40, 48);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#dc2626';
  ctx.beginPath();
  ctx.arc(29, 15, 4, 0, Math.PI * 2);
  ctx.arc(34, 14, 4.2, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#f59e0b';
  ctx.strokeStyle = '#fef3c7';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(32, 41, 10.5, 11.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#fef3c7';
  ctx.beginPath();
  ctx.arc(32, 26, 9.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#f97316';
  ctx.beginPath();
  ctx.moveTo(22.5, 25);
  ctx.lineTo(14.5, 27.5);
  ctx.lineTo(22.5, 30.5);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#dc2626';
  ctx.beginPath();
  ctx.ellipse(23, 33.5, 2.2, 3.2, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#1c1917';
  ctx.beginPath();
  ctx.arc(28, 25, 2.1, 0, Math.PI * 2);
  ctx.fill();
}

function drawNaiMascot(ctx: CanvasRenderingContext2D): void {
  drawMedallionBase(ctx, 32, 32, 28, '#451a03');
  ctx.strokeStyle = '#fde68a';
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(32 + s * 7, 22);
    ctx.lineTo(32 + s * 12, 12);
    ctx.lineTo(32 + s * 16, 10);
    ctx.moveTo(32 + s * 12, 12);
    ctx.lineTo(32 + s * 9, 8);
    ctx.stroke();
  }
  ctx.fillStyle = '#d97706';
  ctx.strokeStyle = '#fef3c7';
  ctx.lineWidth = 1.6;
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(32 + s * 12, 27, 5, 3, s * 0.42, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.fillStyle = '#b45309';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(32, 36, 11, 14.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#fef3c7';
  ctx.beginPath();
  ctx.ellipse(32, 43, 6.2, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#7c2d12';
  ctx.beginPath();
  ctx.arc(32, 41.5, 2.7, 0, Math.PI * 2);
  ctx.fill();
  for (const ex of [26.5, 37.5]) {
    ctx.fillStyle = '#1c1917';
    ctx.beginPath();
    ctx.arc(ex, 33, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
}

const MASCOT_DRAWERS: Record<BauCuaMascotKey, (ctx: CanvasRenderingContext2D) => void> = {
  bau: drawBauMascot,
  cua: drawCuaMascot,
  tom: drawTomMascot,
  ca: drawCaMascot,
  ga: drawGaMascot,
  nai: drawNaiMascot,
};

/** Draws a scaled folk-art Bầu Cua mascot medallion centered at `(cx, cy)`. */
export function drawBauCuaMascotMedallion(
  ctx: CanvasRenderingContext2D,
  mascot: BauCuaMascotKey,
  cx: number,
  cy: number,
  size: number,
): void {
  ctx.save();
  ctx.translate(cx - size / 2, cy - size / 2);
  ctx.scale(size / 64, size / 64);
  MASCOT_DRAWERS[mascot](ctx);
  ctx.restore();
}
