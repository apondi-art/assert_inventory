import { describe, expect, it } from "vitest";
import { formatGps, gpsPoint, parseGps } from "./gps";

describe("gps", () => {
  it("reads lat, lng separated by a comma or spaces", () => {
    expect(gpsPoint("-0.0917, 34.768")).toEqual({ lat: -0.0917, lng: 34.768 });
    expect(gpsPoint(" +1.5 -2 ")).toEqual({ lat: 1.5, lng: -2 });
  });

  it("rejects points off the Earth and anything that is not a pair of decimals", () => {
    for (const bad of ["91, 34", "-0.09, 181", "1.2.3, 4", "1,2,3", "34.7", "", "0°05′S 34°45′E"]) expect(gpsPoint(bad), bad).toBeNull();
  });

  it("formats to at most six decimals, as the server stores it", () => {
    expect(formatGps(-0.09170123456, 34.76795612)).toBe("-0.091701, 34.767956");
    expect(parseGps("+1.50,-2.000")).toBe("1.5, -2");
    expect(parseGps("near the river")).toBeNull();
  });
});
