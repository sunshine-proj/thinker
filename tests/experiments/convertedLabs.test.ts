import { describe, expect, it } from "vitest";
import { LABS } from "../../src/features/experiments/labs";
import { CONVERTED_LABS } from "../../src/features/experiments/labs/converted";
import { defaultLabValues, parseLabValues, predictionMeasurementId, type LabDefinition, type LabValues } from "../../src/features/experiments/labs/labTypes";

/** Every combination of each control's smallest, starting and largest value (every option of a choice). */
function corners(lab: LabDefinition): LabValues[] {
  return lab.controls.reduce<LabValues[]>(
    (all, control) => {
      const options = control.kind === "number" ? [control.minimum, control.initial, control.maximum] : control.options.map((option) => option.value);
      return all.flatMap((values) => options.map((value) => ({ ...values, [control.key]: value })));
    },
    [{}],
  );
}

const measure = (id: string, values: Record<string, number | string> = {}) => {
  const lab = CONVERTED_LABS.find((item) => item.id === id)!;
  const result = lab.run({ ...defaultLabValues(lab), ...values });
  return (name: string) => result.measurements.find((m) => m.id === name)!.value!;
};

describe("experiments converted from games (ROADMAP task 279)", () => {
  it("are registered once each", () => {
    expect(CONVERTED_LABS).toHaveLength(18);
    expect(new Set(LABS.map((lab) => lab.id)).size).toBe(LABS.length);
  });

  it.each(CONVERTED_LABS.map((lab) => [lab.id, lab] as const))("%s runs at every limit of its controls", (_id, lab) => {
    for (const values of corners(lab)) {
      expect(parseLabValues(lab, values), lab.describe(values)).toEqual(values);
      const result = lab.run(values);
      expect(result.measurements.some((m) => m.id === predictionMeasurementId(lab, values)), lab.id).toBe(true);
      for (const chart of result.charts) for (const series of chart.series) for (const point of series.points) expect(Number.isFinite(point.x) && Number.isFinite(point.y), `${chart.title} ${lab.describe(values)}`).toBe(true);
      expect(result.charts.length).toBeGreaterThan(0);
      expect(result.explanations.length).toBeGreaterThan(0);
    }
    expect(lab.assumptions.length).toBeGreaterThan(80);
    expect(lab.run(defaultLabValues(lab)).measurements.find((m) => m.id === predictionMeasurementId(lab, defaultLabValues(lab)))!.value).not.toBeNull();
    for (const key of lab.modes.advancedControls) expect(lab.controls.some((control) => control.key === key)).toBe(true);
  }, 60_000);

  it("give the answers worked by hand", () => {
    expect(measure("motion-graphs-lab", { acceleration: 8, top: 120, distance: 400 })("time")).toBeCloseTo(10, 6);
    expect(measure("work-power-lab")("power")).toBeCloseTo((800 * 9.80665 * 30) / 20 / 1000, 6);
    expect(measure("particle-accelerator-lab")("frequency")).toBeCloseTo(15.25, 1);
    expect(measure("vision-lab", { error: 2, object: 6, lens: -2 })("blur")).toBe(0);
    expect(measure("thin-film-lab")("thinnest")).toBeCloseTo(550 / (4 * 1.33), 6);
    expect(measure("diffraction-lab")("angle")).toBeCloseTo((Math.asin(650e-9 * 600e3) * 180) / Math.PI, 6);
    const pump = measure("heat-pump-lab");
    expect(pump("rejected")).toBeCloseTo(pump("cooling") + 15, 6);
    expect(measure("heat-engine-lab")("carnot")).toBeCloseTo((1 - 303.15 / 473.15) * 100, 6);
    expect(measure("thermal-expansion-lab")("growth")).toBeCloseTo(12e-6 * 25 * 30 * 1000, 6);
    expect(measure("kitchen-heat-lab")("boil")).toBeCloseTo((2 * 4186 * 80) / 1600 / 60, 1);
    expect(measure("relativity-lab", { beta: 0.6, probe: 0.6 })("probe")).toBeCloseTo(1.2 / 1.36, 6);
    expect(measure("photoelectric-effect-lab")("stopping")).toBeCloseTo(1239.84 / 400 - 2.28, 3);
    expect(measure("half-life-lab")("expected")).toBeCloseTo(500, 6);
    expect(measure("tunnelling-lab")("transmission")).toBeLessThan(5);
    expect(measure("spectrum-lab")("beat")).toBe(4);
    expect(measure("string-wave-lab")("middle")).toBeCloseTo(0.8, 2);
    expect(measure("sound-synthesis-lab")("period")).toBeCloseTo(1000 / 440, 6);
    const dam = measure("dam-lab");
    expect(measure("dam-lab", { thickness: Math.round(dam("needed") * 20) / 20 })("safety")).toBeCloseTo(1.5, 1);
  });
});
