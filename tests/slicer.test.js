import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import * as M from "../main.js";
import { mountIndexHtml, selectType } from "./dom.js";
import { boxVertices } from "./helpers.js";

const THREE = globalThis.THREE;

// The Export to slicer menu. fetch is always mocked: nothing is uploaded.

const FILE_URL = "https://slicer.printables.com/import/temp/abc-123.stl";
const ENCODED = "https%3A%2F%2Fslicer.printables.com%2Fimport%2Ftemp%2Fabc-123.stl";
const REPLY = { file_url: FILE_URL, prusaslicer_url: `prusaslicer://open?file=${ENCODED}` };

const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)";
const WINDOWS = "Mozilla/5.0 (Windows NT 10.0; Win64; x64)";
const LINUX = "Mozilla/5.0 (X11; Linux x86_64)";
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)";
const ANDROID = "Mozilla/5.0 (Linux; Android 15; Pixel 9)";

const $ = (id) => document.getElementById(id);
const item = (key) => document.querySelector(`[data-slicer="${key}"]`);
const status = () => $("status").textContent;
const ok = (body) => ({ ok: true, status: 200, json: async () => body });

let realRenderer, realRAF, opened, fetchMock;

function setPlatform(ua, touchPoints = 0) {
  Object.defineProperty(navigator, "userAgent", { value: ua, configurable: true });
  Object.defineProperty(navigator, "maxTouchPoints", { value: touchPoints, configurable: true });
}

function binarySTL(vertices) {
  const triangles = vertices.length / 9;
  const buf = new ArrayBuffer(84 + triangles * 50);
  const view = new DataView(buf);
  view.setUint32(80, triangles, true);
  let o = 84;
  for (let t = 0; t < triangles; t++) {
    view.setFloat32(o + 8, 1, true);
    o += 12;
    for (let v = 0; v < 9; v++) { view.setFloat32(o, vertices[t * 9 + v], true); o += 4; }
    o += 2;
  }
  return buf;
}

function boot() {
  mountIndexHtml();
  M.init();
}

async function bootDeformed() {
  boot();
  selectType("tessellate"); // main-thread path, no Worker needed
  await $("processBtn").onclick();
}

beforeEach(() => {
  realRenderer = THREE.WebGLRenderer;
  THREE.WebGLRenderer = class {
    constructor() {
      this.domElement = document.createElement("canvas");
    }
    setSize() {}
    setViewport() {}
    setScissor() {}
    setScissorTest() {}
    clear() {}
    clearDepth() {}
    render() {}
    getPixelRatio() { return 1; }
  };
  realRAF = globalThis.requestAnimationFrame;
  globalThis.requestAnimationFrame = () => 0;
  vi.spyOn(THREE.FileLoader.prototype, "load").mockImplementation((url, cb) =>
    cb(binarySTL(boxVertices(20)))
  );
  setPlatform(MAC);
  opened = [];
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function () {
    opened.push(this.href);
  });
  fetchMock = vi.fn(async () => ok(REPLY));
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  M.clearChain();
  THREE.WebGLRenderer = realRenderer;
  globalThis.requestAnimationFrame = realRAF;
  delete navigator.userAgent;
  delete navigator.maxTouchPoints;
  delete window.STLExporter;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("menu", () => {
  it("sits between Export STL and Export Settings", () => {
    boot();
    expect($("slicerPicker").previousElementSibling).toBe($("exportBtn"));
    expect($("slicerPicker").nextElementSibling).toBe($("exportSettingsBtn"));
  });

  it("is enabled only while there is a deformed model", async () => {
    boot();
    expect($("exportSlicerBtn").disabled).toBe(true);
    selectType("tessellate");
    await $("processBtn").onclick();
    expect($("exportSlicerBtn").disabled).toBe(false);
    $("clearBtn").onclick();
    expect($("exportSlicerBtn").disabled).toBe(true);
  });

  it("opens and closes from the button", async () => {
    await bootDeformed();
    $("exportSlicerBtn").click();
    expect($("slicerMenu").hidden).toBe(false);
    expect($("exportSlicerBtn").getAttribute("aria-expanded")).toBe("true");
    expect(document.activeElement).toBe(item("prusaslicer"));
    $("exportSlicerBtn").click();
    expect($("slicerMenu").hidden).toBe(true);
    expect($("exportSlicerBtn").getAttribute("aria-expanded")).toBe("false");
  });

  it("closes on an outside press but not an inside one", async () => {
    await bootDeformed();
    $("exportSlicerBtn").click();
    item("preform").dispatchEvent(new window.Event("pointerdown", { bubbles: true }));
    expect($("slicerMenu").hidden).toBe(false);
    $("status").dispatchEvent(new window.Event("pointerdown", { bubbles: true }));
    expect($("slicerMenu").hidden).toBe(true);
  });

  it("supports the arrow keys and Escape", async () => {
    await bootDeformed();
    const press = (key) =>
      document.activeElement.dispatchEvent(
        new window.KeyboardEvent("keydown", { key, bubbles: true, cancelable: true })
      );
    $("exportSlicerBtn").focus();
    press("ArrowDown"); // closed: ignored
    expect(document.activeElement).toBe($("exportSlicerBtn"));
    $("exportSlicerBtn").click();
    press("ArrowDown");
    expect(document.activeElement).toBe(item("orcaslicer"));
    press("ArrowUp");
    press("ArrowUp"); // wraps
    expect(document.activeElement).toBe(item("preform"));
    press("Escape");
    expect($("slicerMenu").hidden).toBe(true);
    expect(document.activeElement).toBe($("exportSlicerBtn"));
  });

  it("offers only the slicers that run on this system", () => {
    const visible = () => {
      boot();
      if ($("slicerPicker").hidden) return null;
      return [...document.querySelectorAll("[data-slicer]")]
        .filter((el) => !el.hidden)
        .map((el) => el.textContent);
    };
    const all = ["PrusaSlicer", "OrcaSlicer", "PreForm"];
    expect(visible()).toEqual(all);
    setPlatform(WINDOWS, 10); // touchscreen laptop
    expect(visible()).toEqual(all);
    setPlatform(LINUX);
    expect(visible()).toEqual(["PrusaSlicer", "OrcaSlicer"]);
    setPlatform(IPHONE, 5);
    expect(visible()).toBeNull();
    setPlatform(ANDROID, 5);
    expect(visible()).toBeNull();
    setPlatform(MAC, 5); // iPadOS
    expect(visible()).toBeNull();
  });
});

describe("sending", () => {
  it.each([
    ["prusaslicer", `prusaslicer://open?file=${ENCODED}`],
    ["orcaslicer", `orcaslicer://open?file=${ENCODED}`],
    ["preform", `preform://open?file=${ENCODED}`],
  ])("uploads the model and opens %s", async (key, link) => {
    await bootDeformed();
    $("exportSlicerBtn").click();
    await item(key).onclick();

    expect($("slicerMenu").hidden).toBe(true);
    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe("https://slicer.printables.com/import");
    expect(options.method).toBe("POST");
    expect(options.headers.Accept).toBe("application/json");
    const file = options.body.get("file");
    expect(file.name).toBe("tessellate_deformed.stl");
    expect(file.type).toBe("model/stl");
    expect(file.size).toBeGreaterThan(84);
    expect(options.body.get("file_name")).toBe("tessellate_deformed.stl");
    expect(opened).toEqual([link]);
    expect(status()).toContain("Opening");
  });

  it("names a chain result after the whole recipe", async () => {
    boot();
    selectType("tessellate");
    $("chainSetBtn").onclick();
    document.querySelectorAll(".chain-slot")[1].onclick();
    selectType("boundary");
    $("chainSetBtn").onclick();
    await $("chainCalcBtn").onclick();
    await M.sendToSlicer("preform");
    expect(fetchMock.mock.calls[0][1].body.get("file_name")).toBe("tessellate_boundary_deformed.stl");
  });

  it.each([
    ["an HTTP error", async () => ({ ok: false, status: 500 })],
    ["a network failure", async () => { throw new TypeError("offline"); }],
    ["a file on another host", async () => ok({ ...REPLY, file_url: "https://evil.example/a.stl" })],
    ["a link to another program", async () => ok({ ...REPLY, prusaslicer_url: "javascript:alert(1)" })],
    ["an empty reply", async () => ok({})],
  ])("reports %s and leaves the buttons usable", async (_, reply) => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    await bootDeformed();
    fetchMock.mockImplementation(reply);
    await M.sendToSlicer("prusaslicer");
    expect(status()).toContain("Could not send the model to PrusaSlicer");
    expect(opened).toEqual([]);
    for (const id of ["exportSlicerBtn", "exportBtn", "processBtn"]) {
      expect($(id).disabled, id).toBe(false);
    }
    // A retry goes through.
    fetchMock.mockImplementation(async () => ok(REPLY));
    await M.sendToSlicer("prusaslicer");
    expect(opened).toHaveLength(1);
  });

  it("sends nothing over 100 MB", async () => {
    await bootDeformed();
    window.STLExporter = class {
      parse() { return { byteLength: 100_000_001 }; }
    };
    await M.sendToSlicer("orcaslicer");
    expect(fetchMock).not.toHaveBeenCalled();
    expect(status()).toContain("100 MB");
  });

  it("ignores a second request while one is running", async () => {
    await bootDeformed();
    let finish;
    fetchMock.mockImplementation(() => new Promise((resolve) => { finish = resolve; }));
    const first = M.sendToSlicer("orcaslicer");
    expect(status()).toContain("Prusa's servers");
    await M.sendToSlicer("preform");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    finish(ok(REPLY));
    await first;
    expect(opened).toEqual([`orcaslicer://open?file=${ENCODED}`]);
  });

  it("reports when there is no deformed model", async () => {
    boot();
    await M.sendToSlicer("preform");
    expect(fetchMock).not.toHaveBeenCalled();
    expect(status()).toContain("No deformed model");
  });
});
