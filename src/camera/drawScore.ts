import type { Chip, Moment, ScoreModel } from '@/design/scoreModel';
import { readableOn } from '@/design/themes';

/**
 * Draws the scoreboard into the video itself, so YouTube and Facebook viewers see exactly what
 * the app shows. Coordinates are for a 1280×720 frame. Mirrors the Kotlin ScorePainter: slanted
 * team block, score, batters, bowler + this over, and the information strip underneath.
 */
export const FRAME = { w: 1280, h: 720 };

const FACE = "'Roboto Condensed', 'Arial Narrow', 'Helvetica Neue', Arial, sans-serif";
const font = (weight: number, size: number, italic = false) => `${italic ? 'italic ' : ''}${String(weight)} ${String(size)}px ${FACE}`;
const SLANT = 22;

function rounded(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, Math.min(r, h / 2, w / 2));
}

/** A box whose right edge leans back, like a TV score bug. */
function slanted(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): void {
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + w, y);
  ctx.lineTo(x + w - SLANT, y + h);
  ctx.lineTo(x, y + h);
  ctx.closePath();
}

function fitText(ctx: CanvasRenderingContext2D, text: string, max: number): string {
  if (ctx.measureText(text).width <= max) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(`${t}…`).width > max) t = t.slice(0, -1);
  return `${t}…`;
}

function chip(ctx: CanvasRenderingContext2D, c: Chip, x: number, y: number, size: number): number {
  ctx.font = font(900, Math.round(size * 0.5));
  const w = Math.max(size, ctx.measureText(c.label).width + size * 0.5);
  rounded(ctx, x, y, w, size, size / 2);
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

export function drawScore(ctx: CanvasRenderingContext2D, m: ScoreModel, logo?: CanvasImageSource | null): void {
  // The TV bug has its own construction (round badges, black centre block, orange line).
  if (m.layout === 'tvbug') {
    drawTvBug(ctx, m);
    return;
  }
  const p = m.palette;
  const barH = 84;
  const stripH = m.strip.length ? 30 : 0;
  const x0 = 40;
  const w = FRAME.w - 80;
  const y0 = FRAME.h - 28 - stripH - barH;
  const r = Math.min(m.corner, 8);

  // Bar with a soft shadow and the team colour along its top edge.
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = 22;
  ctx.shadowOffsetY = 4;
  rounded(ctx, x0, y0, w, barH, r);
  ctx.fillStyle = p.bg;
  ctx.fill();
  ctx.restore();

  ctx.save();
  rounded(ctx, x0, y0, w, barH, r);
  ctx.clip();
  const shine = ctx.createLinearGradient(0, y0, 0, y0 + barH);
  shine.addColorStop(0, 'rgba(255,255,255,0.10)');
  shine.addColorStop(0.5, 'rgba(255,255,255,0)');
  shine.addColorStop(1, 'rgba(0,0,0,0.18)');

  // Team block
  const teamW = 132;
  slanted(ctx, x0, y0, teamW, barH);
  ctx.fillStyle = m.team.colour;
  ctx.fill();
  // The batting side's gallery-picked logo, in a white circle; the short name when there is none.
  // `logo` is only ever a local image the app loaded itself (see CameraStudio.web) — a remote
  // logo URL never reaches here, because the score model only carries local logos.
  if (logo) {
    const cx = x0 + (teamW - SLANT) / 2;
    const cy = y0 + barH / 2;
    const r = 26;
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.clip();
    ctx.drawImage(logo, cx - r, cy - r, r * 2, r * 2);
    ctx.restore();
  } else {
    ctx.fillStyle = m.team.text;
    ctx.font = font(900, 36, true);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(m.team.short.toUpperCase(), x0 + (teamW - SLANT) / 2, y0 + barH / 2 + 2);
  }

  // Score and overs
  let x = x0 + teamW + 14;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = p.text;
  ctx.font = font(900, 48);
  ctx.fillText(m.score, x, y0 + 50);
  const scoreW = ctx.measureText(m.score).width;
  ctx.fillStyle = p.muted;
  ctx.font = font(700, 17);
  const overs = `${m.overs} OV · v ${m.opponent.toUpperCase()}`;
  ctx.fillText(overs, x, y0 + 72);
  x += Math.max(scoreW, ctx.measureText(overs).width) + 26;

  // Batters panel
  const bowlerW = 340;
  const batW = x0 + w - bowlerW - x;
  ctx.fillStyle = p.panel;
  ctx.fillRect(x, y0, batW, barH);
  m.batters.forEach((b, i) => {
    const y = y0 + 34 + i * 30;
    if (b.onStrike) {
      ctx.fillStyle = p.accent;
      ctx.fillRect(x + 12, y - 19, 4, 24);
    }
    ctx.fillStyle = p.text;
    ctx.textAlign = 'right';
    ctx.font = font(900, 24);
    const balls = String(b.balls);
    ctx.font = font(600, 18);
    const ballsW = ctx.measureText(balls).width;
    ctx.fillStyle = p.muted;
    ctx.fillText(balls, x + batW - 16, y);
    ctx.font = font(900, 24);
    ctx.fillStyle = p.text;
    const runs = String(b.runs);
    ctx.fillText(runs, x + batW - 22 - ballsW, y);
    const figW = ctx.measureText(runs).width + ballsW + 10;
    ctx.textAlign = 'left';
    ctx.font = font(b.onStrike ? 800 : 500, 22);
    ctx.fillText(fitText(ctx, b.name.toUpperCase(), batW - figW - 50), x + 26, y);
  });

  // Bowler + this over
  const bx = x0 + w - bowlerW + 18;
  ctx.textAlign = 'left';
  ctx.font = font(700, 19);
  const bowlerName = m.bowler ? m.bowler.name.toUpperCase() : m.opponent.toUpperCase();
  const figures = m.bowler ? m.bowler.figures : '';
  ctx.font = font(900, 19);
  const figW = figures ? ctx.measureText(figures).width + 10 : 0;
  ctx.font = font(700, 19);
  const shown = fitText(ctx, bowlerName, bowlerW - 36 - figW);
  ctx.fillStyle = p.text;
  ctx.fillText(shown, bx, y0 + 30);
  if (figures) {
    const nameW = ctx.measureText(shown).width;
    ctx.font = font(900, 19);
    ctx.fillStyle = p.accent;
    ctx.fillText(figures, bx + nameW + 10, y0 + 30);
  }
  let cx = bx;
  const chips = m.chips.slice(-8);
  chips.forEach((c, i) => {
    const size = i === chips.length - 1 ? 32 : 30;
    cx += chip(ctx, c, cx, y0 + 44 - (size - 30) / 2, size) + 6;
  });

  ctx.fillStyle = shine;
  ctx.fillRect(x0, y0, w, barH);

  ctx.fillStyle = shine;
  ctx.fillRect(x0, y0, w, barH);
  ctx.fillStyle = m.team.colour;
  ctx.fillRect(x0, y0, w, 4);
  ctx.restore();

  // Information strip
  if (m.strip.length) {
    let sx = x0;
    const sy = y0 + barH + 6;
    ctx.font = font(800, 17);
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    const widths = m.strip.map((s) => ctx.measureText(s.text).width + 28);
    const total = widths.reduce((a, b) => a + b, 0);
    rounded(ctx, sx, sy, total, stripH - 6, 4);
    ctx.fillStyle = p.bg;
    ctx.fill();
    m.strip.forEach((s, i) => {
      const sw = widths[i] ?? 0;
      if (s.hot) {
        ctx.fillStyle = p.accent;
        ctx.fillRect(sx, sy, sw, stripH - 6);
      } else if (i > 0 && !m.strip[i - 1]?.hot) {
        ctx.fillStyle = p.panel;
        ctx.fillRect(sx, sy + 5, 1.5, stripH - 16);
      }
      ctx.fillStyle = s.hot ? readableOn(p.accent) : p.text;
      ctx.fillText(s.text, sx + 14, sy + (stripH - 6) / 2 + 1);
      sx += sw;
    });
  }
}

const easeOut = (t: number) => 1 - (1 - t) ** 3;
const easeIn = (t: number) => t ** 3;

/**
 * TV score bug, mirroring the Kotlin ScorePainter: white bar, round batting badge left and
 * bowling badge right, batters, a black centre block (team v team, score, overs) with the
 * orange line under it for the chase, the rates, or the result. Coordinates are for a
 * 1280×720 frame, like drawScore.
 */
function drawTvBug(ctx: CanvasRenderingContext2D, m: ScoreModel): void {
  const p = m.palette;
  const barH = 84;
  const stripH = m.bugStrip ? 30 : 0;
  const x0 = 40;
  const w = FRAME.w - 80;
  const y0 = FRAME.h - 28 - stripH - barH;
  const r = Math.min(m.corner, 8);

  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = 22;
  ctx.shadowOffsetY = 4;
  rounded(ctx, x0, y0, w, barH, r);
  ctx.fillStyle = p.bg;
  ctx.fill();
  ctx.restore();

  ctx.save();
  rounded(ctx, x0, y0, w, barH, r);
  ctx.clip();

  const badge = (cx: number, colour: string, short: string, label: string) => {
    ctx.beginPath();
    ctx.arc(cx, y0 + barH / 2, 40, 0, Math.PI * 2);
    ctx.fillStyle = colour;
    ctx.fill();
    const ink = readableOn(colour);
    ctx.fillStyle = ink;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = font(900, 26);
    ctx.fillText(short.toUpperCase(), cx, y0 + barH / 2 - 8);
    ctx.font = font(800, 10);
    ctx.fillText(label, cx, y0 + barH / 2 + 16);
  };
  badge(x0 + 46, m.team.colour, m.team.short, 'BATTING');

  // Batters: striker marked ›, name, runs and balls with no brackets.
  const centreW = 360;
  const centreX = x0 + (w - centreW) / 2;
  const batX = x0 + 96;
  const batW = centreX - batX - 10;
  m.batters.forEach((b, i) => {
    const y = y0 + 34 + i * 30;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    if (b.onStrike) {
      ctx.fillStyle = p.accent;
      ctx.font = font(900, 22);
      ctx.fillText('›', batX, y);
    }
    const runs = String(b.runs);
    const balls = String(b.balls);
    ctx.font = font(900, 24);
    const runsW = ctx.measureText(runs).width;
    ctx.font = font(600, 18);
    const ballsW = ctx.measureText(balls).width;
    ctx.textAlign = 'right';
    ctx.fillStyle = p.muted;
    ctx.fillText(balls, batX + batW - 6, y);
    ctx.font = font(900, 24);
    ctx.fillStyle = p.text;
    ctx.fillText(runs, batX + batW - 12 - ballsW, y);
    const figW = runsW + ballsW + 10;
    ctx.textAlign = 'left';
    ctx.font = font(b.onStrike ? 800 : 500, 22);
    ctx.fillText(fitText(ctx, b.name.toUpperCase(), batW - figW - 36), batX + 22, y);
  });

  // Black centre block: team v team, the big score, the overs (no powerplay marker).
  ctx.fillStyle = '#111318';
  ctx.fillRect(centreX, y0, centreW, barH);
  ctx.fillStyle = '#B9BEC9';
  ctx.font = font(800, 15);
  ctx.textAlign = 'left';
  ctx.fillText(`${m.team.short.toUpperCase()} v ${m.opponent.toUpperCase()}`, centreX + 16, y0 + 24);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = font(900, 46);
  ctx.fillText(m.score, centreX + 16, y0 + 62);
  ctx.font = font(800, 22);
  ctx.textAlign = 'right';
  ctx.fillText(m.overs.split(' / ')[0] ?? m.overs, centreX + centreW - 16, y0 + 62);

  // Bowler + this over, right of the centre block.
  const bx = centreX + centreW + 18;
  const bowlerName = m.bowler ? m.bowler.name.toUpperCase() : m.opponent.toUpperCase();
  const figures = m.bowler ? m.bowler.figures.replace(/[()]/g, '') : '';
  ctx.textAlign = 'left';
  ctx.font = font(900, 19);
  const figW = figures ? ctx.measureText(figures).width + 10 : 0;
  ctx.font = font(700, 19);
  const shown = fitText(ctx, bowlerName, w - (bx - x0) - 110 - figW);
  ctx.fillStyle = p.text;
  ctx.fillText(shown, bx, y0 + 30);
  if (figures) {
    const nameW = ctx.measureText(shown).width;
    ctx.font = font(900, 19);
    ctx.fillStyle = p.accent;
    ctx.fillText(figures, bx + nameW + 10, y0 + 30);
  }
  let cx = bx;
  const chips = m.chips.slice(-6);
  chips.forEach((c, i) => {
    const size = i === chips.length - 1 ? 32 : 30;
    cx += chip(ctx, c, cx, y0 + 44 - (size - 30) / 2, size) + 6;
  });

  badge(x0 + w - 46, m.opponentColour, m.opponent, 'BOWLING');
  ctx.restore();

  // Orange line under the centre block only, hanging below the bar like the photo.
  if (m.bugStrip) {
    ctx.fillStyle = p.accent;
    ctx.fillRect(centreX, y0 + barH, centreW, stripH);
    ctx.fillStyle = readableOn(p.accent);
    ctx.font = font(800, 16);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(fitText(ctx, m.bugStrip, centreW - 28), centreX + 14, y0 + barH + stripH / 2 + 1);
  }
}

/**
 * Full-width sweep for FOUR / SIX / WICKET / FIFTY / HUNDRED. t runs 0 → 1 over its life: the
 * accent stripe and colour band sweep in from the left, hold with a light glint passing across,
 * and sweep out to the right.
 */
export function drawCelebration(ctx: CanvasRenderingContext2D, mo: Moment, t: number): void {
  const IN = 0.16;
  const OUT = 0.84;
  const W = FRAME.w;
  const offset = t < IN ? -W * (1 - easeOut(t / IN)) : t > OUT ? W * easeIn((t - OUT) / (1 - OUT)) : 0;
  const lag = t < IN ? -W * (1 - easeOut(Math.min(1, t / (IN * 0.8)))) : offset;
  const cy = FRAME.h * 0.4;
  const h = 150;

  ctx.save();
  // Accent stripe, slightly ahead and offset.
  ctx.fillStyle = mo.accent;
  ctx.beginPath();
  ctx.moveTo(lag - 40 + 30, cy - h / 2 - 10);
  ctx.lineTo(lag + W + 30, cy - h / 2 - 10);
  ctx.lineTo(lag + W - 30, cy + h / 2 + 10);
  ctx.lineTo(lag - 40 - 30, cy + h / 2 + 10);
  ctx.closePath();
  ctx.globalAlpha = 0.95;
  ctx.fill();
  ctx.globalAlpha = 1;

  // Colour band
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = 30;
  ctx.fillStyle = mo.colour;
  ctx.beginPath();
  ctx.moveTo(offset - 60 + 40, cy - h / 2);
  ctx.lineTo(offset + W + 60 + 40, cy - h / 2);
  ctx.lineTo(offset + W + 60 - 40, cy + h / 2);
  ctx.lineTo(offset - 60 - 40, cy + h / 2);
  ctx.closePath();
  ctx.fill();
  ctx.shadowBlur = 0;

  // Glint passing across while it holds.
  if (t > IN && t < OUT) {
    const g = (t - IN) / (OUT - IN);
    const gx = offset - 200 + g * (W + 400);
    const glint = ctx.createLinearGradient(gx - 120, 0, gx + 120, 0);
    glint.addColorStop(0, 'rgba(255,255,255,0)');
    glint.addColorStop(0.5, 'rgba(255,255,255,0.22)');
    glint.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = glint;
    ctx.fillRect(offset, cy - h / 2, W, h);
  }

  const ink = readableOn(mo.colour);
  ctx.fillStyle = ink;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = font(900, 104, true);
  ctx.fillText(mo.label, offset + W / 2, cy - (mo.sub ? 14 : 0));
  if (mo.sub) {
    ctx.font = font(800, 26);
    ctx.globalAlpha = 0.92;
    ctx.fillText(mo.sub, offset + W / 2, cy + 50);
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}
