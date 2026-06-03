/**
 * Tests for validateZip and parseZipToExportData (FNT-0111 through FNT-0118).
 *
 * The brief describes a parseProjectZip function; the source exposes:
 *   - validateZip(file)         — resolves with {valid, error?, manifest?}
 *   - parseZipToExportData(file) — resolves with ProjectExportData, throws on bad input
 *
 * Tests are adapted to use the actual function names.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { validateZip, parseZipToExportData } from "./importProject";

vi.mock("jszip", () => ({
  default: { loadAsync: vi.fn() },
}));

// ── Mock zip builder ───────────────────────────────────────────────────────────

type ZipEntry = string | Uint8Array;

function buildMockZip(entries: Record<string, ZipEntry>) {
  const files: Record<
    string,
    { dir: boolean; async: (enc: string) => Promise<unknown> }
  > = {};

  for (const [path, content] of Object.entries(entries)) {
    files[path] = {
      dir: false,
      async(enc: string) {
        if (enc === "string") {
          return Promise.resolve(
            typeof content === "string"
              ? content
              : new TextDecoder().decode(content as Uint8Array)
          );
        }
        if (enc === "uint8array") {
          return Promise.resolve(
            typeof content === "string"
              ? new TextEncoder().encode(content)
              : content
          );
        }
        if (enc === "base64") {
          const str =
            typeof content === "string"
              ? content
              : String.fromCharCode(...(content as Uint8Array));
          return Promise.resolve(btoa(str));
        }
        return Promise.resolve(content);
      },
    };
  }

  return {
    files,
    file: (path: string) => files[path] ?? null,
    forEach(cb: (path: string, entry: unknown) => void) {
      for (const [path, entry] of Object.entries(files)) {
        cb(path, entry);
      }
    },
  };
}

// ── Fixtures ──────────────────────────────────────────────────────────────────

const manifestContent = JSON.stringify({
  version: "1.0",
  app: "ReefScope",
  exported_at: "2026-01-01T00:00:00Z",
  root_project: "TestProject",
  totals: { images: 1, segmentations: 0, reports: 0, projects: 1 },
});

const projectContent = JSON.stringify({
  id: "proj-1",
  name: "TestProject",
  parent_id: null,
  location: null,
  ph: null,
  temperature: null,
  date_range: null,
  health_scoring_enabled: false,
  weights: null,
  image_count: 1,
  created_at: "2026-01-01T00:00:00Z",
  updated_at: "2026-01-01T00:00:00Z",
});

const metaContent = JSON.stringify({
  id: "img-1",
  filename: "photo.jpg",
  size: 100,
  dimensions: { width: 10, height: 10 },
  metadata_json: null,
  uploaded_at: "2026-01-01T00:00:00Z",
});

// "fake" as bytes: [102, 97, 107, 101] → base64 "ZmFrZQ=="
const imageBytes = new Uint8Array([102, 97, 107, 101]);

const ROOT = "TestProject_export/";

const validZipEntries = {
  [`${ROOT}manifest.json`]: manifestContent,
  [`${ROOT}project.json`]: projectContent,
  [`${ROOT}images/photo.meta.json`]: metaContent,
  [`${ROOT}images/photo.jpg`]: imageBytes,
};

describe("importProject", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("FNT-0111: parseProjectZip with valid zip (manifest + 1 image) resolves with object containing manifest field (using validateZip)", async () => {
    const JSZipModule = await import("jszip");
    const JSZip = JSZipModule.default as { loadAsync: ReturnType<typeof vi.fn> };
    JSZip.loadAsync.mockResolvedValueOnce(buildMockZip(validZipEntries));

    const result = await validateZip(new File(["zip"], "export.zip"));
    expect(result.valid).toBe(true);
    expect(result.manifest).toBeDefined();
  });

  it("FNT-0112: manifest field contains name (root_project) from the JSON in manifest.json", async () => {
    const JSZipModule = await import("jszip");
    const JSZip = JSZipModule.default as { loadAsync: ReturnType<typeof vi.fn> };
    JSZip.loadAsync.mockResolvedValueOnce(buildMockZip(validZipEntries));

    const result = await validateZip(new File(["zip"], "export.zip"));
    expect(result.manifest?.root_project).toBe("TestProject");
    expect(result.manifest?.version).toBe("1.0");
    expect(result.manifest?.app).toBe("ReefScope");
  });

  it("FNT-0113: resolved images array has length equal to number of image files in zip (using parseZipToExportData)", async () => {
    const JSZipModule = await import("jszip");
    const JSZip = JSZipModule.default as { loadAsync: ReturnType<typeof vi.fn> };
    JSZip.loadAsync.mockResolvedValueOnce(buildMockZip(validZipEntries));

    const data = await parseZipToExportData(new File(["zip"], "export.zip"));
    expect(data.root.images).toHaveLength(1);
  });

  it("FNT-0114: each image entry has filename (string) and image_base64 (string) fields", async () => {
    const JSZipModule = await import("jszip");
    const JSZip = JSZipModule.default as { loadAsync: ReturnType<typeof vi.fn> };
    JSZip.loadAsync.mockResolvedValueOnce(buildMockZip(validZipEntries));

    const data = await parseZipToExportData(new File(["zip"], "export.zip"));
    const img = data.root.images[0];
    expect(typeof img.filename).toBe("string");
    expect(typeof img.image_base64).toBe("string");
    expect(img.filename).toBe("photo.jpg");
  });

  it("FNT-0115: zip with no manifest.json entry resolves with error shape {valid:false} (validateZip never throws)", async () => {
    const JSZipModule = await import("jszip");
    const JSZip = JSZipModule.default as { loadAsync: ReturnType<typeof vi.fn> };
    // ZIP has project.json but no manifest.json
    JSZip.loadAsync.mockResolvedValueOnce(
      buildMockZip({
        "export/project.json": projectContent,
        "export/images/photo.jpg": imageBytes,
      })
    );

    const result = await validateZip(new File(["zip"], "bad.zip"));
    expect(result.valid).toBe(false);
    expect(result.error).toMatch(/manifest/i);
  });

  it("FNT-0116: zip with only manifest.json and project.json (no image files) resolves with images=[]", async () => {
    const JSZipModule = await import("jszip");
    const JSZip = JSZipModule.default as { loadAsync: ReturnType<typeof vi.fn> };
    JSZip.loadAsync.mockResolvedValueOnce(
      buildMockZip({
        [`${ROOT}manifest.json`]: manifestContent,
        [`${ROOT}project.json`]: projectContent,
      })
    );

    const data = await parseZipToExportData(new File(["zip"], "noimg.zip"));
    expect(data.root.images).toEqual([]);
  });

  it("FNT-0117: passing a non-zip Blob (loadAsync rejects) — validateZip resolves with {valid:false}; parseZipToExportData rejects", async () => {
    const JSZipModule = await import("jszip");
    const JSZip = JSZipModule.default as { loadAsync: ReturnType<typeof vi.fn> };

    // validateZip catches the error and returns a safe result
    JSZip.loadAsync.mockRejectedValueOnce(new Error("Not a ZIP"));
    const result = await validateZip(new File(["text"], "notzip.txt"));
    expect(result.valid).toBe(false);
    expect(result.error).toBeDefined();

    // parseZipToExportData lets the error propagate
    JSZip.loadAsync.mockRejectedValueOnce(new Error("Not a ZIP"));
    await expect(
      parseZipToExportData(new File(["text"], "notzip.txt"))
    ).rejects.toThrow();
  });

  it("FNT-0118: image_base64 field is the base64-encoded content of the image bytes from the zip entry", async () => {
    const JSZipModule = await import("jszip");
    const JSZip = JSZipModule.default as { loadAsync: ReturnType<typeof vi.fn> };
    JSZip.loadAsync.mockResolvedValueOnce(buildMockZip(validZipEntries));

    const data = await parseZipToExportData(new File(["zip"], "export.zip"));
    // uint8ArrayToBase64([102,97,107,101]) == btoa("fake") == "ZmFrZQ=="
    expect(data.root.images[0].image_base64).toBe("ZmFrZQ==");
  });
});
