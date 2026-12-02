/**
 * A fake 2D canvas context that records every call and property change (jsdom has no canvas).
 * Numbers are rounded to 0.01 px so two drawings can be compared exactly.
 */
export function recordingContext(): { readonly context: CanvasRenderingContext2D; readonly log: string[] } {
  const log: string[] = [];
  const format = (value: unknown): string => (typeof value === "number" ? (Math.round(value * 100) / 100).toString() : typeof value === "object" && value !== null ? "{}" : String(value));
  const gradient = { addColorStop: (offset: number, colour: string) => log.push(`stop ${format(offset)} ${colour}`) };
  const target: Record<string, unknown> = {};
  const context = new Proxy(target, {
    get: (object, key) => {
      if (typeof key !== "string") return undefined;
      if (key in object) return object[key];
      if (key === "measureText") return (text: string) => ({ width: text.length * 7, actualBoundingBoxAscent: 10, actualBoundingBoxDescent: 3 });
      if (key === "getLineDash") return () => [];
      if (key === "canvas") return { width: 960, height: 540 };
      return (...args: unknown[]) => {
        log.push(`${key}(${args.map(format).join(",")})`);
        return key.startsWith("create") ? gradient : undefined;
      };
    },
    set: (object, key, value) => {
      object[key as string] = value;
      log.push(`${String(key)}=${format(value)}`);
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
  return { context, log };
}
