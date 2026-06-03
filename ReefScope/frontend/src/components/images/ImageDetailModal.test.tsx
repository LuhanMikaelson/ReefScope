import { describe, it, expect, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithProviders } from "../../test/test-utils";
import ImageDetailModal from "./ImageDetailModal";

vi.mock("react-router-dom", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react-router-dom")>();
  return { ...actual, useNavigate: () => vi.fn() };
});

vi.mock("../../store/slices/analysisSlice", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../store/slices/analysisSlice")>();
  return {
    ...actual,
    analyzeImages: vi.fn(() => ({ type: "analysis/analyzeImages/fulfilled", payload: {} })),
    fetchProjectSegmentations: vi.fn(() => ({ type: "noop" })),
    fetchProjectHealth: vi.fn(() => ({ type: "noop" })),
  };
});

const minimalImage = {
  id: "img-1",
  project_id: "proj-1",
  filename: "reef.jpg",
  size: 1024000,
  image_base64: "",
  uploaded_at: "2024-01-01T00:00:00Z",
  dimensions: { width: 800, height: 600 },
  ph: null,
  temperature: null,
  metadata_json: null,
};

const baseProjectsState = {
  projects: [],
  totalProjects: 0,
  listLoading: false,
  currentProject: null,
  children: [],
  ancestors: [],
  images: [],
  totalImages: 0,
  detailLoading: false,
  selectedImage: null,
  imageLoading: false,
  uploading: false,
  exporting: false,
  exportProgress: 0,
  exportError: null,
  importing: false,
  importError: null,
  error: null,
};

const baseAnalysisState = {
  batchTaskId: null,
  batchStatus: null,
  batchRunning: false,
  segmentations: {},
  segmentationsLoaded: false,
  currentSegmentation: null,
  currentOverlay: null,
  segmentationLoading: false,
  projectHealth: null,
  healthLoading: false,
  error: null,
};

const openPreloadedState = {
  projects: { ...baseProjectsState, selectedImage: minimalImage, images: [minimalImage] },
  analysis: baseAnalysisState,
};

describe("ImageDetailModal", () => {
  // FNT-0082: modal is not visible when selectedImage is null
  it("FNT-0082: modal is not visible when selectedImage is null", () => {
    renderWithProviders(
      <ImageDetailModal images={[]} projectId="proj-1" />,
      { preloadedState: { projects: baseProjectsState, analysis: baseAnalysisState } }
    );
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  // FNT-0083: modal is visible when selectedImage is set in store
  it("FNT-0083: modal is visible when selectedImage is set in store", () => {
    renderWithProviders(
      <ImageDetailModal images={[minimalImage as any]} projectId="proj-1" />,
      { preloadedState: openPreloadedState }
    );
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByText("reef.jpg")).toBeInTheDocument();
  });

  // FNT-0084: close button dispatches clearSelectedImage
  it("FNT-0084: close button dispatches clearSelectedImage", async () => {
    const user = userEvent.setup();
    renderWithProviders(
      <ImageDetailModal images={[minimalImage as any]} projectId="proj-1" />,
      { preloadedState: openPreloadedState }
    );
    await user.click(screen.getByRole("button", { name: /close/i }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  // FNT-0085: Delete button shows confirmation prompt
  it("FNT-0085: Delete button shows confirmation prompt", async () => {
    const user = userEvent.setup();
    renderWithProviders(
      <ImageDetailModal images={[minimalImage as any]} projectId="proj-1" />,
      { preloadedState: openPreloadedState }
    );
    await user.click(screen.getByRole("button", { name: /delete/i }));
    expect(screen.getByText(/Permanently delete this image/i)).toBeInTheDocument();
    expect(screen.getByText("Confirm Delete")).toBeInTheDocument();
  });

  // FNT-0086: shows size and dimensions in metadata panel
  it("FNT-0086: shows size and dimensions in metadata panel", () => {
    renderWithProviders(
      <ImageDetailModal images={[minimalImage as any]} projectId="proj-1" />,
      { preloadedState: openPreloadedState }
    );
    expect(screen.getByText(/Size:/)).toBeInTheDocument();
    expect(screen.getByText(/Dimensions:/)).toBeInTheDocument();
  });
});
