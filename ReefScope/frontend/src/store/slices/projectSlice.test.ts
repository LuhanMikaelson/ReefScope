/**
 * Redux slice tests for projectSlice — reducers and extra-reducer transitions.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { configureStore } from "@reduxjs/toolkit";
import projectReducer, {
  clearError,
  clearSelectedImage,
  clearDetail,
  clearExportError,
  clearImportError,
  fetchProjects,
  createProject,
  deleteProject,
  uploadImages,
  fetchImageDetail,
  deleteImage,
  uploadProjectThumbnail,
  applyMetadataToSamples,
} from "./projectSlice";

// Mock APIs
vi.mock("../../api/projectApi", () => ({
  listProjects: vi.fn(),
  getProject: vi.fn(),
  getProjectChildren: vi.fn(),
  getAncestors: vi.fn(),
  createProject: vi.fn(),
  updateProject: vi.fn(),
  deleteProject: vi.fn(),
  exportProject: vi.fn(),
  importProject: vi.fn(),
  uploadProjectThumbnail: vi.fn(),
  applyMetadataToSamples: vi.fn(),
}));

vi.mock("../../api/imageApi", () => ({
  listImages: vi.fn(),
  getImage: vi.fn(),
  uploadImages: vi.fn(),
  deleteImage: vi.fn(),
}));

vi.mock("../../utils/exportProject", () => ({
  buildAndDownloadZip: vi.fn(),
}));

function createStore(preloadedState?: Record<string, unknown>) {
  return configureStore({
    reducer: { projects: projectReducer },
    preloadedState,
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware({ serializableCheck: false }),
  });
}

describe("projectSlice", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("initial state", () => {
    it("has correct defaults", () => {
      const store = createStore();
      const state = store.getState().projects;
      expect(state.projects).toEqual([]);
      expect(state.totalProjects).toBe(0);
      expect(state.listLoading).toBe(false);
      expect(state.currentProject).toBeNull();
      expect(state.error).toBeNull();
    });
  });

  describe("clearError reducer", () => {
    it("clears error state", () => {
      const store = createStore({
        projects: {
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
          error: "some error",
        },
      });
      store.dispatch(clearError());
      expect(store.getState().projects.error).toBeNull();
    });
  });

  describe("clearSelectedImage reducer", () => {
    it("sets selectedImage to null", () => {
      const store = createStore({
        projects: {
          projects: [],
          totalProjects: 0,
          listLoading: false,
          currentProject: null,
          children: [],
          ancestors: [],
          images: [],
          totalImages: 0,
          detailLoading: false,
          selectedImage: { id: "img-1" },
          imageLoading: false,
          uploading: false,
          exporting: false,
          exportProgress: 0,
          exportError: null,
          importing: false,
          importError: null,
          error: null,
        },
      });
      store.dispatch(clearSelectedImage());
      expect(store.getState().projects.selectedImage).toBeNull();
    });
  });

  describe("clearDetail reducer", () => {
    it("clears project detail state", () => {
      const store = createStore({
        projects: {
          projects: [],
          totalProjects: 0,
          listLoading: false,
          currentProject: { id: "p1", name: "Test" },
          children: [{ id: "c1" }],
          ancestors: [{ id: "a1" }],
          images: [{ id: "i1" }],
          totalImages: 5,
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
        },
      });
      store.dispatch(clearDetail());
      const state = store.getState().projects;
      expect(state.currentProject).toBeNull();
      expect(state.children).toEqual([]);
      expect(state.ancestors).toEqual([]);
      expect(state.images).toEqual([]);
      expect(state.totalImages).toBe(0);
    });
  });

  describe("clearExportError reducer", () => {
    it("clears export error", () => {
      const store = createStore({
        projects: {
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
          exportError: "export failed",
          importing: false,
          importError: null,
          error: null,
        },
      });
      store.dispatch(clearExportError());
      expect(store.getState().projects.exportError).toBeNull();
    });
  });

  describe("clearImportError reducer", () => {
    it("clears import error", () => {
      const store = createStore({
        projects: {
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
          importError: "import failed",
          error: null,
        },
      });
      store.dispatch(clearImportError());
      expect(store.getState().projects.importError).toBeNull();
    });
  });

  describe("fetchProjects thunk", () => {
    it("sets projects on fulfilled", async () => {
      const { listProjects } = await import("../../api/projectApi");
      (listProjects as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
        projects: [
          { id: "p1", name: "Reef A", image_count: 5 },
          { id: "p2", name: "Reef B", image_count: 3 },
        ],
        total: 2,
      });

      const store = createStore();
      await store.dispatch(fetchProjects(undefined));

      const state = store.getState().projects;
      expect(state.projects).toHaveLength(2);
      expect(state.totalProjects).toBe(2);
      expect(state.listLoading).toBe(false);
    });

    it("sets error on rejected", async () => {
      const { listProjects } = await import("../../api/projectApi");
      (listProjects as ReturnType<typeof vi.fn>).mockRejectedValueOnce(
        new Error("Network error")
      );

      const store = createStore();
      await store.dispatch(fetchProjects(undefined));

      const state = store.getState().projects;
      expect(state.error).toBe("Network error");
      expect(state.listLoading).toBe(false);
    });
  });

  describe("createProject thunk", () => {
    it("prepends top-level project to list", async () => {
      const { createProject: apiCreate } = await import(
        "../../api/projectApi"
      );
      (apiCreate as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
        id: "p-new",
        name: "New Reef",
        parent_id: null,
        image_count: 0,
      });

      const store = createStore();
      await store.dispatch(createProject({ name: "New Reef" }));

      const state = store.getState().projects;
      expect(state.projects[0].id).toBe("p-new");
      expect(state.totalProjects).toBe(1);
    });

    it("prepends subproject to children list", async () => {
      const { createProject: apiCreate } = await import(
        "../../api/projectApi"
      );
      (apiCreate as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
        id: "sub-new",
        name: "Sub Reef",
        parent_id: "p-parent",
        image_count: 0,
      });

      const store = createStore();
      await store.dispatch(
        createProject({ name: "Sub Reef", parent_id: "p-parent" })
      );

      const state = store.getState().projects;
      expect(state.children[0].id).toBe("sub-new");
      // Top-level list unchanged
      expect(state.totalProjects).toBe(0);
    });
  });

  describe("deleteProject thunk", () => {
    it("removes project from list", async () => {
      const { deleteProject: apiDelete } = await import(
        "../../api/projectApi"
      );
      (apiDelete as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
        deleted_projects: 1,
        deleted_images: 0,
      });

      const store = createStore({
        projects: {
          projects: [
            { id: "p1", name: "A" },
            { id: "p2", name: "B" },
          ],
          totalProjects: 2,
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
        },
      });

      await store.dispatch(deleteProject("p1"));

      const state = store.getState().projects;
      expect(state.projects).toHaveLength(1);
      expect(state.projects[0].id).toBe("p2");
    });
  });

  describe("deleteImage thunk", () => {
    it("removes image from list and updates counts", async () => {
      const { deleteImage: apiDeleteImg } = await import(
        "../../api/imageApi"
      );
      (apiDeleteImg as ReturnType<typeof vi.fn>).mockResolvedValueOnce(
        undefined
      );

      const store = createStore({
        projects: {
          projects: [],
          totalProjects: 0,
          listLoading: false,
          currentProject: { id: "proj-1", name: "Test", image_count: 2 },
          children: [],
          ancestors: [],
          images: [
            { id: "img-1", filename: "a.jpg" },
            { id: "img-2", filename: "b.jpg" },
          ],
          totalImages: 2,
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
        },
      });

      await store.dispatch(
        deleteImage({ imageId: "img-1", projectId: "proj-1" })
      );

      const state = store.getState().projects;
      expect(state.images).toHaveLength(1);
      expect(state.images[0].id).toBe("img-2");
      expect(state.totalImages).toBe(1);
      expect(state.currentProject?.image_count).toBe(1);
      expect(state.selectedImage).toBeNull();
    });
  });

  describe("uploadProjectThumbnail thunk", () => {
    it("updates currentProject and projects list on fulfilled", async () => {
      const { uploadProjectThumbnail: apiUploadThumb } = await import(
        "../../api/projectApi"
      );
      (apiUploadThumb as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
        id: "p1",
        name: "Reef A",
        image_count: 5,
        cover_thumbnail: "base64thumbdata",
      });

      const store = createStore({
        projects: {
          projects: [
            { id: "p1", name: "Reef A", image_count: 5, cover_thumbnail: null },
          ],
          totalProjects: 1,
          listLoading: false,
          currentProject: { id: "p1", name: "Reef A", image_count: 5, cover_thumbnail: null },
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
        },
      });

      await store.dispatch(
        uploadProjectThumbnail({ projectId: "p1", file: new File([""], "cover.jpg") })
      );

      const state = store.getState().projects;
      expect(state.currentProject?.cover_thumbnail).toBe("base64thumbdata");
      expect(state.projects[0].cover_thumbnail).toBe("base64thumbdata");
    });

    it("sets error on rejected", async () => {
      const { uploadProjectThumbnail: apiUploadThumb } = await import(
        "../../api/projectApi"
      );
      (apiUploadThumb as ReturnType<typeof vi.fn>).mockRejectedValueOnce(
        new Error("Thumbnail upload failed")
      );

      const store = createStore();
      await store.dispatch(
        uploadProjectThumbnail({ projectId: "p1", file: new File([""], "cover.jpg") })
      );

      const state = store.getState().projects;
      expect(state.error).toBe("Thumbnail upload failed");
    });
  });

  describe("applyMetadataToSamples thunk", () => {
    it("updates images list on fulfilled", async () => {
      const { applyMetadataToSamples: apiApply } = await import(
        "../../api/projectApi"
      );
      (apiApply as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
        updated_count: 2,
      });

      const { listImages } = await import("../../api/imageApi");
      (listImages as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
        images: [
          { id: "img-1", filename: "a.jpg", ph: 8.1, temperature: 26.5 },
          { id: "img-2", filename: "b.jpg", ph: 8.1, temperature: 26.5 },
        ],
        total: 2,
      });

      const store = createStore({
        projects: {
          projects: [],
          totalProjects: 0,
          listLoading: false,
          currentProject: { id: "p1", name: "Test", image_count: 2 },
          children: [],
          ancestors: [],
          images: [
            { id: "img-1", filename: "a.jpg", ph: null, temperature: null },
            { id: "img-2", filename: "b.jpg", ph: null, temperature: null },
          ],
          totalImages: 2,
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
        },
      });

      await store.dispatch(
        applyMetadataToSamples({
          projectId: "p1",
          options: { apply_ph: true, apply_temperature: true, include_children: false },
        })
      );

      const state = store.getState().projects;
      expect(state.images).toHaveLength(2);
      expect(state.images[0].ph).toBe(8.1);
      expect(state.images[0].temperature).toBe(26.5);
      expect(state.totalImages).toBe(2);
    });

    it("sets error on rejected", async () => {
      const { applyMetadataToSamples: apiApply } = await import(
        "../../api/projectApi"
      );
      (apiApply as ReturnType<typeof vi.fn>).mockRejectedValueOnce(
        new Error("Failed to apply metadata")
      );

      const store = createStore();
      await store.dispatch(
        applyMetadataToSamples({
          projectId: "p1",
          options: { apply_ph: true, apply_temperature: false, include_children: false },
        })
      );

      const state = store.getState().projects;
      expect(state.error).toBe("Failed to apply metadata");
    });
  });
});
