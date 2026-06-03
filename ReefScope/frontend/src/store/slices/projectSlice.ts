import { createAsyncThunk, createSlice, type PayloadAction } from "@reduxjs/toolkit";
import * as projectApi from "../../api/projectApi";
import * as imageApi from "../../api/imageApi";
import { buildAndDownloadZip } from "../../utils/exportProject";
import type {
  ApplyMetadataRequest,
  ImageDetail,
  ImageListItem,
  Project,
  ProjectAncestor,
  ProjectCreate,
  ProjectImportResponse,
  ProjectUpdate,
} from "../../types/project";

interface ProjectState {
  projects: Project[];
  totalProjects: number;
  listLoading: boolean;

  currentProject: Project | null;
  children: Project[];
  ancestors: ProjectAncestor[];
  images: ImageListItem[];
  totalImages: number;
  detailLoading: boolean;

  selectedImage: ImageDetail | null;
  imageLoading: boolean;

  uploading: boolean;
  exporting: boolean;
  exportProgress: number;
  exportError: string | null;
  importing: boolean;
  importError: string | null;
  error: string | null;
}

const initialState: ProjectState = {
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

export const fetchProjects = createAsyncThunk(
  "projects/fetchProjects",
  async (parentId: string | undefined) => {
    return await projectApi.listProjects(parentId);
  }
);

export const fetchProjectDetail = createAsyncThunk(
  "projects/fetchProjectDetail",
  async (projectId: string) => {
    const [project, childrenRes, ancestors, imagesRes] = await Promise.all([
      projectApi.getProject(projectId),
      projectApi.getProjectChildren(projectId),
      projectApi.getAncestors(projectId),
      imageApi.listImages(projectId),
    ]);
    return {
      project,
      children: childrenRes.projects,
      ancestors,
      images: imagesRes.images,
      totalImages: imagesRes.total,
    };
  }
);

export const createProject = createAsyncThunk(
  "projects/createProject",
  async (data: ProjectCreate) => {
    return await projectApi.createProject(data);
  }
);

export const updateProject = createAsyncThunk(
  "projects/updateProject",
  async ({ id, data }: { id: string; data: ProjectUpdate }) => {
    return await projectApi.updateProject(id, data);
  }
);

export const deleteProject = createAsyncThunk(
  "projects/deleteProject",
  async (id: string) => {
    const summary = await projectApi.deleteProject(id);
    return { id, summary };
  }
);

export const uploadImages = createAsyncThunk(
  "projects/uploadImages",
  async ({ projectId, files }: { projectId: string; files: File[] }) => {
    await imageApi.uploadImages(projectId, files);
    // Return refreshed image list
    return await imageApi.listImages(projectId);
  }
);

export const fetchImageDetail = createAsyncThunk(
  "projects/fetchImageDetail",
  async (imageId: string) => {
    return await imageApi.getImage(imageId);
  }
);

export const updateImageMeta = createAsyncThunk(
  "projects/updateImageMeta",
  async ({
    imageId,
    projectId,
    ph,
    temperature,
  }: {
    imageId: string;
    projectId: string;
    ph: number | null;
    temperature: number | null;
  }) => {
    const updated = await imageApi.updateImageMetadata(imageId, { ph, temperature });
    // Also refresh image list so table reflects changes
    const imagesRes = await imageApi.listImages(projectId);
    return { updated, images: imagesRes.images, totalImages: imagesRes.total };
  }
);

export const deleteImage = createAsyncThunk(
  "projects/deleteImage",
  async ({ imageId, projectId }: { imageId: string; projectId: string }) => {
    await imageApi.deleteImage(imageId);
    return { imageId, projectId };
  }
);

export const exportProjectZip = createAsyncThunk(
  "projects/exportProject",
  async ({
    projectId,
    filename,
    includeSubprojectIds,
    onProgress,
  }: {
    projectId: string;
    filename?: string;
    includeSubprojectIds?: string[];
    onProgress?: (pct: number) => void;
  }) => {
    const data = await projectApi.exportProject(projectId, includeSubprojectIds);
    await buildAndDownloadZip(data, onProgress, filename);
  }
);

export const uploadProjectThumbnail = createAsyncThunk(
  "projects/uploadThumbnail",
  async ({ projectId, file }: { projectId: string; file: File }) => {
    return await projectApi.uploadProjectThumbnail(projectId, file);
  }
);

export const applyMetadataToSamples = createAsyncThunk(
  "projects/applyMetadata",
  async ({
    projectId,
    options,
  }: {
    projectId: string;
    options: ApplyMetadataRequest;
  }) => {
    const result = await projectApi.applyMetadataToSamples(projectId, options);
    // Re-fetch images to get updated ph/temperature
    const imagesRes = await imageApi.listImages(projectId);
    return { ...result, images: imagesRes.images, totalImages: imagesRes.total };
  }
);

export const importProjectZip = createAsyncThunk(
  "projects/importProject",
  async (
    {
      file,
      parentId,
      onProgress,
    }: {
      file: File;
      parentId?: string;
      onProgress?: (phase: string) => void;
    },
    { dispatch }
  ): Promise<ProjectImportResponse> => {
    // Phase 1: Parse ZIP
    onProgress?.("parsing");
    const { parseZipToExportData } = await import("../../utils/importProject");
    const exportData = await parseZipToExportData(file);

    // Phase 2: Send to backend
    onProgress?.("uploading");
    const result = await projectApi.importProject(exportData, parentId);

    // Phase 3: Refresh project list
    dispatch(fetchProjects(undefined));

    return result;
  }
);

const projectSlice = createSlice({
  name: "projects",
  initialState,
  reducers: {
    clearError(state) {
      state.error = null;
    },
    syncAnalyzedCount(state, action: PayloadAction<{ projectId: string; count: number }>) {
      const { projectId, count } = action.payload;
      if (state.currentProject?.id === projectId) {
        state.currentProject.analyzed_count = count;
      }
      const idx = state.projects.findIndex((p) => p.id === projectId);
      if (idx >= 0) state.projects[idx].analyzed_count = count;
      const cidx = state.children.findIndex((p) => p.id === projectId);
      if (cidx >= 0) state.children[cidx].analyzed_count = count;
    },
    clearSelectedImage(state) {
      state.selectedImage = null;
    },
    clearDetail(state) {
      state.currentProject = null;
      state.children = [];
      state.ancestors = [];
      state.images = [];
      state.totalImages = 0;
    },
    clearExportError(state) {
      state.exportError = null;
    },
    clearImportError(state) {
      state.importError = null;
    },
  },
  extraReducers: (builder) => {
    // fetchProjects
    builder
      .addCase(fetchProjects.pending, (state) => {
        state.listLoading = true;
        state.error = null;
      })
      .addCase(fetchProjects.fulfilled, (state, action) => {
        state.listLoading = false;
        state.projects = action.payload.projects;
        state.totalProjects = action.payload.total;
      })
      .addCase(fetchProjects.rejected, (state, action) => {
        state.listLoading = false;
        state.error = action.error.message ?? "Failed to load projects";
      });

    // fetchProjectDetail
    builder
      .addCase(fetchProjectDetail.pending, (state) => {
        state.detailLoading = true;
        state.error = null;
      })
      .addCase(fetchProjectDetail.fulfilled, (state, action) => {
        state.detailLoading = false;
        state.currentProject = action.payload.project;
        // Derive cover_thumbnail from the oldest image if backend returned none
        if (!state.currentProject.cover_thumbnail && action.payload.images.length > 0) {
          state.currentProject.cover_thumbnail =
            action.payload.images[action.payload.images.length - 1].thumbnail_base64;
        }
        // Sync live counts and thumbnail to state.projects so ProjectCard on ProjectsPage updates.
        // Use totalImages (from the actual listImages fetch) rather than currentProject.image_count
        // (a stored DB counter that can drift) so the card always reflects the real image count.
        {
          const imageCount = action.payload.totalImages;
          const idx = state.projects.findIndex((p) => p.id === state.currentProject!.id);
          if (idx >= 0) {
            state.projects[idx].analyzed_count = state.currentProject.analyzed_count;
            state.projects[idx].image_count = imageCount;
            if (state.currentProject.cover_thumbnail) {
              state.projects[idx].cover_thumbnail = state.currentProject.cover_thumbnail;
            }
          }
          const cidx = state.children.findIndex((p) => p.id === state.currentProject!.id);
          if (cidx >= 0) {
            state.children[cidx].analyzed_count = state.currentProject.analyzed_count;
            state.children[cidx].image_count = imageCount;
            if (state.currentProject.cover_thumbnail) {
              state.children[cidx].cover_thumbnail = state.currentProject.cover_thumbnail;
            }
          }
        }
        state.children = action.payload.children;
        state.ancestors = action.payload.ancestors;
        state.images = action.payload.images;
        state.totalImages = action.payload.totalImages;
      })
      .addCase(fetchProjectDetail.rejected, (state, action) => {
        state.detailLoading = false;
        state.error = action.error.message ?? "Failed to load project";
      });

    // createProject
    builder
      .addCase(createProject.pending, (state) => {
        state.error = null;
      })
      .addCase(createProject.fulfilled, (state, action) => {
        // If it's a top-level project and we're viewing top-level list, prepend
        if (!action.payload.parent_id) {
          state.projects.unshift(action.payload);
          state.totalProjects += 1;
        } else {
          // It's a subproject, prepend to children
          state.children.unshift(action.payload);
        }
      })
      .addCase(createProject.rejected, (state, action) => {
        state.error = action.error.message ?? "Failed to create project";
      });

    // updateProject
    builder
      .addCase(updateProject.fulfilled, (state, action) => {
        // Preserve cover_thumbnail — update response never includes it from the backend
        const prevCurrentThumb = state.currentProject?.cover_thumbnail ?? null;
        state.currentProject = action.payload;
        if (!state.currentProject.cover_thumbnail) state.currentProject.cover_thumbnail = prevCurrentThumb;

        const idx = state.projects.findIndex((p) => p.id === action.payload.id);
        if (idx >= 0) {
          const prevProjThumb = state.projects[idx].cover_thumbnail;
          state.projects[idx] = action.payload;
          if (!state.projects[idx].cover_thumbnail) state.projects[idx].cover_thumbnail = prevProjThumb;
        }
        const cidx = state.children.findIndex((p) => p.id === action.payload.id);
        if (cidx >= 0) {
          const prevChildThumb = state.children[cidx].cover_thumbnail;
          state.children[cidx] = action.payload;
          if (!state.children[cidx].cover_thumbnail) state.children[cidx].cover_thumbnail = prevChildThumb;
        }
      })
      .addCase(updateProject.rejected, (state, action) => {
        state.error = action.error.message ?? "Failed to update project";
      });

    // deleteProject
    builder
      .addCase(deleteProject.fulfilled, (state, action) => {
        state.projects = state.projects.filter(
          (p) => p.id !== action.payload.id
        );
        state.children = state.children.filter(
          (p) => p.id !== action.payload.id
        );
        state.totalProjects = state.projects.length;
      })
      .addCase(deleteProject.rejected, (state, action) => {
        state.error = action.error.message ?? "Failed to delete project";
      });

    // uploadImages
    builder
      .addCase(uploadImages.pending, (state) => {
        state.uploading = true;
        state.error = null;
      })
      .addCase(uploadImages.fulfilled, (state, action) => {
        state.uploading = false;
        state.images = action.payload.images;
        state.totalImages = action.payload.total;
        if (state.currentProject) {
          state.currentProject.image_count = action.payload.total;
          const idx = state.projects.findIndex((p) => p.id === state.currentProject!.id);
          if (idx >= 0) {
            // Always sync image_count to the list entry
            state.projects[idx].image_count = action.payload.total;
            // Set cover thumbnail from first uploaded image if none exists yet
            if (!state.currentProject.cover_thumbnail && action.payload.images.length > 0) {
              const thumbnail = action.payload.images[action.payload.images.length - 1].thumbnail_base64;
              state.currentProject.cover_thumbnail = thumbnail;
              state.projects[idx].cover_thumbnail = thumbnail;
            }
          }
          // Also sync to children array (when current project is a subproject)
          const cidx = state.children.findIndex((p) => p.id === state.currentProject!.id);
          if (cidx >= 0) {
            state.children[cidx].image_count = action.payload.total;
            if (!state.currentProject.cover_thumbnail && action.payload.images.length > 0) {
              const thumbnail = action.payload.images[action.payload.images.length - 1].thumbnail_base64;
              state.currentProject.cover_thumbnail = thumbnail;
              state.children[cidx].cover_thumbnail = thumbnail;
            }
          }
        }
      })
      .addCase(uploadImages.rejected, (state, action) => {
        state.uploading = false;
        state.error = action.error.message ?? "Failed to upload images";
      });

    // fetchImageDetail
    builder
      .addCase(fetchImageDetail.pending, (state) => {
        state.imageLoading = true;
      })
      .addCase(fetchImageDetail.fulfilled, (state, action) => {
        state.imageLoading = false;
        state.selectedImage = action.payload;
      })
      .addCase(fetchImageDetail.rejected, (state, action) => {
        state.imageLoading = false;
        state.error = action.error.message ?? "Failed to load image";
      });

    // updateImageMeta
    builder
      .addCase(updateImageMeta.fulfilled, (state, action) => {
        state.selectedImage = action.payload.updated;
        state.images = action.payload.images;
        state.totalImages = action.payload.totalImages;
      })
      .addCase(updateImageMeta.rejected, (state, action) => {
        state.error = action.error.message ?? "Failed to update image";
      });

    // deleteImage
    builder
      .addCase(deleteImage.fulfilled, (state, action) => {
        state.images = state.images.filter(
          (i) => i.id !== action.payload.imageId
        );
        state.totalImages = state.images.length;
        state.selectedImage = null;
        if (state.currentProject) {
          state.currentProject.image_count = state.images.length;
          // Keep the projects list in sync so ProjectCard shows the correct count
          const idx = state.projects.findIndex((p) => p.id === state.currentProject!.id);
          if (idx >= 0) state.projects[idx].image_count = state.images.length;
          // Also sync to children array (when current project is a subproject)
          const cidx = state.children.findIndex((p) => p.id === state.currentProject!.id);
          if (cidx >= 0) state.children[cidx].image_count = state.images.length;
        }
      })
      .addCase(deleteImage.rejected, (state, action) => {
        state.error = action.error.message ?? "Failed to delete image";
      });

    // exportProjectZip
    builder
      .addCase(exportProjectZip.pending, (state) => {
        state.exporting = true;
        state.exportProgress = 0;
        state.exportError = null;
      })
      .addCase(exportProjectZip.fulfilled, (state) => {
        state.exporting = false;
        state.exportProgress = 100;
      })
      .addCase(exportProjectZip.rejected, (state, action) => {
        state.exporting = false;
        state.exportError = action.error.message ?? "Export failed";
      });

    // importProjectZip
    builder
      .addCase(importProjectZip.pending, (state) => {
        state.importing = true;
        state.importError = null;
      })
      .addCase(importProjectZip.fulfilled, (state) => {
        state.importing = false;
      })
      .addCase(importProjectZip.rejected, (state, action) => {
        state.importing = false;
        state.importError = action.error.message ?? "Import failed";
      });

    // uploadProjectThumbnail
    builder
      .addCase(uploadProjectThumbnail.fulfilled, (state, action) => {
        state.currentProject = action.payload;
        const idx = state.projects.findIndex((p) => p.id === action.payload.id);
        if (idx >= 0) state.projects[idx] = action.payload;
      })
      .addCase(uploadProjectThumbnail.rejected, (state, action) => {
        state.error = action.error.message ?? "Thumbnail upload failed";
      });

    // applyMetadataToSamples
    builder
      .addCase(applyMetadataToSamples.fulfilled, (state, action) => {
        state.images = action.payload.images;
        state.totalImages = action.payload.totalImages;
      })
      .addCase(applyMetadataToSamples.rejected, (state, action) => {
        state.error = action.error.message ?? "Failed to apply metadata";
      });
  },
});

export const { clearError, clearSelectedImage, clearDetail, clearExportError, clearImportError, syncAnalyzedCount } =
  projectSlice.actions;
export default projectSlice.reducer;
