import * as THREE from 'three';
import { makeCanvas } from '../board/proceduralTextureFactory';

type Ctx = CanvasRenderingContext2D;

/** Supported card back artwork themes baked into procedural card atlases. */
export type CardBackTheme = 'bil-classic' | 'tet-crimson' | 'uno-dark';

/** Standard 52-card suit identifiers. */
export type CardSuitKey = 'spades' | 'clubs' | 'diamonds' | 'hearts';

type Digit1to9 = '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9';

/** Standard 52-card rank identifiers. */
export type CardRankKey = 'A' | Exclude<Digit1to9, '1'> | '10' | 'J' | 'Q' | 'K';

/** UNO card color identifiers including wild cards. */
export type UnoColorKey = 'red' | 'yellow' | 'green' | 'blue' | 'wild';

/** UNO card value identifiers matching the shared 2D card display contract. */
export type UnoValueKey = '0' | Digit1to9 | 'skip' | 'reverse' | 'draw2' | 'wild' | 'wild4';

/** Normalized WebGL UV rectangle pointing to one cell in a card atlas texture. */
export interface CardUvRect {
  readonly u0: number;
  readonly v0: number;
  readonly u1: number;
  readonly v1: number;
}

/** Caller-owned procedural card atlas bundle with UV lookup helpers and explicit GPU disposer. */
export interface CardAtlasBundle {
  readonly texture: THREE.CanvasTexture;
  readonly cols: number;
  readonly rows: number;
  readonly getFaceUvRect: (key: string) => CardUvRect;
  readonly getBackUvRect: (theme: CardBackTheme) => CardUvRect;
  readonly edgeUvRect: CardUvRect;
  readonly dispose: () => void;
}

const STANDARD_SUITS: readonly CardSuitKey[] = ['spades', 'clubs', 'diamonds', 'hearts'];
const STANDARD_RANKS = 'A 2 3 4 5 6 7 8 9 10 J Q K'.split(' ') as CardRankKey[];
const UNO_COLORS: readonly Exclude<UnoColorKey, 'wild'>[] = ['red', 'yellow', 'green', 'blue'];
const UNO_VALUES = '0 1 2 3 4 5 6 7 8 9 skip reverse draw2'.split(' ') as Exclude<
  UnoValueKey,
  'wild' | 'wild4'
>[];
const UNO_HEX: Record<UnoColorKey, string> = {
  red: '#dc2626',
  yellow: '#f59e0b',
  green: '#059669',
  blue: '#2563eb',
  wild: '#18181b',
};
const UNO_META: Record<string, [center: string, corner: string, sub?: string]> = {
  skip: ['⊘', '⊘', 'SKIP'],
  reverse: ['⇄', '⇄', 'REV'],
  draw2: ['+2', '+2', 'DRAW'],
  wild: ['W', '★', 'WILD'],
  wild4: ['+4', '+4', 'WILD'],
};

/** Format a canonical face key for a standard 52-card atlas cell. */
export function formatStandardCardFaceKey(suit: CardSuitKey, rank: CardRankKey): string {
  return `${suit}:${rank}`;
}

/** Format a canonical face key for a UNO card atlas cell. */
export function formatUnoCardFaceKey(color: UnoColorKey, value: UnoValueKey): string {
  return `${color}:${value}`;
}

function uvRect(col: number, row: number, cols: number, rows: number): CardUvRect {
  const pad = 0.015;
  return {
    u0: (col + pad) / cols,
    v0: 1 - (row + 1 - pad) / rows,
    u1: (col + 1 - pad) / cols,
    v1: 1 - (row + pad) / rows,
  };
}

function buildAtlas(
  canvas: HTMLCanvasElement,
  cols: number,
  rows: number,
  faces: Map<string, CardUvRect>,
  fallback: CardUvRect,
  backs: Record<CardBackTheme, CardUvRect>,
  edgeUvRect: CardUvRect,
): CardAtlasBundle {
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.needsUpdate = true;
  return {
    texture,
    cols,
    rows,
    getFaceUvRect: (key) => faces.get(key) ?? fallback,
    getBackUvRect: (theme) => backs[theme],
    edgeUvRect,
    dispose: () => texture.dispose(),
  };
}

function fillPoly(ctx: Ctx, ...xy: number[]): void {
  ctx.beginPath();
  ctx.moveTo(xy[0]!, xy[1]!);
  for (let i = 2; i < xy.length; i += 2) ctx.lineTo(xy[i]!, xy[i + 1]!);
  ctx.closePath();
  ctx.fill();
}

function roundBox(ctx: Ctx, r: number[], fill?: string, stroke?: string, lw = 2) {
  ctx.beginPath();
  ctx.roundRect(r[0]!, r[1]!, r[2]!, r[3]!, r[4]!);
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lw;
    ctx.stroke();
  }
}

function drawTxt(
  ctx: Ctx,
  s: string,
  x: number,
  y: number,
  f: string,
  c: string,
  sh?: string,
  d = 2,
) {
  ctx.font = f;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (sh) {
    ctx.fillStyle = sh;
    ctx.fillText(s, x + d, y + d);
  }
  ctx.fillStyle = c;
  ctx.fillText(s, x, y);
}

function fillBg(ctx: Ctx, w: number, h: number, color: string): void {
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, w, h);
}

function inCell(ctx: Ctx, col: number, row: number, cw: number, ch: number, fn: () => void): void {
  ctx.save();
  ctx.translate(col * cw, row * ch);
  fn();
  ctx.restore();
}

function getStandardPips(rank: CardRankKey): number[] {
  const p = (y: number, x = 0.32) => [x, y, 0, 1 - x, y, 0, x, 1 - y, 1, 1 - x, 1 - y, 1];
  const sp = (y: number) => [0.5, y, 0, 0.5, 1 - y, 1];
  const sd = [0.32, 0.5, 0, 0.68, 0.5, 0];
  const map: Partial<Record<CardRankKey, number[]>> = {
    '2': sp(0.25),
    '3': [...sp(0.23), 0.5, 0.5, 0],
    '4': p(0.25),
    '5': [...p(0.25), 0.5, 0.5, 0],
    '6': [...p(0.24), ...sd],
    '7': [...p(0.23), 0.5, 0.36, 0, ...sd],
    '8': [...p(0.23), ...sp(0.36), ...sd],
    '9': [...p(0.22, 0.31), ...p(0.41, 0.31), 0.5, 0.5, 0],
    '10': [...p(0.22, 0.31), ...p(0.41, 0.31), ...sp(0.32)],
  };
  return map[rank] ?? [];
}

function drawSuit(ctx: Ctx, suit: CardSuitKey, cx: number, cy: number, s: number, inv = 0): void {
  ctx.save();
  ctx.translate(cx, cy);
  if (inv) ctx.rotate(Math.PI);
  if (suit === 'diamonds') fillPoly(ctx, 0, -s, s * 0.78, 0, 0, s, -s * 0.78, 0);
  else if (suit === 'hearts') {
    ctx.beginPath();
    ctx.moveTo(0, s * 0.92);
    ctx.bezierCurveTo(-s * 1.15, s * 0.12, -s * 0.95, -s * 0.95, 0, -s * 0.25);
    ctx.bezierCurveTo(s * 0.95, -s * 0.95, s * 1.15, s * 0.12, 0, s * 0.92);
    ctx.fill();
  } else if (suit === 'spades') {
    ctx.beginPath();
    ctx.moveTo(0, -s * 0.96);
    ctx.bezierCurveTo(s * 1.05, -s * 0.12, s * 0.92, s * 0.76, 0, s * 0.34);
    ctx.bezierCurveTo(-s * 0.92, s * 0.76, -s * 1.05, -s * 0.12, 0, -s * 0.96);
    ctx.fill();
    fillPoly(ctx, 0, s * 0.18, s * 0.3, s * 0.92, -s * 0.3, s * 0.92);
  } else {
    ctx.beginPath();
    ctx.arc(0, -s * 0.38, s * 0.38, 0, Math.PI * 2);
    ctx.arc(-s * 0.36, s * 0.1, s * 0.36, 0, Math.PI * 2);
    ctx.arc(s * 0.36, s * 0.1, s * 0.36, 0, Math.PI * 2);
    ctx.fill();
    fillPoly(ctx, 0, s * 0.1, s * 0.28, s * 0.92, -s * 0.28, s * 0.92);
  }
  ctx.restore();
}

function drawStandardFace(ctx: Ctx, suit: CardSuitKey, rank: CardRankKey, w: number, h: number) {
  const ink = suit === 'diamonds' || suit === 'hearts' ? '#dc2626' : '#1c1917';
  const cx = w * 0.5;
  fillBg(ctx, w, h, '#fdf8ee');
  roundBox(ctx, [4, 4, w - 8, h - 8, 9], undefined, '#d6cab0', 2);

  const corner = (x: number, y: number, inv: number) => {
    ctx.save();
    ctx.translate(x, y);
    if (inv) ctx.rotate(Math.PI);
    drawTxt(ctx, rank, 0, 0, `bold ${rank === '10' ? 17 : 20}px Georgia, serif`, ink);
    ctx.fillStyle = ink;
    drawSuit(ctx, suit, 0, 15, 6.2);
    ctx.restore();
  };
  corner(16, 18, 0);
  corner(w - 16, h - 18, 1);

  if (rank === 'A') {
    ctx.strokeStyle = '#c89b3c';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, h * 0.5, 30, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.arc(cx, h * 0.5, 34, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = ink;
    drawSuit(ctx, suit, cx, h * 0.5, 22);
  } else if (rank === 'J' || rank === 'Q' || rank === 'K') {
    roundBox(ctx, [24, 36, w - 48, h - 72, 6], 'rgba(200,155,60,0.14)', '#b7882c', 2);
    roundBox(ctx, [28, 40, w - 56, h - 80, 4], undefined, ink, 1);
    ctx.fillStyle = '#c89b3c';
    const [top, mid, bot] = [h * 0.27, h * 0.33, h * 0.36];
    const cr = [
      cx - 14,
      bot,
      cx - 12,
      h * 0.29,
      cx - 5,
      mid,
      cx,
      top,
      cx + 5,
      mid,
      cx + 12,
      h * 0.29,
      cx + 14,
      bot,
    ];
    fillPoly(ctx, ...cr);
    drawTxt(ctx, rank, cx, h * 0.52, 'bold 42px Georgia, serif', ink);
    ctx.fillStyle = ink;
    drawSuit(ctx, suit, cx, h * 0.7, 9);
  } else {
    ctx.fillStyle = ink;
    const pips = getStandardPips(rank);
    for (let i = 0; i < pips.length; i += 3) {
      drawSuit(ctx, suit, pips[i]! * w, pips[i + 1]! * h, 10.5, pips[i + 2]!);
    }
  }
}

function drawBackPattern(ctx: Ctx, w: number, h: number, colors: readonly string[]) {
  const [outer, inner, accent, line] = colors as [string, string, string, string];
  fillBg(ctx, w, h, '#fdf8ee');
  roundBox(ctx, [7, 7, w - 14, h - 14, 7], outer, accent, 2.5);
  ctx.save();
  roundBox(ctx, [13, 13, w - 26, h - 26, 4], inner);
  ctx.clip();
  ctx.strokeStyle = line;
  ctx.lineWidth = 1.4;
  for (let i = -h; i < w + h; i += 16) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + h, h);
    ctx.moveTo(i, h);
    ctx.lineTo(i + h, 0);
    ctx.stroke();
  }
  ctx.restore();
  ctx.fillStyle = accent;
  fillPoly(
    ctx,
    w * 0.5,
    h * 0.5 - 24,
    w * 0.5 + 18,
    h * 0.5,
    w * 0.5,
    h * 0.5 + 24,
    w * 0.5 - 18,
    h * 0.5,
  );
  ctx.fillStyle = outer;
  ctx.beginPath();
  ctx.arc(w * 0.5, h * 0.5, 7, 0, Math.PI * 2);
  ctx.fill();
}

function drawCardEdge(ctx: Ctx, w: number, h: number, base: string, grain: string): void {
  fillBg(ctx, w, h, base);
  ctx.fillStyle = grain;
  for (let y = 0; y < h; y += 6) ctx.fillRect(0, y, w, 1.5);
}

/** Create a 13×5 procedural standard 52-card atlas texture with classic and Tết backs plus edge swatch. */
export function createStandardCardAtlas(): CardAtlasBundle {
  const [cols, rows, cw, ch] = [13, 5, 128, 180];
  const [canvas, ctx] = makeCanvas(cols * cw, rows * ch);
  const faces = new Map<string, CardUvRect>();
  STANDARD_SUITS.forEach((suit, r) => {
    STANDARD_RANKS.forEach((rank, c) => {
      inCell(ctx, c, r, cw, ch, () => drawStandardFace(ctx, suit, rank, cw, ch));
      faces.set(formatStandardCardFaceKey(suit, rank), uvRect(c, r, cols, rows));
    });
  });
  inCell(ctx, 0, 4, cw, ch, () =>
    drawBackPattern(ctx, cw, ch, ['#3b2314', '#56331c', '#d4a24c', 'rgba(212,162,76,0.38)']),
  );
  inCell(ctx, 1, 4, cw, ch, () =>
    drawBackPattern(ctx, cw, ch, ['#7f1d1d', '#b91c1c', '#f5c542', 'rgba(245,197,66,0.42)']),
  );
  inCell(ctx, 2, 4, cw, ch, () => drawCardEdge(ctx, cw, ch, '#ebe2cf', 'rgba(120,96,62,0.16)'));
  const classic = uvRect(0, 4, cols, rows);
  const backs = {
    'bil-classic': classic,
    'tet-crimson': uvRect(1, 4, cols, rows),
    'uno-dark': classic,
  };
  return buildAtlas(canvas, cols, rows, faces, classic, backs, uvRect(2, 4, cols, rows));
}

function drawUnoOval(ctx: Ctx, w: number, h: number, fill: string, stroke?: string, wild = false) {
  ctx.save();
  ctx.translate(w * 0.5, h * 0.5);
  ctx.rotate(-0.42);
  ctx.beginPath();
  ctx.ellipse(0, 0, w * 0.39, h * 0.25, 0, 0, Math.PI * 2);
  if (wild) {
    ctx.save();
    ctx.clip();
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(-w, -h, w, h);
    ctx.fillStyle = '#2563eb';
    ctx.fillRect(0, -h, w, h);
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(-w, 0, w, h);
    ctx.fillStyle = '#059669';
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  } else {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 4;
    ctx.stroke();
  }
  ctx.restore();
}

function drawUnoFace(ctx: Ctx, color: UnoColorKey, value: UnoValueKey, w: number, h: number) {
  const [center, corner, sub] = UNO_META[value] ?? [value, value];
  const hex = UNO_HEX[color];
  const isWild = color === 'wild';
  fillBg(ctx, w, h, '#ffffff');
  roundBox(ctx, [8, 8, w - 16, h - 16, 14], hex);
  const ovalFill = isWild ? hex : 'rgba(255,255,255,0.94)';
  drawUnoOval(ctx, w, h, ovalFill, isWild ? '#fff' : undefined, isWild);
  const f = `900 ${center.length > 1 ? 56 : 72}px system-ui, sans-serif`;
  drawTxt(ctx, center, w * 0.5, h * 0.49, f, isWild ? '#fff' : hex, 'rgba(15,23,42,0.45)', 3);
  if (sub) drawTxt(ctx, sub, w * 0.5, h * 0.78, '900 13px system-ui, sans-serif', '#fff');
  for (const [x, y, inv] of [
    [26, 28, 0],
    [w - 26, h - 28, 1],
  ] as const) {
    ctx.save();
    ctx.translate(x, y);
    if (inv) ctx.rotate(Math.PI);
    drawTxt(ctx, corner, 0, 0, '900 22px system-ui, sans-serif', '#fff', '#0f172a', 2);
    ctx.restore();
  }
}

function drawUnoBack(ctx: Ctx, w: number, h: number): void {
  fillBg(ctx, w, h, '#18181b');
  roundBox(ctx, [8, 8, w - 16, h - 16, 14], '#111827', '#d4a24c', 3);
  drawUnoOval(ctx, w, h, '#b91c1c', '#f5c542');
  ctx.save();
  ctx.translate(w * 0.5, h * 0.5);
  ctx.rotate(-0.22);
  drawTxt(ctx, 'UNO', 0, 0, '900 40px system-ui, sans-serif', '#facc15', '#111827', 3);
  ctx.restore();
}

/** Create a 10×6 procedural UNO card atlas texture (52 colored, wild, wild4, dark back, edge swatch). */
export function createUnoCardAtlas(): CardAtlasBundle {
  const [cols, rows, cw, ch] = [10, 6, 160, 224];
  const [canvas, ctx] = makeCanvas(cols * cw, rows * ch);
  const faces = new Map<string, CardUvRect>();
  const put = (idx: number, fn: () => void): CardUvRect => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    inCell(ctx, col, row, cw, ch, fn);
    return uvRect(col, row, cols, rows);
  };
  let slot = 0;
  for (const c of UNO_COLORS) {
    for (const v of UNO_VALUES) {
      faces.set(
        formatUnoCardFaceKey(c, v),
        put(slot++, () => drawUnoFace(ctx, c, v, cw, ch)),
      );
    }
  }
  faces.set(
    formatUnoCardFaceKey('wild', 'wild'),
    put(52, () => drawUnoFace(ctx, 'wild', 'wild', cw, ch)),
  );
  faces.set(
    formatUnoCardFaceKey('wild', 'wild4'),
    put(53, () => drawUnoFace(ctx, 'wild', 'wild4', cw, ch)),
  );
  const back = put(54, () => drawUnoBack(ctx, cw, ch));
  const edge = put(55, () => drawCardEdge(ctx, cw, ch, '#272018', 'rgba(212,162,76,0.22)'));
  const backs = { 'bil-classic': back, 'tet-crimson': back, 'uno-dark': back };
  return buildAtlas(canvas, cols, rows, faces, back, backs, edge);
}
