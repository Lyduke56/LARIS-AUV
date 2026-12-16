import { describe, expect, it } from "vitest";
import { addNudges, applyDeadzone, axesToNudge, destinationPoint, fmt, outbreakStatus } from "./domain";
import { bleachBin } from "./palette";

describe("applyDeadzone", () => {
  it("zeroes small inputs and rescales the rest", () => {
    expect(applyDeadzone(0.05, 0.08)).toBe(0);
    expect(applyDeadzone(-0.08, 0.08)).toBe(0);
    expect(applyDeadzone(1, 0.08)).toBe(1);
    expect(applyDeadzone(-1, 0.08)).toBe(-1);
    expect(applyDeadzone(0.54, 0.08)).toBeCloseTo(0.5, 5);
  });
});

describe("axesToNudge", () => {
  it("maps stick up to forward and rise", () => {
    const n = axesToNudge([0, -1, 0, -1], 0.08);
    expect(n.surge).toBe(1);
    expect(n.heave_rate).toBe(1);
    expect(n.yaw_rate).toBe(0);
  });
  it("maps left stick right to clockwise heading", () => {
    expect(axesToNudge([1, 0, 0, 0], 0.08).yaw_rate).toBe(1);
  });
  it("adds pad and gamepad with clamping", () => {
    const n = addNudges({ surge: 0.8, heave_rate: 0, yaw_rate: -1 }, { surge: 0.8, heave_rate: 0, yaw_rate: -1 });
    expect(n).toEqual({ surge: 1, heave_rate: 0, yaw_rate: -1 });
  });
});

describe("outbreakStatus", () => {
  it("withholds the flag below the minimum area", () => {
    // One 25 m pass with a 2.5 m swath: 62.5 m2, one COTS reads as 160 per ha.
    const v = outbreakStatus(1, 62.5, 1000, 10, 15);
    expect(v.status).toBe("insufficient_area");
    expect(v.density).toBeCloseTo(160);
    expect(v.areaProgress).toBeCloseTo(0.0625);
  });
  it("flags at or above the threshold once area is enough", () => {
    expect(outbreakStatus(1, 1000, 1000, 10, 15).status).toBe("flag");
    expect(outbreakStatus(1, 1000, 1000, 10, 15).aboveUpper).toBe(false);
    expect(outbreakStatus(2, 1000, 1000, 10, 15).aboveUpper).toBe(true);
    expect(outbreakStatus(0, 1500, 1000, 10, 15).status).toBe("below_threshold");
  });
});

describe("helpers", () => {
  it("formats missing values as --", () => {
    expect(fmt(null)).toBe("--.-");
    expect(fmt(null, 2)).toBe("--.--");
    expect(fmt(undefined, 0)).toBe("--");
    expect(fmt(Number.NaN)).toBe("--.-");
    expect(fmt(1.234, 2)).toBe("1.23");
  });
  it("moves north by about 111 m per 0.001 deg", () => {
    const p = destinationPoint(10, 124, 0, 111.2);
    expect(p.lat).toBeCloseTo(10.001, 4);
    expect(p.lon).toBeCloseTo(124, 6);
  });
  it("bins bleached share into five steps", () => {
    expect(bleachBin(null)).toBeNull();
    expect(bleachBin(0)).toBe(0);
    expect(bleachBin(0.2)).toBe(1);
    expect(bleachBin(1)).toBe(4);
  });
});
