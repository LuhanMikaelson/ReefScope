/**
 * Builds a ZIP archive from a ProjectExportData tree using JSZip,
 * then triggers a browser download via file-saver.
 */

import JSZip from "jszip";
import { saveAs } from "file-saver";
import type {
  ExportProjectNode,
  ExportVideoData,
  ProjectExportData,
} from "../types/project";

interface ExportCounters {
  images: number;
  segmentations: number;
  reports: number;
  videos: number;
  projects: number;
}

/**
 * Convert a base64 string to a Uint8Array for binary ZIP entry.
 */
function base64ToUint8Array(b64: string): Uint8Array {
  const raw = atob(b64);
  const arr = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) {
    arr[i] = raw.charCodeAt(i);
  }
  return arr;
}

/**
 * Sanitise a name for use as a folder/file name.
 */
function safeName(name: string): string {
  return name.replace(/[<>:"/\\|?*]+/g, "_").trim() || "unnamed";
}

/**
 * Ensure unique filenames within a folder by appending a counter.
 */
function uniqueName(existing: Set<string>, desired: string): string {
  if (!existing.has(desired)) {
    existing.add(desired);
    return desired;
  }
  const dot = desired.lastIndexOf(".");
  const stem = dot > 0 ? desired.slice(0, dot) : desired;
  const ext = dot > 0 ? desired.slice(dot) : "";
  let counter = 2;
  let candidate = `${stem}_${counter}${ext}`;
  while (existing.has(candidate)) {
    counter++;
    candidate = `${stem}_${counter}${ext}`;
  }
  existing.add(candidate);
  return candidate;
}

/**
 * Recursively add a project node to a JSZip folder.
 */
function addProjectToZip(
  folder: JSZip,
  node: ExportProjectNode,
  counters: ExportCounters
) {
  counters.projects++;

  // project.json — metadata only (no images/segs/reports/children)
  const { images, segmentations, reports, children, ...metadata } = node;
  folder.file("project.json", JSON.stringify(metadata, null, 2));

  // images/
  if (images.length > 0) {
    const imgFolder = folder.folder("images")!;
    const usedNames = new Set<string>();
    for (const img of images) {
      const fname = uniqueName(usedNames, safeName(img.filename));
      imgFolder.file(fname, base64ToUint8Array(img.image_base64));
      counters.images++;

      // Sidecar metadata
      const stem = fname.lastIndexOf(".") > 0
        ? fname.slice(0, fname.lastIndexOf("."))
        : fname;
      const metaFile = `${stem}.meta.json`;
      const { image_base64: _b64, ...imgMeta } = img;
      imgFolder.file(metaFile, JSON.stringify(imgMeta, null, 2));
    }
  }

  // segmentations/
  if (segmentations.length > 0) {
    const segFolder = folder.folder("segmentations")!;
    for (const seg of segmentations) {
      segFolder.file(
        `${seg.image_id}.json`,
        JSON.stringify(seg, null, 2)
      );
      counters.segmentations++;
    }
  }

  // reports/
  if (reports.length > 0) {
    const rptFolder = folder.folder("reports")!;
    for (const rpt of reports) {
      const prefix = rpt.id.slice(0, 8);
      rptFolder.file(
        `${rpt.report_type}_${prefix}.json`,
        JSON.stringify(rpt, null, 2)
      );
      counters.reports++;
    }
  }

  // videos/
  if (node.videos && node.videos.length > 0) {
    const vidFolder = folder.folder("videos")!;
    const usedVidNames = new Set<string>();
    for (const vid of node.videos as ExportVideoData[]) {
      const fname = uniqueName(usedVidNames, safeName(vid.filename));
      vidFolder.file(fname, base64ToUint8Array(vid.video_base64));
      counters.videos++;

      const stem = fname.lastIndexOf(".") > 0
        ? fname.slice(0, fname.lastIndexOf("."))
        : fname;

      if (vid.output_base64) {
        vidFolder.file(`${stem}.output.mp4`, base64ToUint8Array(vid.output_base64));
      }

      const { video_base64: _b64, output_base64: _ob64, ...vidMeta } = vid;
      vidFolder.file(`${stem}.meta.json`, JSON.stringify(vidMeta, null, 2));
    }
  }

  // subprojects/
  if (children.length > 0) {
    const subFolder = folder.folder("subprojects")!;
    const usedNames = new Set<string>();
    for (const child of children) {
      const childName = uniqueName(usedNames, safeName(child.name));
      const childFolder = subFolder.folder(childName)!;
      addProjectToZip(childFolder, child, counters);
    }
  }
}

/**
 * Build a ZIP from export data and trigger a browser download.
 *
 * @param data - The full project export from the backend.
 * @param onProgress - Optional callback with progress 0–100.
 * @param filename - Optional custom filename (without extension). Defaults to ProjectName_export_YYYYMMDD.
 */
export async function buildAndDownloadZip(
  data: ProjectExportData,
  onProgress?: (pct: number) => void,
  filename?: string
): Promise<void> {
  const zip = new JSZip();

  const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const defaultName = `${safeName(data.root.name)}_export_${dateStr}`;
  const rootName = filename ? safeName(filename) || defaultName : defaultName;
  const rootFolder = zip.folder(rootName)!;

  const counters: ExportCounters = {
    images: 0,
    segmentations: 0,
    reports: 0,
    videos: 0,
    projects: 0,
  };

  addProjectToZip(rootFolder, data.root, counters);

  // manifest.json at root
  rootFolder.file(
    "manifest.json",
    JSON.stringify(
      {
        version: data.version,
        app: data.app,
        exported_at: data.exported_at,
        root_project: data.root.name,
        totals: counters,
      },
      null,
      2
    )
  );

  const blob = await zip.generateAsync(
    { type: "blob", compression: "DEFLATE", compressionOptions: { level: 6 } },
    (meta) => {
      if (onProgress) {
        onProgress(Math.round(meta.percent));
      }
    }
  );

  saveAs(blob, `${rootName}.zip`);
}
