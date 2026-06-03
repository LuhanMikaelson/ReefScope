/**
 * Parses a ZIP archive produced by exportProject.ts and reconstructs
 * the ProjectExportData JSON for sending to the backend import endpoint.
 */

import JSZip from "jszip";
import type {
  ExportImageData,
  ExportProjectNode,
  ExportReportData,
  ExportSegmentationData,
  ExportVideoData,
  ImportValidationResult,
  ProjectExportData,
} from "../types/project";

/**
 * Convert a Uint8Array to a base64 string.
 */
function uint8ArrayToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunkSize = 8192;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    for (let j = 0; j < chunk.length; j++) {
      binary += String.fromCharCode(chunk[j]);
    }
  }
  return btoa(binary);
}

/**
 * Find the root folder path inside the ZIP.
 * Export creates a single top-level folder like "ProjectName_export_20260303/".
 */
function findRootFolder(zip: JSZip): string {
  const topLevelDirs = new Set<string>();
  zip.forEach((relativePath) => {
    const firstSlash = relativePath.indexOf("/");
    if (firstSlash > 0) {
      topLevelDirs.add(relativePath.slice(0, firstSlash + 1));
    }
  });

  if (topLevelDirs.size === 1) {
    return [...topLevelDirs][0];
  }

  // Fallback: no single root folder, use empty prefix
  return "";
}

/**
 * Validate a ZIP file as a valid ReefScope export.
 * Returns manifest data for the confirmation dialog without fully parsing images.
 */
export async function validateZip(
  file: File
): Promise<ImportValidationResult> {
  try {
    const zip = await JSZip.loadAsync(file);
    const rootPath = findRootFolder(zip);

    const manifestFile = zip.file(`${rootPath}manifest.json`);
    if (!manifestFile) {
      return { valid: false, error: "Invalid ZIP: missing manifest.json" };
    }

    const manifest = JSON.parse(await manifestFile.async("string"));

    if (manifest.version !== "1.0") {
      return {
        valid: false,
        error: `Unsupported export version: ${manifest.version}`,
      };
    }
    if (manifest.app !== "ReefScope") {
      return {
        valid: false,
        error: `Not a ReefScope export (app: ${manifest.app})`,
      };
    }

    // Verify project.json exists at root level
    const projectFile = zip.file(`${rootPath}project.json`);
    if (!projectFile) {
      return { valid: false, error: "Invalid ZIP: missing project.json" };
    }

    return { valid: true, manifest };
  } catch {
    return { valid: false, error: "Failed to read ZIP file" };
  }
}

/**
 * Fully parse a ZIP file into a ProjectExportData structure
 * ready to send to the backend import endpoint.
 */
export async function parseZipToExportData(
  file: File
): Promise<ProjectExportData> {
  const zip = await JSZip.loadAsync(file);
  const rootPath = findRootFolder(zip);

  // Read manifest for top-level metadata
  const manifestFile = zip.file(`${rootPath}manifest.json`);
  if (!manifestFile) {
    throw new Error("Invalid ZIP: missing manifest.json");
  }
  const manifest = JSON.parse(await manifestFile.async("string"));

  // Recursively parse the project tree
  const root = await parseProjectFolder(zip, rootPath);

  return {
    version: manifest.version,
    app: manifest.app,
    exported_at: manifest.exported_at,
    root,
  };
}

/**
 * Recursively parse a project folder from the ZIP into an ExportProjectNode.
 * Reverses the addProjectToZip function from exportProject.ts.
 */
async function parseProjectFolder(
  zip: JSZip,
  folderPath: string
): Promise<ExportProjectNode> {
  // 1. Read project.json — metadata only (no arrays)
  const projectFile = zip.file(`${folderPath}project.json`);
  if (!projectFile) {
    throw new Error(`Missing project.json in ${folderPath}`);
  }
  const metadata = JSON.parse(await projectFile.async("string"));

  // 2. Read images/ — binary files + .meta.json sidecars
  const images: ExportImageData[] = [];
  const imagesPath = `${folderPath}images/`;
  const metaFiles = Object.keys(zip.files).filter(
    (name) =>
      name.startsWith(imagesPath) &&
      name.endsWith(".meta.json") &&
      !zip.files[name].dir
  );

  for (const metaPath of metaFiles) {
    const metaFile = zip.file(metaPath);
    if (!metaFile) continue;

    const imgMeta = JSON.parse(await metaFile.async("string"));

    // Derive the image binary path from the meta path.
    // Meta file is "{stem}.meta.json", image is "{stem}.{ext}" where
    // the full original filename is "{stem}.{ext}".
    // Strip ".meta.json" to get the stem, then find the matching binary.
    const stem = metaPath.slice(0, -".meta.json".length);

    // The image file has the same stem but with its original extension.
    // Look for any file that matches the stem + extension pattern.
    const candidates = Object.keys(zip.files).filter(
      (name) =>
        name.startsWith(stem) &&
        !name.endsWith(".meta.json") &&
        !zip.files[name].dir &&
        name !== stem // must have an extension
    );

    // Pick the best match: exact stem+ext (e.g., "images/photo1.jpg")
    const imagePath = candidates.length > 0 ? candidates[0] : null;

    if (!imagePath) {
      // Fallback: try using the filename from metadata directly
      const directPath = `${imagesPath}${imgMeta.filename}`;
      const directFile = zip.file(directPath);
      if (!directFile) {
        console.warn(`Image binary not found for ${metaPath}, skipping`);
        continue;
      }
      const imageBytes = await directFile.async("uint8array");
      images.push({
        ...imgMeta,
        image_base64: uint8ArrayToBase64(imageBytes),
      });
      continue;
    }

    const imageFile = zip.file(imagePath);
    if (!imageFile) continue;

    const imageBytes = await imageFile.async("uint8array");
    images.push({
      ...imgMeta,
      image_base64: uint8ArrayToBase64(imageBytes),
    });
  }

  // 3. Read segmentations/
  const segmentations: ExportSegmentationData[] = [];
  const segsPath = `${folderPath}segmentations/`;
  const segFiles = Object.keys(zip.files).filter(
    (name) =>
      name.startsWith(segsPath) &&
      name.endsWith(".json") &&
      !zip.files[name].dir
  );
  for (const segPath of segFiles) {
    const segFile = zip.file(segPath);
    if (!segFile) continue;
    segmentations.push(JSON.parse(await segFile.async("string")));
  }

  // 4. Read reports/
  const reports: ExportReportData[] = [];
  const reportsPath = `${folderPath}reports/`;
  const reportFiles = Object.keys(zip.files).filter(
    (name) =>
      name.startsWith(reportsPath) &&
      name.endsWith(".json") &&
      !zip.files[name].dir
  );
  for (const rptPath of reportFiles) {
    const rptFile = zip.file(rptPath);
    if (!rptFile) continue;
    reports.push(JSON.parse(await rptFile.async("string")));
  }

  // 5. Read videos/ — binary files + .meta.json sidecars
  const videos: ExportVideoData[] = [];
  const videosPath = `${folderPath}videos/`;
  const videoMetaFiles = Object.keys(zip.files).filter(
    (name) =>
      name.startsWith(videosPath) &&
      name.endsWith(".meta.json") &&
      !zip.files[name].dir
  );

  for (const metaPath of videoMetaFiles) {
    const metaFile = zip.file(metaPath);
    if (!metaFile) continue;

    const vidMeta = JSON.parse(await metaFile.async("string"));
    const stem = metaPath.slice(0, -".meta.json".length);

    const candidates = Object.keys(zip.files).filter(
      (name) =>
        name.startsWith(stem) &&
        !name.endsWith(".meta.json") &&
        !zip.files[name].dir &&
        name !== stem
    );

    const videoPath = candidates.length > 0 ? candidates[0] : null;
    if (!videoPath) {
      console.warn(`Video binary not found for ${metaPath}, skipping`);
      continue;
    }

    const videoFile = zip.file(videoPath);
    if (!videoFile) continue;

    const videoBytes = await videoFile.async("uint8array");

    // Check for output (overlay) video: stored as "{stem}.output.mp4"
    const outputPath = `${stem}.output.mp4`;
    const outputFile = zip.file(outputPath);
    let output_base64: string | null = null;
    if (outputFile) {
      const outputBytes = await outputFile.async("uint8array");
      output_base64 = uint8ArrayToBase64(outputBytes);
    }

    videos.push({ ...vidMeta, video_base64: uint8ArrayToBase64(videoBytes), output_base64 });
  }

  // 6. Read subprojects/ — recurse for each child folder
  const children: ExportProjectNode[] = [];
  const subprojectsPath = `${folderPath}subprojects/`;
  const childFolderNames = new Set<string>();
  Object.keys(zip.files).forEach((name) => {
    if (name.startsWith(subprojectsPath) && name !== subprojectsPath) {
      const relative = name.slice(subprojectsPath.length);
      const firstSlash = relative.indexOf("/");
      if (firstSlash > 0) {
        childFolderNames.add(relative.slice(0, firstSlash));
      }
    }
  });

  for (const childName of childFolderNames) {
    const childPath = `${subprojectsPath}${childName}/`;
    // Only recurse if this folder has a project.json
    if (zip.file(`${childPath}project.json`)) {
      children.push(await parseProjectFolder(zip, childPath));
    }
  }

  return {
    ...metadata,
    images,
    segmentations,
    reports,
    videos,
    children,
  };
}
