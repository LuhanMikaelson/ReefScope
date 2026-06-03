/**
 * Tests for buildAndDownloadZip (FNT-0103 through FNT-0110).
 *
 * The source uses file-saver's saveAs() rather than the
 * URL.createObjectURL / anchor.click pattern described in the brief.
 * Tests are adapted accordingly.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { buildAndDownloadZip } from "./exportProject";
import type { ProjectExportData, ExportProjectNode } from "../types/project";

const { mockFile, mockGenerateAsync, mockFolder, mockSaveAs } = vi.hoisted(() => {
  const mockFile = vi.fn();
  const mockGenerateAsync = vi.fn().mockResolvedValue(
    new Blob(["zip content"], { type: "application/zip" })
  );
  // A folder instance needs .file() AND .folder() on it,
  // because the source nests folders: zip.folder("proj").folder("images")
  const mockFolder: { file: ReturnType<typeof vi.fn>; folder: ReturnType<typeof vi.fn> } = {
    file: mockFile,
    folder: vi.fn(),
  };
  // Make .folder() return itself so any level of nesting works
  mockFolder.folder.mockReturnValue(mockFolder);
  const mockSaveAs = vi.fn();
  return { mockFile, mockGenerateAsync, mockFolder, mockSaveAs };
});

vi.mock("jszip", () => ({
  default: vi.fn().mockImplementation(function () {
    return {
      file: mockFile,
      folder: vi.fn().mockReturnValue(mockFolder),
      generateAsync: mockGenerateAsync,
    };
  }),
}));

vi.mock("file-saver", () => ({
  saveAs: mockSaveAs,
}));

// ── Helpers ────────────────────────────────────────────────────────────────────

function makeRoot(
  images: ExportProjectNode["images"] = []
): ExportProjectNode {
  return {
    id: "proj-1",
    name: "ReefProject",
    parent_id: null,
    location: null,
    ph: null,
    temperature: null,
    date_range: null,
    health_scoring_enabled: false,
    weights: null,
    image_count: images.length,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
    images,
    segmentations: [],
    reports: [],
    children: [],
  };
}

function makeExportData(
  images: ExportProjectNode["images"] = []
): ProjectExportData {
  return {
    version: "1.0",
    app: "ReefScope",
    exported_at: "2026-01-01T00:00:00Z",
    root: makeRoot(images),
  };
}

const fakeImageB64 = btoa("fakeimage"); // "ZmFrZWltYWdl"

const sampleImage: ExportProjectNode["images"][number] = {
  id: "img-1",
  filename: "photo.jpg",
  size: 1024,
  dimensions: { width: 100, height: 100 },
  metadata_json: null,
  image_base64: fakeImageB64,
  uploaded_at: "2026-01-01T00:00:00Z",
};

// ── Tests ──────────────────────────────────────────────────────────────────────

describe("exportProject", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGenerateAsync.mockResolvedValue(
      new Blob(["zip content"], { type: "application/zip" })
    );
  });

  it("FNT-0103: buildAndDownloadZip with valid project + images array does not throw", async () => {
    await expect(
      buildAndDownloadZip(makeExportData([sampleImage]))
    ).resolves.not.toThrow();
  });

  it("FNT-0104: generateAsync is called with { type: 'blob' }; returned Blob is passed to saveAs", async () => {
    const fakeBlob = new Blob(["zip"], { type: "application/zip" });
    mockGenerateAsync.mockResolvedValue(fakeBlob);

    await buildAndDownloadZip(makeExportData([sampleImage]));

    expect(mockGenerateAsync).toHaveBeenCalledWith(
      expect.objectContaining({ type: "blob" }),
      expect.any(Function)
    );
    expect(mockSaveAs).toHaveBeenCalledWith(fakeBlob, expect.any(String));
  });

  it("FNT-0105: zip.file is called with 'manifest.json' as the first argument", async () => {
    await buildAndDownloadZip(makeExportData([sampleImage]));

    const calledNames = (mockFile.mock.calls as unknown[][]).map((c) => c[0]);
    expect(calledNames).toContain("manifest.json");
  });

  it("FNT-0106: zip.file is called with the image's filename as key (once per image binary)", async () => {
    const images = [
      sampleImage,
      { ...sampleImage, id: "img-2", filename: "reef.jpg" },
    ];
    await buildAndDownloadZip(makeExportData(images));

    const calledNames = (mockFile.mock.calls as unknown[][]).map(
      (c) => c[0]
    ) as string[];
    expect(calledNames).toContain("photo.jpg");
    expect(calledNames).toContain("reef.jpg");
  });

  it("FNT-0107: saveAs (file-saver) is called — source uses file-saver, not URL.createObjectURL + anchor.click", async () => {
    await buildAndDownloadZip(makeExportData([sampleImage]));

    expect(mockSaveAs).toHaveBeenCalledTimes(1);
    expect(mockSaveAs).toHaveBeenCalledWith(
      expect.any(Blob),
      expect.stringContaining(".zip")
    );
  });

  it("FNT-0108: empty images array — zip.file still called for manifest.json and project.json; no image binary calls", async () => {
    await buildAndDownloadZip(makeExportData([]));

    const calledNames = (mockFile.mock.calls as unknown[][]).map(
      (c) => c[0]
    ) as string[];
    expect(calledNames).toContain("manifest.json");
    expect(calledNames).toContain("project.json");

    // No .jpg image-binary calls (meta.json and project/manifest are the only files)
    const imageBinaryCalls = calledNames.filter(
      (n) =>
        !n.endsWith(".json") &&
        !n.endsWith(".meta.json")
    );
    expect(imageBinaryCalls).toHaveLength(0);
  });

  it("FNT-0109: manifest JSON passed to zip.file for 'manifest.json' contains root_project name (source does not embed project.id in manifest)", async () => {
    const data = makeExportData([sampleImage]);
    await buildAndDownloadZip(data);

    const manifestCall = (mockFile.mock.calls as unknown[][]).find(
      (c) => c[0] === "manifest.json"
    ) as [string, string] | undefined;
    expect(manifestCall).toBeDefined();

    const manifest = JSON.parse(manifestCall![1] as string);
    expect(manifest.root_project).toBe("ReefProject");
    expect(manifest.version).toBe("1.0");
  });

  it("FNT-0110: saveAs is called with the generated Blob (source uses file-saver; no URL.revokeObjectURL needed)", async () => {
    // Note: the source delegates download to saveAs() from file-saver; cleanup is
    // handled internally by file-saver, so there is no URL.revokeObjectURL call.
    const fakeBlob = new Blob(["data"], { type: "application/zip" });
    mockGenerateAsync.mockResolvedValue(fakeBlob);

    await buildAndDownloadZip(makeExportData([sampleImage]));

    expect(mockSaveAs).toHaveBeenCalledWith(fakeBlob, expect.any(String));
  });
});
