import type { Chip, ScoreModel } from '@/design/scoreModel';
import { readableOn } from '@/design/themes';

/**
 * Draws the scoreboard into the video itself, so YouTube and Facebook viewers see exactly what
 * the app shows. Coordinates are for a 1280×720 frame; everything scales from there.
 */
export const FRAME = { w: 1280, h: 720 };

function pill(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const radius = Math.min(r, h / 2, w / 2);
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
}

function fitText(ctx: CanvasRenderingContext2D, text: string, max: number): string {
  if (ctx.measureText(text).width <= max) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(`${t}…`).width > max) t = t.slice(0, -1);
  return `${t}…`;
}

function chip(ctx: CanvasRenderingContext2D, c: Chip, x: number, y: number, size: number): number {
  ctx.font = `800 ${String(Math.round(size * 0.48))}px system-ui, sans-serif`;
  const w = Math.max(size, ctx.measureText(c.label).width + size * 0.5);
  pill(ctx, x, y, w, size, size / 2);
  if (c.bg !== 'transparent') {
    ctx.fillStyle = c.bg;
    ctx.fill();
  }
  if (c.border) {
    ctx.lineWidth = 2;
    ctx.strokeStyle = c.border;
    ctx.stroke();
  }
  ctx.fillStyle = c.fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(c.label, x + w / 2, y + size / 2 + 1);
  return w;
}

export function drawScore(ctx: CanvasRenderingContext2D, m: ScoreModel): void {
  const p = m.palette;
  const barH = 92;
  const x0 = 40;
  const w = FRAME.w - 80;
  const y0 = FRAME.h - barH - (m.banner ? 64 : 30);
  const r = Math.min(m.corner, 18);

  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.35)';
  ctx.shadowBlur = 18;
  pill(ctx, x0, y0, w, barH, r);
  ctx.fillStyle = p.bg;
  ctx.fill();
  ctx.restore();

  ctx.save();
  pill(ctx, x0, y0, w, barH, r);
  ctx.clip();

  // Team block
  const teamW = 120;
  ctx.fillStyle = m.team.colour;
  ctx.fillRect(x0, y0, teamW, barH);
  ctx.fillStyle = m.team.text;
  ctx.font = '900 34px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(m.team.short, x0 + teamW / 2, y0 + barH / 2);

  // Score
  let x = x0 + teamW + 22;
  ctx.textAlign = 'left';
  ctx.fillStyle = p.text;
  ctx.font = '900 44px system-ui, sans-serif';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(m.score, x, y0 + 52);
  const scoreW = ctx.measureText(m.score).width;
  ctx.fillStyle = p.muted;
  ctx.font = '600 18px system-ui, sans-serif';
  ctx.fillText(`${m.overs} ov`, x, y0 + 78);
  x += Math.max(scoreW, 110) + 24;

  // Batters panel
  const bowlerW = 330;
  const batW = x0 + w - bowlerW - x;
  ctx.fillStyle = p.panel;
  ctx.fillRect(x, y0, batW, barH);
  m.batters.forEach((b, i) => {
    const y = y0 + 34 + i * 32;
    if (b.onStrike) {
      ctx.fillStyle = p.accent;
      ctx.beginPath();
      ctx.arc(x + 18, y - 7, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = p.text;
    ctx.font = `${b.onStrike ? '800' : '500'} 22px system-ui, sans-serif`;
    const fig = `${String(b.runs)} (${String(b.balls)})`;
    ctx.textAlign = 'right';
    ctx.fillText(fig, x + batW - 16, y);
    const figW = ctx.measureText(fig).width;
    ctx.textAlign = 'left';
    ctx.fillText(fitText(ctx, b.name, batW - figW - 60), x + 32, y);
  });

  // Bowler + this over
  const bx = x0 + w - bowlerW + 16;
  ctx.fillStyle = p.text;
  ctx.font = '600 19px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(fitText(ctx, m.bowler ? `${m.bowler.name}  ${m.bowler.figures}` : m.opponent, bowlerW - 32), bx, y0 + 32);
  let cx = bx;
  for (const c of m.chips.slice(-8)) cx += chip(ctx, c, cx, y0 + 48, 30) + 6;
  ctx.restore();

  // Banner under the bar
  if (m.banner) {
    ctx.font = '800 20px system-ui, sans-serif';
    const bw = ctx.measureText(m.banner).width + 32;
    pill(ctx, x0, y0 + barH + 10, bw, 36, Math.min(m.corner, 12));
    ctx.fillStyle = p.accent;
    ctx.fill();
    ctx.fillStyle = readableOn(p.accent);
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillText(m.banner, x0 + 16, y0 + barH + 29);
  }
}

/** Big FOUR / SIX / WICKET banner; t runs 0 → 1 over its life (in, hold, out). */
export function drawCelebration(ctx: CanvasRenderingContext2D, label: string, colour: string, t: number): void {
  const appear = Math.min(1, t / 0.18);
  const leave = t > 0.82 ? (1 - t) / 0.18 : 1;
  const alpha = Math.max(0, Math.min(appear, leave));
  const back = 1.7;
  const k = appear - 1;
  const scale = 0.6 + 0.4 * (1 + (back + 1) * k ** 3 + back * k ** 2);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(FRAME.w / 2, FRAME.h * 0.42);
  ctx.scale(scale, scale);
  ctx.font = '900 96px system-ui, sans-serif';
  const w = ctx.measureText(label).width + 120;
  pill(ctx, -w / 2, -76, w, 152, 76);
  ctx.fillStyle = colour;
  ctx.shadowColor = 'rgba(0,0,0,0.4)';
  ctx.shadowBlur = 30;
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = readableOn(colour);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 0, 6);
  ctx.restore();
}
