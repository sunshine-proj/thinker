import { Link, useInRouterContext } from "react-router-dom";
import { SoundSettings } from "../../components/common/SoundSettings";
import type { QualityChoice } from "./quality";
import { canVibrate, cosmeticKey, type Play3DSettings } from "./settings";
import type { Cosmetic } from "./types";

export function AppLink({ to, children, className }: { readonly to: string; readonly children: string; readonly className: string }) {
  return useInRouterContext() ? <Link className={className} to={to}>{children}</Link> : <a className={className} href={to}>{children}</a>;
}

/** Shown when the device cannot run 3D graphics (PRD §5.3): the rest of the app still works. */
export function GraphicsUnavailable({ title }: { readonly title: string }) {
  return (
    <section aria-labelledby="no-3d-title" className="play3d-fallback">
      <h1 id="no-3d-title">{title} needs 3D graphics</h1>
      <p>
        This browser or device cannot run WebGL 2, which the 3D games use. Updating the browser or turning on hardware
        acceleration often helps. Experiments and the learning pages work without it.
      </p>
      <div className="arcade-panel__actions">
        <AppLink className="arcade-button arcade-button--go" to="/experiments">Open the Experiment Lab</AppLink>
        <AppLink className="arcade-button" to="/knowledge">Knowledge Base</AppLink>
        <AppLink className="arcade-button arcade-button--quiet" to="/games">All games</AppLink>
      </div>
    </section>
  );
}

export function GameSettings3D({
  settings,
  onChange,
  cosmetics,
  gameId,
  stars,
}: {
  readonly settings: Play3DSettings;
  readonly onChange: (changes: Partial<Play3DSettings>) => void;
  readonly cosmetics: readonly Cosmetic[];
  readonly gameId: string;
  readonly stars: number;
}) {
  const checkbox = (label: string, key: "vibration" | "calmMotion" | "scienceView") => (
    <label className="arcade-sound__row">
      <input checked={settings[key]} onChange={(event) => onChange({ [key]: event.currentTarget.checked })} type="checkbox" />
      {label}
    </label>
  );
  return (
    <>
      <fieldset className="arcade-sound">
        <legend>Game</legend>
        <label className="arcade-sound__row">
          Graphics
          <select onChange={(event) => onChange({ quality: event.currentTarget.value as QualityChoice })} value={settings.quality}>
            <option value="auto">Automatic</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>
        </label>
        {checkbox("Calm motion", "calmMotion")}
        {checkbox("Science view", "scienceView")}
        {canVibrate() && checkbox("Vibration", "vibration")}
        {[...new Set(cosmetics.map((item) => item.group))].map((group) => {
          const items = cosmetics.filter((item) => item.group === group);
          const key = cosmeticKey(gameId, cosmetics, group);
          return (
            <label className="arcade-sound__row" key={group}>
              {group}
              <select onChange={(event) => onChange({ cosmetics: { ...settings.cosmetics, [key]: event.currentTarget.value } })} value={settings.cosmetics[key] ?? items[0]!.id}>
                {items.map((item) => (
                  <option disabled={stars < item.stars} key={item.id} value={item.id}>
                    {item.title}{stars < item.stars ? ` (${item.stars} stars)` : ""}
                  </option>
                ))}
              </select>
            </label>
          );
        })}
      </fieldset>
      <SoundSettings />
    </>
  );
}
