import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const { execFile } = vi.hoisted(() => ({ execFile: vi.fn() }));
vi.mock("node:child_process", () => ({ execFile, default: { execFile } }));

import {
  getCaptureStatus,
  getLatestChartSets,
  readChartImage,
  startCapture,
} from "~/services/marketChartService";

const PNG = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

let projectDir: string;
let screenshotDir: string;
let finishClaude: (error: Error | null, stdout: string) => void;

beforeEach(() => {
  projectDir = fs.mkdtempSync(path.join(os.tmpdir(), "market-charts-test-"));
  screenshotDir = fs.mkdtempSync(
    path.join(os.tmpdir(), "claude-chrome-screenshots-")
  );
  vi.spyOn(process, "cwd").mockReturnValue(projectDir);
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.stubEnv(
    "MARKET_CHARTS_LAYOUT_URL",
    "https://www.tradingview.com/chart/abc123/"
  );
  execFile.mockReset();
  execFile.mockImplementation((_file, _args, _options, callback) => {
    finishClaude = (error, stdout) => callback(error, stdout, "");
    return { stdin: { end: vi.fn() } };
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  fs.rmSync(projectDir, { recursive: true, force: true });
  fs.rmSync(screenshotDir, { recursive: true, force: true });
});

function screenshot(name: string, content: Buffer | string = name) {
  const file = path.join(screenshotDir, `${name}.png`);
  fs.writeFileSync(file, Buffer.concat([PNG, Buffer.from(content)]));
  // Linux can stamp a new file a few ms behind Date.now(), which would make it
  // look older than the capture. Real screenshots arrive seconds later.
  const savedAt = new Date(Date.now() + 1000);
  fs.utimesSync(file, savedAt, savedAt);
  return file;
}

function answer(output: object) {
  return JSON.stringify({ structured_output: output });
}

async function capture(result: () => object) {
  expect(startCapture()).toBe(true);
  finishClaude(null, answer(result()));
  await vi.waitFor(() => expect(getCaptureStatus().capturing).toBe(false));
}

const allThree = () => ({
  ok: true,
  es: screenshot("es"),
  nq: screenshot("nq"),
  rty: screenshot("rty"),
});

describe("marketChartService", () => {
  it("has no sets before the first capture", async () => {
    expect(await getLatestChartSets(2)).toEqual([]);
  });

  it("saves all three pictures as one set", async () => {
    await capture(allThree);

    expect(getCaptureStatus().error).toBeNull();
    const [set] = await getLatestChartSets(2);
    expect(Date.now() - Date.parse(set.capturedAt)).toBeLessThan(10_000);
    const image = await readChartImage(set.id, "nq");
    expect(image?.subarray(8).toString()).toBe("nq");
  });

  it("lists the newest sets first, up to the limit", async () => {
    for (const id of [
      "2026-12-29T15-00-00-000Z",
      "2026-12-30T17-00-00-000Z",
      "2026-12-30T15-00-00-000Z",
      ".pending-2026-12-31T15-00-00-000Z",
    ]) {
      fs.mkdirSync(path.join(projectDir, "market-charts", id), {
        recursive: true,
      });
    }

    expect(await getLatestChartSets(2)).toEqual([
      {
        id: "2026-12-30T17-00-00-000Z",
        capturedAt: "2026-12-30T17:00:00.000Z",
      },
      {
        id: "2026-12-30T15-00-00-000Z",
        capturedAt: "2026-12-30T15:00:00.000Z",
      },
    ]);
  });

  it("refuses a second capture while one is running", async () => {
    await capture(() => {
      expect(getCaptureStatus().capturing).toBe(true);
      expect(startCapture()).toBe(false);
      return allThree();
    });
    expect(execFile).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["a symbol is missing", () => ({ ...allThree(), rty: undefined })],
    ["Claude reports a failure", () => ({ ok: false, error: "Signed out." })],
    [
      "two pictures are identical",
      () => ({ ...allThree(), rty: screenshot("copy", "es") }),
    ],
    [
      "a picture predates the capture",
      () => {
        const paths = allThree();
        fs.utimesSync(paths.es, new Date(0), new Date(0));
        return paths;
      },
    ],
    [
      "a file isn't a PNG",
      () => {
        const paths = allThree();
        fs.writeFileSync(paths.es, "secret");
        return paths;
      },
    ],
    [
      "a path is outside Chrome's screenshot folder",
      () => {
        const outside = path.join(projectDir, "outside.png");
        fs.writeFileSync(outside, Buffer.concat([PNG, Buffer.from("x")]));
        return { ...allThree(), es: outside };
      },
    ],
  ])("saves nothing when %s", async (_case, result) => {
    await capture(result);

    expect(getCaptureStatus().error).toBeTruthy();
    expect(await getLatestChartSets(2)).toEqual([]);
  });

  it.each([
    ["missing", undefined],
    ["not a TradingView layout", "https://example.com/chart/abc123/"],
  ])(
    "doesn't start Claude when the layout address is %s",
    async (_case, url) => {
      vi.stubEnv("MARKET_CHARTS_LAYOUT_URL", url);
      expect(startCapture()).toBe(true);
      await vi.waitFor(() => expect(getCaptureStatus().capturing).toBe(false));

      expect(getCaptureStatus().error).toContain("MARKET_CHARTS_LAYOUT_URL");
      expect(execFile).not.toHaveBeenCalled();
    }
  );

  it("clears an earlier error when a new capture succeeds", async () => {
    await capture(() => ({ ok: false, error: "Signed out." }));
    expect(getCaptureStatus().error).toBe("Signed out.");

    await capture(allThree);
    expect(getCaptureStatus().error).toBeNull();
  });

  it("doesn't read outside the charts folder", async () => {
    expect(await readChartImage("../..", "es")).toBeNull();
    expect(await readChartImage("2026-12-30T15-00-00-000Z", "es")).toBeNull();
  });
});
