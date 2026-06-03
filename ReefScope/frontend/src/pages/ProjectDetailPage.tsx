import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useParams, useNavigate, useSearchParams } from "react-router-dom";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Checkbox from "@mui/material/Checkbox";
import CircularProgress from "@mui/material/CircularProgress";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import FormControlLabel from "@mui/material/FormControlLabel";
import Grid from "@mui/material/Grid";
import IconButton from "@mui/material/IconButton";
import Paper from "@mui/material/Paper";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import TableSortLabel from "@mui/material/TableSortLabel";
import Tab from "@mui/material/Tab";
import Tabs from "@mui/material/Tabs";
import Typography from "@mui/material/Typography";
import AddIcon from "@mui/icons-material/Add";
import BiotechIcon from "@mui/icons-material/Biotech";
import CameraAltIcon from "@mui/icons-material/CameraAlt";
import ComputerIcon from "@mui/icons-material/Computer";
import AssessmentIcon from "@mui/icons-material/Assessment";
import CloudIcon from "@mui/icons-material/Cloud";
import DeleteIcon from "@mui/icons-material/Delete";
import EditIcon from "@mui/icons-material/Edit";
import SearchIcon from "@mui/icons-material/Search";
import SyncIcon from "@mui/icons-material/Sync";
import Alert from "@mui/material/Alert";
import Snackbar from "@mui/material/Snackbar";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Tooltip from "@mui/material/Tooltip";
import { useDispatch, useSelector } from "react-redux";
import type { AppDispatch, RootState } from "../store";
import {
  fetchProjectDetail,
  createProject,
  updateProject,
  deleteProject,
  deleteImage,
  fetchImageDetail,
  clearDetail,
  uploadProjectThumbnail,
  applyMetadataToSamples,
} from "../store/slices/projectSlice";
import {
  fetchProjectSegmentations,
  fetchProjectHealth,
  clearAnalysis,
} from "../store/slices/analysisSlice";
import { showSnackbar } from "../store/slices/uiSlice";
import { fetchNotifications } from "../store/slices/notificationsSlice";
import {
  fetchReports,
  clearReports,
} from "../store/slices/reportSlice";
import {
  setDefaultInferenceMode,
  setInferenceModePicked,
} from "../store/slices/settingsSlice";
import { HFTokenDialog } from "../components/settings/HFTokenDialog";
import type {
  Project,
  ProjectCreate,
  ProjectUpdate,
  VideoListItem,
  VideoUploadResult,
} from "../types/project";
import * as videoApi from "../api/videoApi";
import ProjectCard from "../components/projects/ProjectCard";
import ProjectFormDialog from "../components/projects/ProjectFormDialog";
import DeleteConfirmDialog from "../components/projects/DeleteConfirmDialog";
import MediaUploadArea from "../components/images/MediaUploadArea";
import ImageDetailModal from "../components/images/ImageDetailModal";
import VideoGrid from "../components/videos/VideoGrid";
import VideoDetailModal from "../components/videos/VideoDetailModal";
import HealthDashboard from "../components/analysis/HealthDashboard";
import WeightConfigPanel from "../components/analysis/WeightConfigPanel";
import BatchAnalysisDialog from "../components/analysis/BatchAnalysisDialog";
import ReportGenerateDialog from "../components/reports/ReportGenerateDialog";
import ReportViewer from "../components/reports/ReportViewer";
import BreadcrumbNav from "../components/projects/BreadcrumbNav";
import ProjectExportButton from "../components/projects/ProjectExportButton";
import { figmaColors } from "../theme";

// Small SVG donut chart for the overview panel
function OverviewHealthPie({
  good, moderate, poor, grade, meanScore,
}: {
  good: number; moderate: number; poor: number;
  grade: "good" | "moderate" | "poor"; meanScore: number;
}) {
  const total = good + moderate + poor || 1;
  const gradeColor = grade === "good" ? "#4caf50" : grade === "moderate" ? "#ff9800" : "#f44336";
  const slices = [
    { value: good, color: "#4caf50" },
    { value: moderate, color: "#ff9800" },
    { value: poor, color: "#f44336" },
  ];

  const r = 34, cx = 44, cy = 44, stroke = 12;
  let cumAngle = -Math.PI / 2;
  const arcs = slices.map(({ value, color }) => {
    const angle = (value / total) * 2 * Math.PI;
    const x1 = cx + r * Math.cos(cumAngle);
    const y1 = cy + r * Math.sin(cumAngle);
    cumAngle += angle;
    const x2 = cx + r * Math.cos(cumAngle);
    const y2 = cy + r * Math.sin(cumAngle);
    const large = angle > Math.PI ? 1 : 0;
    return { d: `M ${x1} ${y1} A ${r} ${r} 0 ${large} 1 ${x2} ${y2}`, color, skip: value === 0 };
  });

  return (
    <Box sx={{ textAlign: "center", mt: 1 }}>
      <svg width={88} height={88} style={{ display: "block", margin: "0 auto" }}>
        <circle cx={cx} cy={cy} r={r} fill="none" stroke="#e0e0e0" strokeWidth={stroke} />
        {arcs.filter(a => !a.skip).map((a, i) => (
          <path key={i} d={a.d} fill="none" stroke={a.color} strokeWidth={stroke} strokeLinecap="butt" />
        ))}
        <text x={cx} y={cy - 4} textAnchor="middle" fontSize={13} fontWeight="bold" fill={gradeColor}>
          {Math.round(meanScore)}
        </text>
        <text x={cx} y={cy + 10} textAnchor="middle" fontSize={9} fill="#888">
          {grade.toUpperCase()}
        </text>
      </svg>
      <Box sx={{ display: "flex", justifyContent: "center", gap: 1, flexWrap: "wrap", mt: 0.5 }}>
        {[["Good", "#4caf50", good], ["Mod.", "#ff9800", moderate], ["Poor", "#f44336", poor]].map(
          ([label, color, count]) => count > 0 && (
            <Box key={label as string} sx={{ display: "flex", alignItems: "center", gap: 0.3 }}>
              <Box sx={{ width: 8, height: 8, borderRadius: "50%", backgroundColor: color as string }} />
              <Typography variant="caption" color="text.secondary">{label} {count}</Typography>
            </Box>
          )
        )}
      </Box>
    </Box>
  );
}

export default function ProjectDetailPage() {
  const { projectId } = useParams<{ projectId: string }>();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const dispatch = useDispatch<AppDispatch>();
  const [highlightedImageId, setHighlightedImageId] = useState<string | null>(null);

  const {
    currentProject,
    children,
    ancestors,
    images,
    detailLoading,
    uploading,
  } = useSelector((state: RootState) => state.projects);

  const { segmentations, projectHealth } = useSelector(
    (state: RootState) => state.analysis
  );

  const defaultInferenceMode = useSelector(
    (state: RootState) => state.settings.defaultInferenceMode
  );
  const hfTokenIsSet = useSelector(
    (state: RootState) => state.settings.hfToken.isSet
  );

  const [tokenDialogOpen, setTokenDialogOpen] = useState(false);
  const [tokenDialogMode, setTokenDialogMode] = useState<"tutorial" | "input">("tutorial");
  const [deleteImagesOpen, setDeleteImagesOpen] = useState(false);
  const [deletingImages, setDeletingImages] = useState(false);

  const [editOpen, setEditOpen] = useState(false);
  const [subprojectOpen, setSubprojectOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [editChild, setEditChild] = useState<Project | null>(null);
  const [deleteChild, setDeleteChild] = useState<Project | null>(null);
  const [batchOpen, setBatchOpen] = useState(false);
  const [reportGenOpen, setReportGenOpen] = useState(false);
  const [reportImageIds, setReportImageIds] = useState<string[]>([]);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [savingWeights, setSavingWeights] = useState(false);
  const [applyMetaOpen, setApplyMetaOpen] = useState(false);
  const [applyPh, setApplyPh] = useState(true);
  const [applyTemp, setApplyTemp] = useState(true);
  const [applyChildren, setApplyChildren] = useState(false);
  const [applying, setApplying] = useState(false);
  const [videoOnlineSnackbar, setVideoOnlineSnackbar] = useState(false);
  const [healthRetroOpen, setHealthRetroOpen] = useState(false);
  const [pendingProjectUpdate, setPendingProjectUpdate] = useState<ProjectUpdate | null>(null);
  const thumbnailInputRef = useRef<HTMLInputElement>(null);

  // ── Sort state ──
  type SortField = "filename" | "size" | "status" | "ph" | "temperature" | "uploaded_at";
  const [sortField, setSortField] = useState<SortField>("filename");
  const [sortDirection, setSortDirection] = useState<"asc" | "desc">("asc");

  // ── Image selection state ──
  const [selectedImageIds, setSelectedImageIds] = useState<Set<string>>(new Set());

  const [activeTab, setActiveTab] = useState<"images" | "health" | "reports">("images");

  // ── Video state ──
  const [videos, setVideos] = useState<VideoListItem[]>([]);
  const [selectedVideoIds, setSelectedVideoIds] = useState<Set<string>>(new Set());
  const [deleteVideosOpen, setDeleteVideosOpen] = useState(false);
  const [deletingVideos, setDeletingVideos] = useState(false);
  const [selectedVideo, setSelectedVideo] = useState<VideoListItem | null>(null);

  const fetchVideos = useCallback(async () => {
    if (!projectId) return;
    try {
      const { videos: v } = await videoApi.listVideos(projectId);
      setVideos(v);
    } catch {
      // silently ignore
    }
  }, [projectId]);

  const handleVideoUploaded = useCallback((result: VideoUploadResult) => {
    const newItem: VideoListItem = {
      id: result.id,
      filename: result.filename,
      size: result.size,
      sample_fps: result.sample_fps,
      original_fps: null,
      duration_seconds: null,
      sampled_frame_count: null,
      status: result.status as VideoListItem["status"],
      task_id: result.task_id,
      uploaded_at: result.uploaded_at,
      processed_at: null,
    };
    setVideos((prev) => [newItem, ...prev]);
  }, []);

  const handleVideoStatusUpdate = useCallback((id: string, patch: Partial<VideoListItem>) => {
    setVideos((prev) => prev.map((v) => (v.id === id ? { ...v, ...patch } : v)));
    if (patch.status === "completed") {
      dispatch(fetchNotifications());
    }
  }, [dispatch]);

  const handleToggleVideo = useCallback((id: string) => {
    setSelectedVideoIds((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }, []);

  const handleToggleAllVideos = useCallback(() => {
    setSelectedVideoIds((prev) =>
      prev.size === videos.length ? new Set() : new Set(videos.map((v) => v.id))
    );
  }, [videos]);

  const handleAnalyzeVideos = useCallback(async (ids: string[], mode: "offline" | "online") => {
    if (ids.length === 0) return;
    try {
      const { task_ids } = await videoApi.analyzeVideos(ids, mode);
      setVideos((prev) =>
        prev.map((v) =>
          ids.includes(v.id)
            ? { ...v, status: "pending" as VideoListItem["status"], task_id: task_ids[v.id] ?? v.task_id }
            : v
        )
      );
      setSelectedVideoIds(new Set());
    } catch (err) {
      console.error("Video analyze failed", err);
    }
  }, []);

  const handleDeleteSelectedVideos = useCallback(async () => {
    setDeletingVideos(true);
    await Promise.all(
      Array.from(selectedVideoIds).map((id) => videoApi.deleteVideo(id))
    );
    setVideos((prev) => prev.filter((v) => !selectedVideoIds.has(v.id)));
    setSelectedVideoIds(new Set());
    setDeleteVideosOpen(false);
    setDeletingVideos(false);
  }, [selectedVideoIds]);

  // ── Auto-hide upload panel after upload completes ──
  const prevUploading = useRef(false);
  useEffect(() => {
    if (prevUploading.current && !uploading && uploadOpen) {
      setUploadOpen(false);
    }
    prevUploading.current = uploading;
  }, [uploading, uploadOpen]);

  const analyzedImageIds = useMemo(
    () => new Set(Object.keys(segmentations)),
    [segmentations]
  );

  useEffect(() => {
    if (projectId) {
      dispatch(fetchProjectDetail(projectId));
      dispatch(fetchProjectSegmentations(projectId));
      dispatch(fetchProjectHealth(projectId));
      dispatch(fetchReports(projectId));
      fetchVideos();
    }
    return () => {
      dispatch(clearDetail());
      dispatch(clearAnalysis());
      dispatch(clearReports());
    };
  }, [dispatch, projectId, fetchVideos]);

  // Handle ?highlight=<imageId> from notification click
  useEffect(() => {
    const highlightId = searchParams.get("highlight");
    if (!highlightId || images.length === 0) return;
    setHighlightedImageId(highlightId);
    dispatch(fetchImageDetail(highlightId));
    // Remove the query param so back-navigation doesn't re-trigger
    setSearchParams((prev) => { prev.delete("highlight"); return prev; }, { replace: true });
    // Clear flash after 2 seconds
    const t = setTimeout(() => setHighlightedImageId(null), 2000);
    return () => clearTimeout(t);
  }, [searchParams, images, dispatch, setSearchParams]);

  const handleEditSubmit = useCallback(
    async (data: ProjectCreate | ProjectUpdate) => {
      if (!currentProject) return;
      const update = data as ProjectUpdate;
      const turningHealthOn =
        !currentProject.health_scoring_enabled && update.health_scoring_enabled === true;
      const hasAnalyzedSamples = Object.keys(segmentations).length > 0;
      if (turningHealthOn && hasAnalyzedSamples) {
        setPendingProjectUpdate(update);
        setHealthRetroOpen(true);
        setEditOpen(false);
        return;
      }
      await dispatch(updateProject({ id: currentProject.id, data: update }));
      setEditOpen(false);
      if (projectId) dispatch(fetchProjectDetail(projectId));
    },
    [dispatch, currentProject, projectId, segmentations]
  );

  const handleHealthRetroConfirm = useCallback(async () => {
    if (!currentProject || !pendingProjectUpdate) return;
    await dispatch(updateProject({ id: currentProject.id, data: pendingProjectUpdate }));
    setHealthRetroOpen(false);
    setPendingProjectUpdate(null);
    if (projectId) dispatch(fetchProjectDetail(projectId));
    dispatch(fetchProjectHealth(projectId!));
  }, [dispatch, currentProject, pendingProjectUpdate, projectId]);

  const handleHealthRetroDecline = useCallback(async () => {
    if (!currentProject || !pendingProjectUpdate) return;
    await dispatch(updateProject({ id: currentProject.id, data: pendingProjectUpdate }));
    setHealthRetroOpen(false);
    setPendingProjectUpdate(null);
    if (projectId) dispatch(fetchProjectDetail(projectId));
  }, [dispatch, currentProject, pendingProjectUpdate, projectId]);

  const handleCreateSubproject = useCallback(
    async (data: ProjectCreate | ProjectUpdate) => {
      await dispatch(createProject(data as ProjectCreate));
      setSubprojectOpen(false);
      if (projectId) dispatch(fetchProjectDetail(projectId));
    },
    [dispatch, projectId]
  );

  const handleDeleteProject = useCallback(async () => {
    if (currentProject) {
      await dispatch(deleteProject(currentProject.id));
      setDeleteOpen(false);
      if (currentProject.parent_id) {
        navigate(`/projects/${currentProject.parent_id}`);
      } else {
        navigate("/projects");
      }
    }
  }, [dispatch, currentProject, navigate]);

  const handleEditChild = useCallback(
    async (data: ProjectCreate | ProjectUpdate) => {
      if (editChild) {
        await dispatch(
          updateProject({ id: editChild.id, data: data as ProjectUpdate })
        );
        setEditChild(null);
        if (projectId) dispatch(fetchProjectDetail(projectId));
      }
    },
    [dispatch, editChild, projectId]
  );

  const handleDeleteChild = useCallback(async () => {
    if (deleteChild) {
      await dispatch(deleteProject(deleteChild.id));
      setDeleteChild(null);
      if (projectId) dispatch(fetchProjectDetail(projectId));
    }
  }, [dispatch, deleteChild, projectId]);

  const handleImageClick = useCallback(
    (imageId: string) => {
      dispatch(fetchImageDetail(imageId));
    },
    [dispatch]
  );

  const handleSaveWeights = useCallback(
    async (weights: Record<string, number>) => {
      if (!currentProject || !projectId) return;
      setSavingWeights(true);
      try {
        await dispatch(
          updateProject({ id: currentProject.id, data: { weights } as ProjectUpdate })
        );
        dispatch(fetchProjectDetail(projectId));
        dispatch(fetchProjectHealth(projectId));
        dispatch(showSnackbar({ message: "Weights saved", severity: "success" }));
      } finally {
        setSavingWeights(false);
      }
    },
    [dispatch, currentProject, projectId]
  );

  const handleThumbnailUpload = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file || !currentProject) return;
      try {
        await dispatch(uploadProjectThumbnail({ projectId: currentProject.id, file })).unwrap();
        dispatch(showSnackbar({ message: "Thumbnail updated", severity: "success" }));
      } catch {
        dispatch(showSnackbar({ message: "Thumbnail upload failed", severity: "error" }));
      }
      if (thumbnailInputRef.current) thumbnailInputRef.current.value = "";
    },
    [dispatch, currentProject]
  );

  const handleApplyMetadata = useCallback(async () => {
    if (!currentProject || !projectId) return;
    setApplying(true);
    try {
      const result = await dispatch(
        applyMetadataToSamples({
          projectId: currentProject.id,
          options: { apply_ph: applyPh, apply_temperature: applyTemp, include_children: applyChildren },
        })
      ).unwrap();
      dispatch(
        showSnackbar({
          message: `Updated ${result.updated_count} sample(s)`,
          severity: "success",
        })
      );
      setApplyMetaOpen(false);
    } catch {
      dispatch(showSnackbar({ message: "Failed to apply metadata", severity: "error" }));
    } finally {
      setApplying(false);
    }
  }, [dispatch, currentProject, projectId, applyPh, applyTemp, applyChildren]);

  // ── Sort handler ──
  const handleDeleteSelectedImages = useCallback(async () => {
    setDeletingImages(true);
    await Promise.all(
      Array.from(selectedImageIds).map((id) =>
        dispatch(deleteImage({ imageId: id, projectId }))
      )
    );
    // Refetch authoritative counts from the server
    dispatch(fetchProjectSegmentations(projectId));
    dispatch(fetchProjectHealth(projectId));
    setSelectedImageIds(new Set());
    setDeleteImagesOpen(false);
    setDeletingImages(false);
  }, [dispatch, selectedImageIds, projectId]);

  const handleSort = useCallback((field: SortField) => {
    if (sortField === field) {
      setSortDirection((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortField(field);
      setSortDirection("asc");
    }
  }, [sortField]);

  const sortedImages = useMemo(() => {
    return [...images].sort((a, b) => {
      let cmp = 0;
      switch (sortField) {
        case "filename":
          cmp = a.filename.localeCompare(b.filename);
          break;
        case "size":
          cmp = a.size - b.size;
          break;
        case "status":
          cmp =
            (analyzedImageIds.has(a.id) ? 1 : 0) -
            (analyzedImageIds.has(b.id) ? 1 : 0);
          break;
        case "ph":
          cmp = (a.ph ?? -1) - (b.ph ?? -1);
          break;
        case "temperature":
          cmp = (a.temperature ?? -999) - (b.temperature ?? -999);
          break;
        case "uploaded_at":
          cmp = (a.uploaded_at ?? "").localeCompare(b.uploaded_at ?? "");
          break;
      }
      return sortDirection === "asc" ? cmp : -cmp;
    });
  }, [images, sortField, sortDirection, analyzedImageIds]);

  // ── Selection handlers ──
  const handleToggleImage = useCallback((id: string) => {
    setSelectedImageIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const handleToggleAll = useCallback(() => {
    setSelectedImageIds((prev) => {
      if (prev.size === images.length) return new Set();
      return new Set(images.map((i) => i.id));
    });
  }, [images]);

  if (detailLoading || !currentProject) {
    return (
      <Box sx={{ display: "flex", justifyContent: "center", mt: 8 }}>
        <CircularProgress />
      </Box>
    );
  }

  const locationText = currentProject.location
    ? `${currentProject.location.coordinates[1].toFixed(4)}, ${currentProject.location.coordinates[0].toFixed(4)}`
    : "N/A";

  function formatSize(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  return (
    <Box>
      {/* Hidden thumbnail file input */}
      <input
        ref={thumbnailInputRef}
        type="file"
        accept="image/jpeg,image/png"
        hidden
        onChange={handleThumbnailUpload}
      />

      {/* Breadcrumb navigation */}
      <BreadcrumbNav
        ancestors={ancestors ?? []}
        currentName={currentProject?.name}
      />

      {/* ── Section 1: Overview ── */}
      <Paper sx={{ p: 3, mb: 3, borderRadius: 3 }}>
        <Box sx={{ display: "flex", gap: 3, flexWrap: "wrap" }}>
          {/* Left: Thumbnail + Health / Progress */}
          <Box sx={{ minWidth: 200, maxWidth: 220 }}>
            <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", mb: 1 }}>
              <Typography variant="h6" sx={{ color: figmaColors.navyText }}>
                Overview
              </Typography>
              <IconButton
                size="small"
                title="Upload cover thumbnail"
                onClick={() => thumbnailInputRef.current?.click()}
              >
                <CameraAltIcon fontSize="small" />
              </IconButton>
            </Box>

            {/* Tag image — placeholder when not set */}
            {currentProject.cover_thumbnail ? (
              <Box
                component="img"
                src={`data:image/jpeg;base64,${currentProject.cover_thumbnail}`}
                alt="Cover"
                sx={{ width: "100%", height: 120, objectFit: "cover", borderRadius: 1, mb: 1 }}
              />
            ) : (
              <Box
                sx={{
                  width: "100%", height: 120, borderRadius: 1, mb: 1,
                  backgroundColor: "action.hover",
                  display: "flex", flexDirection: "column",
                  alignItems: "center", justifyContent: "center",
                  border: "2px dashed", borderColor: "divider",
                  cursor: "pointer",
                }}
                onClick={() => thumbnailInputRef.current?.click()}
              >
                <CameraAltIcon sx={{ fontSize: 32, color: "text.disabled", mb: 0.5 }} />
                <Typography variant="caption" color="text.disabled">
                  Add cover photo
                </Typography>
              </Box>
            )}

            {/* Below thumbnail: pie chart if health scoring enabled, else progress ratio */}
            {currentProject.health_scoring_enabled && projectHealth && projectHealth.analyzed_count > 0 ? (
              <OverviewHealthPie
                good={projectHealth.score_distribution.good}
                moderate={projectHealth.score_distribution.moderate}
                poor={projectHealth.score_distribution.poor}
                grade={projectHealth.grade}
                meanScore={projectHealth.mean_score}
              />
            ) : (
              <Box sx={{ textAlign: "center", mt: 1 }}>
                {(() => {
                  const totalAnalyzed = analyzedImageIds.size + videos.filter(v => v.status === "completed").length;
                  const totalSamples = images.length + videos.length;
                  return (
                    <>
                      <Typography variant="body2" color="text.secondary">
                        {analyzedImageIds.size}/{images.length} images · {videos.filter(v => v.status === "completed").length}/{videos.length} videos analyzed
                      </Typography>
                      <Box sx={{ mt: 0.5, height: 6, borderRadius: 3, backgroundColor: "action.hover", overflow: "hidden" }}>
                        <Box
                          sx={{
                            height: "100%",
                            width: `${totalSamples > 0 ? (totalAnalyzed / totalSamples) * 100 : 0}%`,
                            backgroundColor: "primary.main",
                            borderRadius: 3,
                            transition: "width 0.4s ease",
                          }}
                        />
                      </Box>
                    </>
                  );
                })()}
              </Box>
            )}
          </Box>

          {/* Right: Project Specification */}
          <Paper
            variant="outlined"
            sx={{ flex: 1, p: 2, minWidth: 300, borderRadius: 2 }}
          >
            <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
              <Typography variant="h6" sx={{ color: figmaColors.navyText, mb: 1 }}>
                Project Specification
              </Typography>
              <Box sx={{ display: "flex", alignItems: "center", gap: 0.5 }}>
                <ProjectExportButton
                  projectId={currentProject.id}
                  projectName={currentProject.name}
                />
                <Button
                  variant="outlined"
                  size="small"
                  startIcon={<EditIcon />}
                  onClick={() => setEditOpen(true)}
                >
                  Edit
                </Button>
              </Box>
            </Box>
            <Typography variant="body2" sx={{ mb: 0.5 }}>
              <strong>Location:</strong> {locationText}
            </Typography>
            <Typography variant="body2" sx={{ mb: 0.5 }}>
              <strong>Date:</strong>{" "}
              {currentProject.date_range
                ? `${currentProject.date_range.start || "-"} / ${currentProject.date_range.end || "-"}`
                : "-/-"}
            </Typography>
            <Typography variant="body2" sx={{ mb: 0.5 }}>
              <strong>Average PH:</strong> {currentProject.ph ?? "N/A"}
            </Typography>
            <Typography variant="body2" sx={{ mb: 0.5 }}>
              <strong>Average Temperature:</strong>{" "}
              {currentProject.temperature != null
                ? `${currentProject.temperature}\u00B0`
                : "N/A"}
            </Typography>
            {!currentProject.parent_id && (
              <Typography variant="body2" sx={{ mb: 0.5 }}>
                <strong>Subprojects:</strong> {children.length}
              </Typography>
            )}
            <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap", mt: 1 }}>
              <Button
                variant="contained"
                size="small"
                onClick={() => setReportGenOpen(true)}
              >
                View Report
              </Button>
              {(currentProject.ph != null || currentProject.temperature != null) && images.length > 0 && (
                <Button
                  variant="outlined"
                  size="small"
                  startIcon={<SyncIcon />}
                  onClick={() => setApplyMetaOpen(true)}
                >
                  Apply to Samples
                </Button>
              )}
            </Box>
          </Paper>
        </Box>
      </Paper>

      {/* ── Tabs ── */}
      <Paper sx={{ borderRadius: 3, mb: 3 }}>
        <Tabs
          value={activeTab}
          onChange={(_, v) => setActiveTab(v)}
          sx={{ borderBottom: 1, borderColor: "divider", px: 2 }}
        >
          <Tab label="Images" value="images" />
          <Tab label="Health" value="health" />
          <Tab label="Reports" value="reports" />
        </Tabs>

        <Box sx={{ p: 3 }}>

          {/* ── Images Tab ── */}
          {activeTab === "images" && (
            <Box>
              {/* Subprojects section — top-level projects only */}
              {!currentProject.parent_id && (
                <Box
                  sx={{
                    mb: 3,
                    p: 3,
                    borderRadius: 3,
                    backgroundColor: "background.default",
                  }}
                >
                  <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", mb: 2 }}>
                    <Typography variant="h6" sx={{ color: figmaColors.navyText }}>
                      Subprojects
                    </Typography>
                    <Box sx={{ display: "flex", gap: 1 }}>
                      <IconButton size="small"><SearchIcon /></IconButton>
                      <IconButton size="small" onClick={() => setSubprojectOpen(true)}>
                        <AddIcon />
                      </IconButton>
                    </Box>
                  </Box>
                  {children.length === 0 ? (
                    <Typography variant="body2" color="text.secondary" align="center" sx={{ py: 2 }}>
                      No subprojects yet.
                    </Typography>
                  ) : (
                    <Grid container spacing={2}>
                      {children.map((c) => (
                        <Grid key={c.id} size={{ xs: 12, sm: 6, md: 4 }}>
                          <ProjectCard
                            project={c}
                            onEdit={setEditChild}
                            onDelete={setDeleteChild}
                          />
                        </Grid>
                      ))}
                    </Grid>
                  )}
                </Box>
              )}

              {/* Samples section */}
              <Box
                sx={{
                  p: 3,
                  borderRadius: 3,
                  backgroundColor: "background.default",
                }}
              >
                <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", mb: 2 }}>
                  <Typography variant="h6" sx={{ color: figmaColors.navyText }}>
                    Samples
                  </Typography>
                  <Box sx={{ display: "flex", gap: 1, alignItems: "center" }}>
                    <Tooltip title={`Mode: ${defaultInferenceMode === "online" ? "Online" : "Offline"} — click to change`}>
                      <ToggleButtonGroup
                        value={defaultInferenceMode}
                        exclusive
                        size="small"
                        onChange={(_, val) => {
                          if (!val) return;
                          if (val === "online" && !hfTokenIsSet) {
                            setTokenDialogMode("tutorial");
                            setTokenDialogOpen(true);
                            return;
                          }
                          dispatch(setDefaultInferenceMode(val));
                          dispatch(setInferenceModePicked(true));
                        }}
                      >
                        <ToggleButton value="offline" sx={{ px: 1 }}>
                          <ComputerIcon fontSize="small" />
                        </ToggleButton>
                        <ToggleButton value="online" sx={{ px: 1 }}>
                          <CloudIcon fontSize="small" />
                        </ToggleButton>
                      </ToggleButtonGroup>
                    </Tooltip>
                    {selectedImageIds.size > 0 && (
                      <>
                        <Button
                          variant="contained"
                          size="small"
                          startIcon={<BiotechIcon />}
                          onClick={() => setBatchOpen(true)}
                          sx={{ textTransform: "none" }}
                        >
                          Analyze Selected ({selectedImageIds.size})
                        </Button>
                        <Button
                          variant="outlined"
                          size="small"
                          startIcon={<AssessmentIcon />}
                          onClick={() => {
                            setReportImageIds(Array.from(selectedImageIds));
                            setReportGenOpen(true);
                          }}
                          sx={{ textTransform: "none" }}
                        >
                          Report Selected ({selectedImageIds.size})
                        </Button>
                        <Tooltip title={`Delete ${selectedImageIds.size} selected image${selectedImageIds.size > 1 ? "s" : ""}`}>
                          <IconButton
                            size="small"
                            color="error"
                            onClick={() => setDeleteImagesOpen(true)}
                          >
                            <DeleteIcon fontSize="small" />
                          </IconButton>
                        </Tooltip>
                      </>
                    )}
                    {selectedImageIds.size === 0 && (
                      <IconButton
                        size="small"
                        title="Analyze All"
                        onClick={() => setBatchOpen(true)}
                        disabled={images.length === 0}
                      >
                        <BiotechIcon />
                      </IconButton>
                    )}
                    <IconButton size="small"><SearchIcon /></IconButton>
                    <IconButton size="small" onClick={() => setUploadOpen(!uploadOpen)}>
                      <AddIcon />
                    </IconButton>
                  </Box>
                </Box>

                {uploadOpen && (
                  <Box sx={{ mb: 2 }}>
                    <MediaUploadArea
                      projectId={currentProject.id}
                      onVideoUploaded={handleVideoUploaded}
                    />
                  </Box>
                )}

                {images.length === 0 ? (
                  <Typography variant="body2" color="text.secondary" align="center" sx={{ py: 2 }}>
                    No samples yet. Click + to upload images.
                  </Typography>
                ) : (
                  <TableContainer>
                    <Table size="small">
                      <TableHead>
                        <TableRow>
                          <TableCell padding="checkbox">
                            <Checkbox
                              indeterminate={selectedImageIds.size > 0 && selectedImageIds.size < images.length}
                              checked={images.length > 0 && selectedImageIds.size === images.length}
                              onChange={handleToggleAll}
                              size="small"
                            />
                          </TableCell>
                          <TableCell>Preview</TableCell>
                          <TableCell sortDirection={sortField === "filename" ? sortDirection : false}>
                            <TableSortLabel
                              active={sortField === "filename"}
                              direction={sortField === "filename" ? sortDirection : "asc"}
                              onClick={() => handleSort("filename")}
                            >
                              Name
                            </TableSortLabel>
                          </TableCell>
                          <TableCell sortDirection={sortField === "size" ? sortDirection : false}>
                            <TableSortLabel
                              active={sortField === "size"}
                              direction={sortField === "size" ? sortDirection : "asc"}
                              onClick={() => handleSort("size")}
                            >
                              Size
                            </TableSortLabel>
                          </TableCell>
                          <TableCell sortDirection={sortField === "status" ? sortDirection : false}>
                            <TableSortLabel
                              active={sortField === "status"}
                              direction={sortField === "status" ? sortDirection : "asc"}
                              onClick={() => handleSort("status")}
                            >
                              Status
                            </TableSortLabel>
                          </TableCell>
                          <TableCell sortDirection={sortField === "ph" ? sortDirection : false}>
                            <TableSortLabel
                              active={sortField === "ph"}
                              direction={sortField === "ph" ? sortDirection : "asc"}
                              onClick={() => handleSort("ph")}
                            >
                              PH
                            </TableSortLabel>
                          </TableCell>
                          <TableCell sortDirection={sortField === "temperature" ? sortDirection : false}>
                            <TableSortLabel
                              active={sortField === "temperature"}
                              direction={sortField === "temperature" ? sortDirection : "asc"}
                              onClick={() => handleSort("temperature")}
                            >
                              Temperature
                            </TableSortLabel>
                          </TableCell>
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {sortedImages.map((img) => {
                          const isAnalyzed = analyzedImageIds.has(img.id);
                          const isSelected = selectedImageIds.has(img.id);
                          const isHighlighted = highlightedImageId === img.id;
                          return (
                            <TableRow
                              key={img.id}
                              hover
                              selected={isSelected}
                              sx={{
                                cursor: "pointer",
                                ...(isHighlighted && {
                                  animation: "highlightFlash 2s ease-out",
                                  "@keyframes highlightFlash": {
                                    "0%": { backgroundColor: "rgba(237,108,2,0.35)" },
                                    "100%": { backgroundColor: "transparent" },
                                  },
                                }),
                              }}
                              onClick={() => handleImageClick(img.id)}
                            >
                              <TableCell padding="checkbox" onClick={(e) => e.stopPropagation()}>
                                <Checkbox
                                  checked={isSelected}
                                  onChange={() => handleToggleImage(img.id)}
                                  size="small"
                                />
                              </TableCell>
                              <TableCell>
                                <Box
                                  component="img"
                                  src={`data:image/jpeg;base64,${img.thumbnail_base64}`}
                                  alt={img.filename}
                                  sx={{ width: 60, height: 40, objectFit: "cover", borderRadius: 1 }}
                                />
                              </TableCell>
                              <TableCell>{img.filename}</TableCell>
                              <TableCell>{formatSize(img.size)}</TableCell>
                              <TableCell>
                                <Typography
                                  variant="body2"
                                  sx={{
                                    color: isAnalyzed ? figmaColors.statusCompleted : figmaColors.statusNotProcessed,
                                    fontWeight: 600,
                                  }}
                                >
                                  {isAnalyzed ? "Processed" : "Not Processed"}
                                </Typography>
                              </TableCell>
                              <TableCell>{img.ph ?? "-"}</TableCell>
                              <TableCell>
                                {img.temperature != null ? `${img.temperature}\u00B0C` : "-"}
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  </TableContainer>
                )}
              </Box>

              {/* ── Videos section (within Images tab) ── */}
              <Box
                sx={{
                  mt: 3,
                  p: 3,
                  borderRadius: 3,
                  backgroundColor: "background.default",
                }}
              >
                <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", mb: 2 }}>
                  <Typography variant="h6" sx={{ color: figmaColors.navyText }}>
                    Videos
                  </Typography>
                  <Box sx={{ display: "flex", gap: 1, alignItems: "center" }}>
                    <Tooltip title="Offline mode — Online inference for videos will be available in a future version">
                      <span>
                        <ToggleButtonGroup
                          value="offline"
                          exclusive
                          size="small"
                        >
                          <ToggleButton value="offline" sx={{ px: 1 }}>
                            <ComputerIcon fontSize="small" />
                          </ToggleButton>
                          <ToggleButton
                            value="online"
                            sx={{ px: 1 }}
                            disabled
                            onClick={() => setVideoOnlineSnackbar(true)}
                          >
                            <CloudIcon fontSize="small" />
                          </ToggleButton>
                        </ToggleButtonGroup>
                      </span>
                    </Tooltip>
                    {selectedVideoIds.size > 0 && (
                      <>
                        <Button
                          variant="contained"
                          size="small"
                          startIcon={<BiotechIcon />}
                          onClick={() => handleAnalyzeVideos(Array.from(selectedVideoIds), "offline")}
                          sx={{ textTransform: "none" }}
                        >
                          Analyze Selected ({selectedVideoIds.size})
                        </Button>
                        <Tooltip title={`Delete ${selectedVideoIds.size} selected video${selectedVideoIds.size > 1 ? "s" : ""}`}>
                          <IconButton
                            size="small"
                            color="error"
                            onClick={() => setDeleteVideosOpen(true)}
                          >
                            <DeleteIcon fontSize="small" />
                          </IconButton>
                        </Tooltip>
                      </>
                    )}
                    {selectedVideoIds.size === 0 && (
                      <IconButton
                        size="small"
                        title="Analyze All"
                        onClick={() => handleAnalyzeVideos(videos.map((v) => v.id), "offline")}
                        disabled={videos.length === 0}
                      >
                        <BiotechIcon />
                      </IconButton>
                    )}
                    <IconButton size="small" title="Search videos"><SearchIcon /></IconButton>
                    <IconButton size="small" onClick={() => setUploadOpen(!uploadOpen)}>
                      <AddIcon />
                    </IconButton>
                  </Box>
                </Box>

                <VideoGrid
                  videos={videos}
                  selectedIds={selectedVideoIds}
                  onToggleOne={handleToggleVideo}
                  onToggleAll={handleToggleAllVideos}
                  onStatusUpdate={handleVideoStatusUpdate}
                  onDownload={videoApi.downloadVideo}
                  onRowClick={setSelectedVideo}
                />
                <VideoDetailModal
                  video={selectedVideo}
                  onClose={() => setSelectedVideo(null)}
                  healthScoringEnabled={currentProject.health_scoring_enabled}
                />
              </Box>
            </Box>
          )}

          {/* ── Health Tab ── */}
          {activeTab === "health" && (
            <Box>
              {!currentProject.health_scoring_enabled ? (
                <Box
                  sx={{
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    justifyContent: "center",
                    py: 8,
                    gap: 2,
                    color: "text.secondary",
                  }}
                >
                  <Typography variant="h6">Health Scoring Disabled</Typography>
                  <Typography variant="body2" sx={{ textAlign: "center", maxWidth: 400 }}>
                    Health scoring is not enabled for this project. You can enable it in{" "}
                    <strong>Project Settings</strong> to start tracking reef health metrics.
                  </Typography>
                </Box>
              ) : (
                <>
                  <HealthDashboard projectId={currentProject.id} />
                  <Box sx={{ mt: 3 }}>
                    <WeightConfigPanel
                      projectId={currentProject.id}
                      currentWeights={currentProject.weights}
                      factors={projectHealth?.factors ?? null}
                      onSave={handleSaveWeights}
                      saving={savingWeights}
                    />
                  </Box>
                </>
              )}
            </Box>
          )}

          {/* ── Reports Tab ── */}
          {activeTab === "reports" && (
            <Box>
              <ReportViewer projectId={currentProject.id} />
            </Box>
          )}

        </Box>
      </Paper>

      {/* Danger Zone */}
      <Paper sx={{ p: 3, mb: 3, borderRadius: 3, border: "1px solid", borderColor: "error.main" }}>
        <Typography variant="h6" sx={{ color: "error.main", mb: 1 }}>
          Danger Zone
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          Deleting this {currentProject.parent_id ? "subproject" : "project"} will permanently remove all its subprojects, images, and reports.
        </Typography>
        <Button
          variant="outlined"
          color="error"
          startIcon={<DeleteIcon />}
          onClick={() => setDeleteOpen(true)}
        >
          Delete {currentProject.parent_id ? "Subproject" : "Project"}
        </Button>
      </Paper>

      {/* Image detail modal */}
      <ImageDetailModal
        images={images}
        projectId={currentProject.id}
        healthScoringEnabled={currentProject.health_scoring_enabled}
      />

      {/* Dialogs */}
      <ReportGenerateDialog
        open={reportGenOpen}
        onClose={() => { setReportGenOpen(false); setReportImageIds([]); }}
        projectId={currentProject.id}
        children={children}
        preselectedImageIds={reportImageIds}
        analyzedImageIds={analyzedImageIds}
      />
      <BatchAnalysisDialog
        open={batchOpen}
        onClose={() => { setBatchOpen(false); setSelectedImageIds(new Set()); }}
        projectId={currentProject.id}
        images={images}
        analyzedImageIds={analyzedImageIds}
        preSelectedIds={selectedImageIds.size > 0 ? selectedImageIds : undefined}
      />
      <HFTokenDialog
        open={tokenDialogOpen}
        onClose={() => { setTokenDialogOpen(false); setTokenDialogMode("tutorial"); }}
        mode={tokenDialogMode}
        onSwitchToInput={() => setTokenDialogMode("input")}
        onTokenSaved={() => {
          setTokenDialogOpen(false);
          setTokenDialogMode("tutorial");
          dispatch(setDefaultInferenceMode("online"));
          dispatch(setInferenceModePicked(true));
        }}
      />

      {/* Delete selected images confirmation */}
      <Dialog open={deleteImagesOpen} onClose={() => !deletingImages && setDeleteImagesOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle>Delete {selectedImageIds.size} image{selectedImageIds.size > 1 ? "s" : ""}?</DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary">
            This will permanently remove the selected image{selectedImageIds.size > 1 ? "s" : ""} and any associated analysis results. This cannot be undone.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteImagesOpen(false)} disabled={deletingImages}>Cancel</Button>
          <Button
            variant="contained"
            color="error"
            onClick={handleDeleteSelectedImages}
            disabled={deletingImages}
            startIcon={deletingImages ? <CircularProgress size={16} color="inherit" /> : <DeleteIcon />}
          >
            {deletingImages ? "Deleting…" : "Delete"}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Delete selected videos confirmation */}
      <Dialog open={deleteVideosOpen} onClose={() => !deletingVideos && setDeleteVideosOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle>Delete {selectedVideoIds.size} video{selectedVideoIds.size > 1 ? "s" : ""}?</DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary">
            This will permanently remove the selected video{selectedVideoIds.size > 1 ? "s" : ""} and any segmented output. This cannot be undone.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteVideosOpen(false)} disabled={deletingVideos}>Cancel</Button>
          <Button
            variant="contained"
            color="error"
            onClick={handleDeleteSelectedVideos}
            disabled={deletingVideos}
            startIcon={deletingVideos ? <CircularProgress size={16} color="inherit" /> : <DeleteIcon />}
          >
            {deletingVideos ? "Deleting…" : "Delete"}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Health score retroactive generation prompt */}
      <Dialog open={healthRetroOpen} onClose={() => {}} maxWidth="xs" fullWidth>
        <DialogTitle>Generate Health Scores?</DialogTitle>
        <DialogContent>
          <Typography variant="body2">
            You have {Object.keys(segmentations).length} already-analyzed sample{Object.keys(segmentations).length !== 1 ? "s" : ""}. Do you wish to generate health scores for them now?
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={handleHealthRetroDecline}>Skip</Button>
          <Button variant="contained" onClick={handleHealthRetroConfirm}>
            Generate
          </Button>
        </DialogActions>
      </Dialog>

      <ProjectFormDialog
        open={editOpen}
        onClose={() => setEditOpen(false)}
        onSubmit={handleEditSubmit}
        project={currentProject}
      />
      <ProjectFormDialog
        open={subprojectOpen}
        onClose={() => setSubprojectOpen(false)}
        onSubmit={handleCreateSubproject}
        parentId={currentProject.id}
      />
      <DeleteConfirmDialog
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        onConfirm={handleDeleteProject}
        project={currentProject}
      />
      <ProjectFormDialog
        open={!!editChild}
        onClose={() => setEditChild(null)}
        onSubmit={handleEditChild}
        project={editChild}
      />
      <DeleteConfirmDialog
        open={!!deleteChild}
        onClose={() => setDeleteChild(null)}
        onConfirm={handleDeleteChild}
        project={deleteChild}
      />

      {/* Apply Metadata Dialog */}
      <Dialog open={applyMetaOpen} onClose={() => setApplyMetaOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle>Apply Metadata to Samples</DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            Propagate project pH and temperature values to all sample images in this project.
          </Typography>
          <FormControlLabel
            control={<Checkbox checked={applyPh} onChange={(e) => setApplyPh(e.target.checked)} />}
            label={`Apply pH (${currentProject.ph ?? "N/A"})`}
            disabled={currentProject.ph == null}
          />
          <FormControlLabel
            control={<Checkbox checked={applyTemp} onChange={(e) => setApplyTemp(e.target.checked)} />}
            label={`Apply Temperature (${currentProject.temperature != null ? `${currentProject.temperature}\u00B0C` : "N/A"})`}
            disabled={currentProject.temperature == null}
          />
          {children.length > 0 && (
            <FormControlLabel
              control={<Checkbox checked={applyChildren} onChange={(e) => setApplyChildren(e.target.checked)} />}
              label="Include subproject samples (inheritance)"
            />
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setApplyMetaOpen(false)}>Cancel</Button>
          <Button
            variant="contained"
            onClick={handleApplyMetadata}
            disabled={applying || (!applyPh && !applyTemp)}
          >
            {applying ? "Applying..." : "Apply"}
          </Button>
        </DialogActions>
      </Dialog>

      <Snackbar
        open={videoOnlineSnackbar}
        autoHideDuration={4000}
        onClose={() => setVideoOnlineSnackbar(false)}
        anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
      >
        <Alert severity="info" onClose={() => setVideoOnlineSnackbar(false)}>
          Online inference for videos will be available in a future version.
        </Alert>
      </Snackbar>
    </Box>
  );
}
