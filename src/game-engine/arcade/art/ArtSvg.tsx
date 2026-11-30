import { useId } from "react";
import type { ArcadeThemeId, CardSpriteId, CastId } from "../../../data/games/arcadeCatalog";
import { CAST, characterArt, type CastMood } from "../cast";
import type { Art, ArtPart } from "./shapes";
import { CARD_SPRITES } from "./sprites";
import { themeOf } from "./themes";

function Part({ part }: { readonly part: ArtPart }) {
  const paint = {
    fill: part.fill ?? "none",
    stroke: part.stroke,
    strokeWidth: part.stroke ? (part.width ?? 2) : undefined,
    strokeLinecap: part.stroke ? ("round" as const) : undefined,
    strokeLinejoin: part.stroke ? ("round" as const) : undefined,
    opacity: part.opacity,
  };
  if (part.shape === "circle") return <circle cx={part.cx} cy={part.cy} r={part.r} {...paint} />;
  if (part.shape === "ellipse") {
    return (
      <ellipse
        cx={part.cx}
        cy={part.cy}
        rx={part.rx}
        ry={part.ry}
        transform={part.rotate ? `rotate(${part.rotate} ${part.cx} ${part.cy})` : undefined}
        {...paint}
      />
    );
  }
  return <path d={part.d} {...paint} />;
}

/** Art data as SVG elements (inside an <svg> with a 0 0 100 100 viewBox). */
export function ArtParts({ art }: { readonly art: Art }) {
  return (
    <>
      {art.map((part, index) => (
        <Part key={index} part={part} />
      ))}
    </>
  );
}

/**
 * A cast member's portrait. The eyes blink and the body bobs gently through CSS, and both
 * stop when the learner prefers reduced motion.
 */
export function CastPortrait({ id, mood = "idle", size = 96, decorative = false }: { readonly id: CastId; readonly mood?: CastMood; readonly size?: number; readonly decorative?: boolean }) {
  const art = characterArt(id, mood);
  const member = CAST[id];
  return (
    <svg
      aria-hidden={decorative || undefined}
      aria-label={decorative ? undefined : `${member.name} the ${member.role}, looking ${mood === "idle" ? "friendly" : mood}`}
      className={`cast-portrait cast-portrait--${mood}`}
      height={size}
      role={decorative ? undefined : "img"}
      viewBox="0 0 100 100"
      width={size}
    >
      <g className="cast-portrait__body">
        <ArtParts art={art.body} />
        <g className="cast-portrait__eyes">
          <ArtParts art={art.eyes} />
        </g>
        <ArtParts art={art.mouth} />
        <ArtParts art={art.front} />
      </g>
    </svg>
  );
}

/** A small illustrated scene for a game card: the theme's backdrop and the game's sprite. */
export function GameCardArt({ theme, sprite, host }: { readonly theme: ArcadeThemeId; readonly sprite: CardSpriteId; readonly host: CastId }) {
  const look = themeOf(theme);
  const gradient = useId();
  const night = theme === "night" || theme === "space";
  return (
    <svg aria-hidden="true" className="game-card-art" preserveAspectRatio="xMidYMid slice" viewBox="0 0 320 180">
      <defs>
        <linearGradient id={gradient} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor={look.skyTop} />
          <stop offset="1" stopColor={look.skyBottom} />
        </linearGradient>
      </defs>
      <rect fill={`url(#${gradient})`} height="180" width="320" />
      {night && [[30, 24], [80, 50], [140, 18], [220, 40], [280, 22], [300, 70], [60, 90]].map(([x, y]) => (
        <circle cx={x} cy={y} fill="#ffffff" key={`${x}-${y}`} opacity="0.85" r="1.8" />
      ))}
      <circle cx="262" cy="42" fill={look.light} opacity={theme === "underwater" ? 0.35 : 0.95} r="20" />
      {theme === "underwater" ? (
        <>
          <path d="M40 0 L80 180 L110 180 L60 0 Z M180 0 L220 180 L240 180 L200 0 Z" fill="#ffffff" opacity="0.08" />
          <path d="M0 150 Q40 130 80 150 T160 150 T240 150 T320 150 L320 180 L0 180 Z" fill={look.mid} />
          <path d="M30 180 Q24 150 34 128 M290 180 Q296 150 286 124" stroke={look.near} strokeLinecap="round" strokeWidth="8" fill="none" />
        </>
      ) : theme === "space" ? (
        <>
          <ellipse cx="70" cy="140" fill={look.far} opacity="0.7" rx="120" ry="40" />
          <circle cx="40" cy="160" fill={look.near} opacity="0.5" r="34" />
        </>
      ) : (
        <>
          <path d="M0 120 L50 80 L100 115 L160 70 L230 118 L280 88 L320 110 L320 180 L0 180 Z" fill={look.far} />
          <path d="M0 150 Q80 115 160 145 T320 140 L320 180 L0 180 Z" fill={look.mid} />
          <path d="M0 170 Q80 155 160 168 T320 165 L320 180 L0 180 Z" fill={look.near} />
        </>
      )}
      <svg height="110" viewBox="0 0 100 100" width="110" x="105" y="34">
        <ArtParts art={CARD_SPRITES[sprite]} />
      </svg>
      <svg height="64" viewBox="0 0 100 100" width="64" x="8" y="108">
        <ArtParts art={characterArt(host, "happy").body} />
        <ArtParts art={characterArt(host, "happy").eyes} />
        <ArtParts art={characterArt(host, "happy").mouth} />
        <ArtParts art={characterArt(host, "happy").front} />
      </svg>
    </svg>
  );
}
