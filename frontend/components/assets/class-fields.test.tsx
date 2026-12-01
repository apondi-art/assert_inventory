import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { toast } from "sonner";
import { useState } from "react";
import { classFieldsValid, GpsInput, GpsListInput, GpsValue, type ClassField } from "./class-fields";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), warning: vi.fn(), error: vi.fn() } }));

const PERMISSION_DENIED = 1;
type Success = (pos: { coords: { latitude: number; longitude: number; accuracy: number } }) => void;
type Failure = (err: { code: number; PERMISSION_DENIED: number }) => void;

/** A fake navigator.geolocation; resolve the pending lookup with `succeed` or `fail`. */
function fakeGeolocation() {
  let pending: { ok: Success; fail: Failure } | null = null;
  const getCurrentPosition = vi.fn((ok: Success, fail: Failure) => { pending = { ok, fail }; });
  Object.defineProperty(navigator, "geolocation", { value: { getCurrentPosition }, configurable: true });
  return {
    getCurrentPosition,
    succeed: (latitude: number, longitude: number, accuracy: number) => act(() => pending!.ok({ coords: { latitude, longitude, accuracy } })),
    fail: (code: number) => act(() => pending!.fail({ code, PERMISSION_DENIED })),
  };
}

function renderInput(value = "") {
  const onChange = vi.fn();
  render(<GpsInput id="gps" value={value} onChange={onChange} />);
  return { onChange, button: screen.getByRole("button", { name: "Use my current location" }), status: screen.getByRole("status") };
}

describe("GpsInput", () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(() => { delete (navigator as { geolocation?: unknown }).geolocation; });

  it("passes typed coordinates through", () => {
    const { onChange } = renderInput();
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "-0.09, 34.7" } });
    expect(onChange).toHaveBeenCalledWith("-0.09, 34.7");
  });

  it("fills the point from the device, rounded to six decimals, and says how accurate it is", () => {
    const geo = fakeGeolocation();
    const { onChange, button, status } = renderInput();
    fireEvent.click(button);
    expect(geo.getCurrentPosition).toHaveBeenCalledWith(expect.any(Function), expect.any(Function), expect.objectContaining({ enableHighAccuracy: true }));
    expect(button).toBeDisabled();
    expect(status).toHaveTextContent("Finding your location…");

    geo.succeed(-0.09170123456, 34.76795612, 8.4);
    expect(onChange).toHaveBeenCalledWith("-0.091701, 34.767956");
    expect(toast.success).toHaveBeenCalledWith("Location captured (accurate to about 8 m).");
    expect(toast.warning).not.toHaveBeenCalled();
    expect(button).toBeEnabled();
    expect(status).toBeEmptyDOMElement();
  });

  it("warns when the device location is worse than 50 m", () => {
    const geo = fakeGeolocation();
    const { onChange, button } = renderInput();
    fireEvent.click(button);
    geo.succeed(-0.1, 34.7, 120);
    expect(onChange).toHaveBeenCalledWith("-0.1, 34.7");
    expect(toast.warning).toHaveBeenCalledWith(expect.stringMatching(/only accurate to about 120 m/));
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("treats exactly 50 m as accurate enough", () => {
    const geo = fakeGeolocation();
    fireEvent.click(renderInput().button);
    geo.succeed(-0.1, 34.7, 50);
    expect(toast.success).toHaveBeenCalled();
    expect(toast.warning).not.toHaveBeenCalled();
  });

  it("says so when location access is refused, and changes nothing", () => {
    const geo = fakeGeolocation();
    const { onChange, button, status } = renderInput("-0.09, 34.7");
    fireEvent.click(button);
    geo.fail(PERMISSION_DENIED);
    expect(toast.error).toHaveBeenCalledWith(expect.stringMatching(/refused/));
    expect(onChange).not.toHaveBeenCalled();
    expect(button).toBeEnabled();
    expect(status).toBeEmptyDOMElement();
  });

  it("says so when the location cannot be found", () => {
    const geo = fakeGeolocation();
    fireEvent.click(renderInput().button);
    geo.fail(3); // TIMEOUT
    expect(toast.error).toHaveBeenCalledWith(expect.stringMatching(/Could not get the location/));
  });

  it("asks for typed coordinates when the browser has no geolocation", () => {
    const { onChange, button } = renderInput();
    fireEvent.click(button);
    expect(toast.error).toHaveBeenCalledWith(expect.stringMatching(/cannot share its location/));
    expect(onChange).not.toHaveBeenCalled();
    expect(button).toBeEnabled();
  });
});

describe("GpsValue", () => {
  it("links a point to OpenStreetMap in a new tab", () => {
    render(<GpsValue value="-0.0917, 34.768" />);
    const link = screen.getByRole("link", { name: /-0\.0917, 34\.768.*opens a map/ });
    expect(link).toHaveAttribute("href", "https://www.openstreetmap.org/?mlat=-0.0917&mlon=34.768#map=17/-0.0917/34.768");
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", expect.stringContaining("noopener"));
  });

  it.each(["near the river", "91, 34", "-0.09, 181", "1.2.3, 4", ""])("shows %j as plain text", (value) => {
    const { container } = render(<GpsValue value={value} />);
    expect(screen.queryByRole("link")).toBeNull();
    expect(container).toHaveTextContent(value);
  });
});

describe("GpsInput checks", () => {
  it("shows an error under the box once a value that is not a point is left, and clears it when fixed", () => {
    function Box() { const [v, setV] = useState(""); return <GpsInput id="g" value={v} onChange={setV} />; }
    render(<Box />);
    const box = screen.getByRole("textbox");
    fireEvent.change(box, { target: { value: "near the river" } });
    expect(screen.queryByText(/Not a point/)).toBeNull(); // not while typing
    fireEvent.blur(box);
    expect(screen.getByText(/Not a point/)).toBeInTheDocument();
    expect(box).toHaveAttribute("aria-invalid", "true");
    fireEvent.change(box, { target: { value: "-0.09, 34.7" } });
    expect(screen.queryByText(/Not a point/)).toBeNull();
  });

  it("links a valid point to a map to check it, and says how to get coordinates", () => {
    render(<GpsInput id="g" value="-0.0917, 34.768" onChange={() => {}} />);
    expect(screen.getByRole("link", { name: /Check this point on a map/ })).toHaveAttribute("href", expect.stringContaining("mlat=-0.0917&mlon=34.768"));
    expect(screen.getByText("How to get the coordinates")).toBeInTheDocument();
  });

  it("has no map link until there is a point", () => {
    render(<GpsInput id="g" value="-0.09" onChange={() => {}} />);
    expect(screen.queryByRole("link")).toBeNull();
    expect(screen.getByRole("button", { name: "Check this point on a map" })).toBeDisabled();
  });
});

describe("GpsListInput", () => {
  const points = { shown: 4, min: 3, max: 26 };
  function List({ initial = "", spy }: { initial?: string; spy?: (v: string) => void }) {
    const [v, setV] = useState(initial);
    return <GpsListInput id="corners" value={v} points={points} onChange={(x) => { setV(x); spy?.(x); }} />;
  }

  it("starts with corners A–D and adds more", () => {
    render(<List />);
    for (const c of ["A", "B", "C", "D"]) expect(screen.getByRole("textbox", { name: `Corner ${c}` })).toBeInTheDocument();
    expect(screen.queryByRole("textbox", { name: "Corner E" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Add corner/ }));
    expect(screen.getByRole("textbox", { name: "Corner E" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Remove corner E" }));
    expect(screen.queryByRole("textbox", { name: "Corner E" })).toBeNull();
    expect(screen.queryByRole("button", { name: /Remove corner/ })).toBeNull(); // A–D stay
  });

  it("keeps one point per line, in corner order, and says when too few are given", () => {
    const spy = vi.fn();
    render(<List spy={spy} />);
    fireEvent.change(screen.getByRole("textbox", { name: "Corner A" }), { target: { value: "-0.1, 34.7" } });
    expect(spy).toHaveBeenLastCalledWith("-0.1, 34.7\n\n\n");
    expect(screen.getByText(/at least 3 corners, or none/i)).toBeInTheDocument();
    fireEvent.change(screen.getByRole("textbox", { name: "Corner C" }), { target: { value: "-0.3, 34.9" } });
    expect(screen.getByText(/Corner B is empty/)).toBeInTheDocument();
    fireEvent.change(screen.getByRole("textbox", { name: "Corner B" }), { target: { value: "-0.2, 34.8" } });
    expect(spy).toHaveBeenLastCalledWith("-0.1, 34.7\n-0.2, 34.8\n-0.3, 34.9\n");
    expect(screen.queryByText(/is empty|or none/i)).toBeNull();
  });

  it("shows existing corners", () => {
    render(<List initial={"-0.1, 34.7\n-0.2, 34.8\n-0.3, 34.9\n-0.4, 35\n-0.5, 35.1"} />);
    expect(screen.getByRole("textbox", { name: "Corner E" })).toHaveValue("-0.5, 35.1");
  });
});

describe("classFieldsValid", () => {
  const fields: ClassField[] = [
    { key: "gps", label: "GPS", type: "gps" },
    { key: "polygon", label: "Boundary corners", type: "gps_list", points: { shown: 4, min: 3, max: 26 } },
    { key: "title_no", label: "Title", type: "text" },
  ];
  it.each([
    [{}, true],
    [{ gps: "-0.1, 34.7", polygon: "-0.1, 34.7\n-0.2, 34.8\n-0.3, 34.9\n" }, true],
    [{ gps: "near the river" }, false],
    [{ polygon: "-0.1, 34.7\n-0.2, 34.8" }, false],
    [{ polygon: "-0.1, 34.7\n\n-0.3, 34.9\n-0.4, 35" }, false],
    [{ polygon: "\n\n\n" }, true],
  ])("%j is %s", (values, ok) => expect(classFieldsValid(fields, values as Record<string, string>)).toBe(ok));
});
