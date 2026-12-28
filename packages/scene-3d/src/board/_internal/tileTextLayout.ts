const TILE_FONT_FAMILY =
  "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif";

interface FittedTextOptions {
  maxWidth: number;
  maxHeight: number;
  maxFontSize: number;
  minFontSize: number;
  maxLines: number;
  lineHeightRatio?: number;
  fontWeight?: number;
  fillStyle?: string;
  haloColor?: string;
}

function wrapTextLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = candidate;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function fitsWithinBox(
  ctx: CanvasRenderingContext2D,
  lines: readonly string[],
  fontSize: number,
  opts: FittedTextOptions,
): boolean {
  if (lines.length > opts.maxLines) return false;
  const lineH = fontSize * (opts.lineHeightRatio ?? 1.14);
  if (lines.length * lineH > opts.maxHeight) return false;
  for (const line of lines) {
    if (ctx.measureText(line).width > opts.maxWidth) return false;
  }
  return true;
}

export function drawFittedTextBox(
  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
  boxTop: number,
  opts: FittedTextOptions,
): void {
  const weight = opts.fontWeight ?? 800;
  const ratio = opts.lineHeightRatio ?? 1.14;
  let chosenSize = opts.minFontSize;
  let chosenLines: string[] = [text];

  for (let size = opts.maxFontSize; size >= opts.minFontSize; size -= 2) {
    ctx.font = `${weight} ${size}px ${TILE_FONT_FAMILY}`;
    const lines = wrapTextLines(ctx, text, opts.maxWidth);
    chosenSize = size;
    chosenLines = lines;
    if (fitsWithinBox(ctx, lines, size, opts)) break;
  }

  ctx.font = `${weight} ${chosenSize}px ${TILE_FONT_FAMILY}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const lineH = chosenSize * ratio;
  const totalH = chosenLines.length * lineH;
  const startY = boxTop + (opts.maxHeight - totalH) / 2 + lineH / 2;

  ctx.strokeStyle = opts.haloColor ?? 'rgba(255, 252, 244, 0.9)';
  ctx.lineWidth = Math.max(3, Math.round(chosenSize * 0.1));
  ctx.lineJoin = 'round';
  ctx.fillStyle = opts.fillStyle ?? '#090d16';

  for (let i = 0; i < chosenLines.length; i++) {
    const y = startY + i * lineH;
    const line = chosenLines[i]!;
    ctx.strokeText(line, cx, y, opts.maxWidth);
    ctx.fillText(line, cx, y, opts.maxWidth);
  }
}

export function drawPriceLabel(
  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
  y: number,
  color: string,
): void {
  ctx.font = `800 36px ${TILE_FONT_FAMILY}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.strokeStyle = 'rgba(255, 252, 244, 0.92)';
  ctx.lineWidth = 4;
  ctx.lineJoin = 'round';
  ctx.fillStyle = color;
  ctx.strokeText(text, cx, y, 224);
  ctx.fillText(text, cx, y, 224);
}
