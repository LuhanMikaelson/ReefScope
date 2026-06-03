import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import CircularProgress from "@mui/material/CircularProgress";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import Divider from "@mui/material/Divider";
import IconButton from "@mui/material/IconButton";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import CloseIcon from "@mui/icons-material/Close";
import DeleteIcon from "@mui/icons-material/Delete";
import BiotechIcon from "@mui/icons-material/Biotech";
import EditIcon from "@mui/icons-material/Edit";
import NavigateBeforeIcon from "@mui/icons-material/NavigateBefore";
import NavigateNextIcon from "@mui/icons-material/NavigateNext";
import SaveIcon from "@mui/icons-material/Save";
import { useDispatch, useSelector } from "react-redux";
import type { AppDispatch, RootState } from "../../store";
import {
  clearSelectedImage,
  deleteImage,
  fetchImageDetail,
  updateImageMeta,
} from "../../store/slices/projectSlice";
import { showSnackbar } from "../../store/slices/uiSlice";
import {
  analyzeImages,
  clearCurrentSegmentation,
  fetchProjectSegmentations,
  fetchProjectHealth,
} from "../../store/slices/analysisSlice";
import type { ImageListItem } from "../../types/project";
import { useCallback, useState } from "react";
import ImageAnalysisView from "../analysis/ImageAnalysisView";
import HealthScoreBadge from "../analysis/HealthScoreBadge";
import { assessImageHealth } from "../../utils/healthScoring";

interface ImageDetailModalProps {
  images: ImageListItem[];
  projectId: string;
  healthScoringEnabled: boolean;
}

function formatSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function ImageDetailModal({
  images,
  projectId,
  healthScoringEnabled,
}: ImageDetailModalProps) {
  const dispatch = useDispatch<AppDispatch>();
  const { selectedImage, imageLoading } = useSelector(
    (state: RootState) => state.projects
  );
  const { segmentations, batchRunning } = useSelector(
    (state: RootState) => state.analysis
  );
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [editingMeta, setEditingMeta] = useState(false);
  const [editPh, setEditPh] = useState("");
  const [editTemp, setEditTemp] = useState("");
  const [savingMeta, setSavingMeta] = useState(false);

  const currentIndex = selectedImage
    ? images.findIndex((i) => i.id === selectedImage.id)
    : -1;

  const hasSegmentation = selectedImage
    ? !!segmentations[selectedImage.id]
    : false;

  const handleClose = useCallback(() => {
    dispatch(clearSelectedImage());
    dispatch(clearCurrentSegmentation());
    setConfirmDelete(false);
    setEditingMeta(false);
  }, [dispatch]);

  const handleStartEditMeta = useCallback(() => {
    if (!selectedImage) return;
    setEditPh(selectedImage.ph != null ? String(selectedImage.ph) : "");
    setEditTemp(selectedImage.temperature != null ? String(selectedImage.temperature) : "");
    setEditingMeta(true);
  }, [selectedImage]);

  const handleSaveMeta = useCallback(async () => {
    if (!selectedImage) return;
    setSavingMeta(true);
    try {
      await dispatch(
        updateImageMeta({
          imageId: selectedImage.id,
          projectId,
          ph: editPh.trim() !== "" ? parseFloat(editPh) : null,
          temperature: editTemp.trim() !== "" ? parseFloat(editTemp) : null,
        })
      ).unwrap();
      dispatch(showSnackbar({ message: "Sample metadata saved", severity: "success" }));
      setEditingMeta(false);
    } catch {
      dispatch(showSnackbar({ message: "Failed to save metadata", severity: "error" }));
    } finally {
      setSavingMeta(false);
    }
  }, [dispatch, selectedImage, projectId, editPh, editTemp]);

  const handleNav = useCallback(
    (dir: -1 | 1) => {
      const newIndex = currentIndex + dir;
      if (newIndex >= 0 && newIndex < images.length) {
        dispatch(fetchImageDetail(images[newIndex].id));
        dispatch(clearCurrentSegmentation());
        setEditingMeta(false);
      }
    },
    [dispatch, images, currentIndex]
  );

  const handleDelete = useCallback(() => {
    if (selectedImage) {
      dispatch(deleteImage({ imageId: selectedImage.id, projectId }));
      setConfirmDelete(false);
    }
  }, [dispatch, selectedImage, projectId]);

  const handleAnalyze = useCallback(async () => {
    if (selectedImage) {
      await dispatch(
        analyzeImages({
          projectId,
          imageIds: [selectedImage.id],
        })
      );
      dispatch(fetchProjectSegmentations(projectId));
      dispatch(fetchProjectHealth(projectId));
    }
  }, [dispatch, selectedImage, projectId]);

  // Health badge for the metadata panel
  const seg = selectedImage ? segmentations[selectedImage.id] : null;
  const health = seg
    ? assessImageHealth(selectedImage!.id, seg.coverage)
    : null;

  return (
    <Dialog
      open={!!selectedImage}
      onClose={handleClose}
      maxWidth="lg"
      fullWidth
    >
      <DialogTitle sx={{ display: "flex", alignItems: "center", pr: 1 }}>
        <Typography variant="h6" sx={{ flex: 1 }} noWrap>
          {selectedImage?.filename}
        </Typography>
        <IconButton onClick={handleClose} aria-label="close">
          <CloseIcon />
        </IconButton>
      </DialogTitle>
      <DialogContent dividers>
        {imageLoading || !selectedImage ? (
          <Box sx={{ display: "flex", justifyContent: "center", py: 8 }}>
            <CircularProgress />
          </Box>
        ) : hasSegmentation ? (
          <ImageAnalysisView
            imageId={selectedImage.id}
            imageBase64={selectedImage.image_base64}
            healthScoringEnabled={healthScoringEnabled}
          />
        ) : (
          <Box sx={{ display: "flex", gap: 2 }}>
            {/* Image */}
            <Box sx={{ flex: 1, textAlign: "center", position: "relative" }}>
              <img
                src={`data:image/png;base64,${selectedImage.image_base64}`}
                alt={selectedImage.filename}
                style={{
                  maxWidth: "100%",
                  maxHeight: 500,
                  objectFit: "contain",
                  borderRadius: 4,
                }}
              />

              {/* Navigation arrows */}
              {currentIndex > 0 && (
                <IconButton
                  onClick={() => handleNav(-1)}
                  sx={{
                    position: "absolute",
                    left: 0,
                    top: "50%",
                    transform: "translateY(-50%)",
                    bgcolor: "background.paper",
                    "&:hover": { bgcolor: "action.hover" },
                  }}
                >
                  <NavigateBeforeIcon />
                </IconButton>
              )}
              {currentIndex < images.length - 1 && (
                <IconButton
                  onClick={() => handleNav(1)}
                  sx={{
                    position: "absolute",
                    right: 0,
                    top: "50%",
                    transform: "translateY(-50%)",
                    bgcolor: "background.paper",
                    "&:hover": { bgcolor: "action.hover" },
                  }}
                >
                  <NavigateNextIcon />
                </IconButton>
              )}
            </Box>

            {/* Metadata panel */}
            <Box sx={{ width: 250, flexShrink: 0 }}>
              {/* Health score badge if analyzed and health scoring is enabled */}
              {health && healthScoringEnabled && (
                <>
                  <Box
                    sx={{
                      display: "flex",
                      justifyContent: "center",
                      mb: 1,
                    }}
                  >
                    <HealthScoreBadge
                      score={health.score}
                      grade={health.grade}
                      size="small"
                    />
                  </Box>
                  <Divider sx={{ my: 1 }} />
                </>
              )}

              <Typography variant="subtitle2" gutterBottom>
                Details
              </Typography>
              <Typography variant="body2" color="text.secondary">
                Size: {formatSize(selectedImage.size)}
              </Typography>
              <Typography variant="body2" color="text.secondary">
                Dimensions: {selectedImage.dimensions.width} x{" "}
                {selectedImage.dimensions.height}
              </Typography>
              <Typography variant="body2" color="text.secondary">
                Uploaded:{" "}
                {new Date(selectedImage.uploaded_at).toLocaleDateString()}
              </Typography>

              <Divider sx={{ my: 1.5 }} />
              <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", mb: 0.5 }}>
                <Typography variant="subtitle2">
                  Environment
                </Typography>
                {!editingMeta ? (
                  <IconButton size="small" onClick={handleStartEditMeta} title="Edit pH / Temperature">
                    <EditIcon fontSize="small" />
                  </IconButton>
                ) : (
                  <Box sx={{ display: "flex", gap: 0.5 }}>
                    <IconButton size="small" onClick={handleSaveMeta} disabled={savingMeta} title="Save">
                      <SaveIcon fontSize="small" />
                    </IconButton>
                    <IconButton size="small" onClick={() => setEditingMeta(false)} title="Cancel">
                      <CloseIcon fontSize="small" />
                    </IconButton>
                  </Box>
                )}
              </Box>
              {editingMeta ? (
                <Box sx={{ display: "flex", flexDirection: "column", gap: 1 }}>
                  <TextField
                    label="pH"
                    size="small"
                    type="number"
                    inputProps={{ step: 0.1, min: 0, max: 14 }}
                    value={editPh}
                    onChange={(e) => setEditPh(e.target.value)}
                  />
                  <TextField
                    label="Temperature (°C)"
                    size="small"
                    type="number"
                    inputProps={{ step: 0.1 }}
                    value={editTemp}
                    onChange={(e) => setEditTemp(e.target.value)}
                  />
                </Box>
              ) : (
                <>
                  <Typography variant="body2" color="text.secondary">
                    pH: {selectedImage.ph ?? "—"}
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    Temperature: {selectedImage.temperature != null ? `${selectedImage.temperature}°C` : "—"}
                  </Typography>
                </>
              )}

              {selectedImage.metadata_json && (
                <>
                  <Divider sx={{ my: 1.5 }} />
                  <Typography variant="subtitle2" gutterBottom>
                    EXIF Data
                  </Typography>
                  {Object.entries(selectedImage.metadata_json).map(
                    ([key, val]) => (
                      <Typography
                        key={key}
                        variant="body2"
                        color="text.secondary"
                      >
                        {key}: {String(val)}
                      </Typography>
                    )
                  )}
                </>
              )}
            </Box>
          </Box>
        )}
      </DialogContent>
      <DialogActions>
        {confirmDelete ? (
          <>
            <Typography variant="body2" color="error" sx={{ mr: 1 }}>
              Permanently delete this image?
            </Typography>
            <Button onClick={() => setConfirmDelete(false)}>Cancel</Button>
            <Button
              variant="contained"
              color="error"
              onClick={handleDelete}
            >
              Confirm Delete
            </Button>
          </>
        ) : (
          <Box sx={{ display: "flex", gap: 1 }}>
            {!hasSegmentation && selectedImage && (
              <Button
                startIcon={<BiotechIcon />}
                onClick={handleAnalyze}
                disabled={batchRunning}
              >
                Analyze
              </Button>
            )}
            <Button
              startIcon={<DeleteIcon />}
              color="error"
              onClick={() => setConfirmDelete(true)}
            >
              Delete
            </Button>
          </Box>
        )}
      </DialogActions>
    </Dialog>
  );
}
