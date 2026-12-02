import type { ArcadeThemeId } from "../../../data/games/arcadeCatalog";
import { LOW_DETAIL_PARTICLES, artDetail } from "./detail";
import { createRandom, type Particle } from "./motion";
import { themeOf, type ArcadeTheme } from "./themes";

/**
 * Canvas drawing for the arcade art kit: parallax backdrops, particles and text labels.
 * Coordinates are stage pixels (see `STAGE_WIDTH`/`STAGE_HEIGHT`). Drifting clouds,
 * twinkling and swaying stop when the learner prefers reduced motion.
 */
export interface BackdropOptions {
  readonly width: number;
  readonly height: number;
  /** Where the scenery meets the ground or water line, stage px from the top. */
  readonly horizon: number;
  /** Simulated seconds, for drifting and twinkling. */
  readonly time: number;
  /** Camera x in stage px; layers move at different rates for parallax. */
  readonly scroll?: number;
  readonly reducedMotion: boolean;
  /**
   * Leave out the sun or moon, for a game that draws its own (default: shown). In space it also leaves out the
   * distant ringed planet, so a game about gravity shows only the bodies that pull.
   */
  readonly hideSun?: boolean;
}

const STAR_FIELD = (() => {
  const random = createRandom(7);
  return Array.from({ length: 90 }, () => ({ x: random(), y: random(), size: 0.6 + random() * 1.6, phase: random() * 6.28, depth: random() }));
})();

const BUBBLES = (() => {
  const random = createRandom(11);
  return Array.from({ length: 24 }, () => ({ x: random(), speed: 18 + random() * 30, size: 2 + random() * 5, phase: random() }));
})();

function sky(context: CanvasRenderingContext2D, theme: ArcadeTheme, width: number, bottom: number): void {
  const gradient = context.createLinearGradient(0, 0, 0, bottom);
  gradient.addColorStop(0, theme.skyTop);
  gradient.addColorStop(1, theme.skyBottom);
  context.fillStyle = gradient;
  context.fillRect(0, 0, width, bottom);
}

function glow(context: CanvasRenderingContext2D, x: number, y: number, radius: number, colour: string): void {
  const gradient = context.createRadialGradient(x, y, radius * 0.4, x, y, radius * 2.4);
  gradient.addColorStop(0, colour);
  gradient.addColorStop(1, "rgb(255 255 255 / 0%)");
  context.fillStyle = gradient;
  context.beginPath();
  context.arc(x, y, radius * 2.4, 0, 2 * Math.PI);
  context.fill();
  context.fillStyle = colour;
  context.beginPath();
  context.arc(x, y, radius, 0, 2 * Math.PI);
  context.fill();
}

/** A rolling silhouette from summed sines, repeating smoothly as it scrolls. */
function ridge(context: CanvasRenderingContext2D, colour: string, width: number, base: number, amplitude: number, wavelength: number, offset: number, bottom: number): void {
  const step = artDetail() === "low" ? 24 : 8;
  context.fillStyle = colour;
  context.beginPath();
  context.moveTo(0, bottom);
  for (let x = 0; x <= width + step; x += step) {
    const u = (x + offset) / wavelength;
    context.lineTo(x, base - amplitude * (0.6 * Math.sin(u) + 0.4 * Math.sin(2.3 * u + 1.7)));
  }
  context.lineTo(width, bottom);
  context.closePath();
  context.fill();
}

function cloud(context: CanvasRenderingContext2D, x: number, y: number, scale: number): void {
  context.fillStyle = "rgb(255 255 255 / 88%)";
  for (const [dx, dy, r] of [[0, 0, 18], [20, -10, 22], [42, 0, 18], [20, 6, 18]] as const) {
    context.beginPath();
    context.arc(x + dx * scale, y + dy * scale, r * scale, 0, 2 * Math.PI);
    context.fill();
  }
}

const wrap = (value: number, span: number) => ((value % span) + span) % span;

export function drawBackdrop(context: CanvasRenderingContext2D, themeId: ArcadeThemeId, options: BackdropOptions): void {
  const theme = themeOf(themeId);
  const { width, height, horizon, reducedMotion } = options;
  const time = reducedMotion ? 0 : options.time;
  const scroll = options.scroll ?? 0;
  const low = artDetail() === "low";

  if (themeId === "underwater") {
    sky(context, theme, width, height);
    if (low) {
      ridge(context, theme.far, width, horizon + 40, 26, 160, scroll * 0.3, height);
      ridge(context, theme.mid, width, horizon + 80, 18, 110, scroll * 0.6, height);
      return;
    }
    context.fillStyle = "rgb(255 255 255 / 7%)";
    for (let i = 0; i < 5; i += 1) {
      const sway = Math.sin(time * 0.4 + i) * 30;
      const x = (i + 0.3) * (width / 5) + sway;
      context.beginPath();
      context.moveTo(x - 30, 0);
      context.lineTo(x + 30, 0);
      context.lineTo(x + 120, height);
      context.lineTo(x + 40, height);
      context.closePath();
      context.fill();
    }
    ridge(context, theme.far, width, horizon + 40, 26, 160, scroll * 0.3, height);
    ridge(context, theme.mid, width, horizon + 80, 18, 110, scroll * 0.6, height);
    context.strokeStyle = "rgb(191 233 255 / 55%)";
    context.lineWidth = 1.5;
    for (const bubble of BUBBLES) {
      const y = height - wrap(bubble.phase * height + time * bubble.speed, height);
      context.beginPath();
      context.arc(bubble.x * width + Math.sin(time + bubble.phase * 6) * 6, y, bubble.size, 0, 2 * Math.PI);
      context.stroke();
    }
    return;
  }

  sky(context, theme, width, horizon);
  if (themeId === "night" || themeId === "space") {
    for (const star of low ? STAR_FIELD.slice(0, 30) : STAR_FIELD) {
      const twinkle = reducedMotion ? 0.8 : 0.55 + 0.45 * Math.sin(time * 2 + star.phase);
      const x = wrap(star.x * width - scroll * (0.05 + star.depth * 0.15), width);
      context.globalAlpha = twinkle;
      context.fillStyle = "#ffffff";
      context.fillRect(x, star.y * horizon, star.size, star.size);
    }
    context.globalAlpha = 1;
  }

  if (themeId === "space") {
    if (low) {
      if (!options.hideSun) glow(context, width * 0.82, horizon * 0.25, 26, theme.light);
      return;
    }
    const nebula = context.createRadialGradient(width * 0.3, horizon * 0.4, 10, width * 0.3, horizon * 0.4, width * 0.4);
    nebula.addColorStop(0, "rgb(123 92 255 / 35%)");
    nebula.addColorStop(1, "rgb(123 92 255 / 0%)");
    context.fillStyle = nebula;
    context.fillRect(0, 0, width, horizon);
    if (options.hideSun) return;
    glow(context, width * 0.82, horizon * 0.25, 26, theme.light);
    context.fillStyle = theme.mid;
    context.beginPath();
    context.arc(width * 0.15, horizon * 0.7, 46, 0, 2 * Math.PI);
    context.fill();
    context.strokeStyle = theme.light;
    context.lineWidth = 4;
    context.beginPath();
    context.ellipse(width * 0.15, horizon * 0.7, 80, 16, -0.25, 0, 2 * Math.PI);
    context.stroke();
    return;
  }

  if (!options.hideSun) glow(context, width * 0.84, horizon * 0.22, 30, themeId === "night" ? theme.light : "rgb(255 210 63 / 95%)");
  if (themeId === "day") {
    for (let i = 0; i < (low ? 2 : 4); i += 1) {
      const x = wrap(i * 260 + time * (8 + i * 3) - scroll * 0.1, width + 160) - 80;
      cloud(context, x, horizon * (0.18 + 0.12 * (i % 3)), 0.8 + 0.2 * (i % 2));
    }
  }
  ridge(context, theme.far, width, horizon - 50, 40, 140, scroll * 0.2, horizon);
  ridge(context, theme.mid, width, horizon - 18, 22, 90, scroll * 0.5, horizon);
}

export function drawParticles(context: CanvasRenderingContext2D, particles: readonly Particle[]): void {
  if (artDetail() === "low") {
    // Low detail: the newest particles only, as plain squares.
    for (const particle of particles.slice(-LOW_DETAIL_PARTICLES)) {
      context.globalAlpha = Math.max(0, 1 - particle.age / particle.life);
      context.fillStyle = particle.colour;
      context.fillRect(particle.x - particle.size / 2, particle.y - particle.size / 2, particle.size, particle.size);
    }
    context.globalAlpha = 1;
    return;
  }
  for (const particle of particles) {
    const fade = 1 - particle.age / particle.life;
    context.globalAlpha = Math.max(0, fade);
    context.fillStyle = particle.colour;
    context.strokeStyle = particle.colour;
    context.beginPath();
    if (particle.shape === "bubble") {
      context.lineWidth = 1.5;
      context.arc(particle.x, particle.y, particle.size, 0, 2 * Math.PI);
      context.stroke();
    } else if (particle.shape === "spark") {
      context.lineWidth = Math.max(1, particle.size / 2);
      context.moveTo(particle.x, particle.y);
      context.lineTo(particle.x - particle.vx * 0.04, particle.y - particle.vy * 0.04);
      context.stroke();
    } else if (particle.shape === "star") {
      for (let i = 0; i < 10; i += 1) {
        const angle = (i * Math.PI) / 5 - Math.PI / 2;
        const radius = i % 2 === 0 ? particle.size : particle.size * 0.45;
        context.lineTo(particle.x + radius * Math.cos(angle), particle.y + radius * Math.sin(angle));
      }
      context.closePath();
      context.fill();
    } else {
      context.arc(particle.x, particle.y, particle.size, 0, 2 * Math.PI);
      context.fill();
    }
  }
  context.globalAlpha = 1;
}

/** A text label on a contrasting plate, so stage text stays readable on any scenery. */
export function drawLabel(context: CanvasRenderingContext2D, text: string, x: number, y: number, themeId: ArcadeThemeId, align: "left" | "center" = "center"): void {
  const theme = themeOf(themeId);
  context.font = "700 15px 'DM Sans', 'Segoe UI', sans-serif";
  const width = context.measureText(text).width + 16;
  const left = align === "center" ? x - width / 2 : x;
  context.fillStyle = theme.labelPlate;
  context.beginPath();
  context.roundRect(left, y - 13, width, 26, 13);
  context.fill();
  context.fillStyle = theme.labelText;
  context.textAlign = "left";
  context.textBaseline = "middle";
  context.fillText(text, left + 8, y + 1);
}

/** Splits text into lines of at most `maxChars` characters, breaking between words. */
export function wrapText(text: string, maxChars: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(/\s+/).filter(Boolean)) {
    if (line && line.length + 1 + word.length > maxChars) {
      lines.push(line);
      line = word;
    } else line = line ? `${line} ${word}` : word;
  }
  if (line) lines.push(line);
  return lines;
}

/** A label that wraps onto several plates; `y` is the last line's centre, so the text grows upwards. */
export function drawWrappedLabel(context: CanvasRenderingContext2D, text: string, x: number, y: number, themeId: ArcadeThemeId, maxChars = 60): void {
  const lines = wrapText(text, maxChars);
  lines.forEach((line, index) => drawLabel(context, line, x, y - (lines.length - 1 - index) * 28, themeId));
}
