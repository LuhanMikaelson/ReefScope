import { useCallback, useEffect, useState } from "react";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Checkbox from "@mui/material/Checkbox";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import FormControlLabel from "@mui/material/FormControlLabel";
import LinearProgress from "@mui/material/LinearProgress";
import List from "@mui/material/List";
import ListItem from "@mui/material/ListItem";
import ListItemText from "@mui/material/ListItemText";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Typography from "@mui/material/Typography";
import Alert from "@mui/material/Alert";
import { useDispatch, useSelector } from "react-redux";
import type { AppDispatch, RootState } from "../../store";
import {
  analyzeImages,
  cancelBatchAnalysis,
  fetchProjectSegmentations,
  fetchProjectHealth,
  clearBatchStatus,
} from "../../store/slices/analysisSlice";
import {
  setDefaultInferenceMode,
  setInferenceModePicked,
} from "../../store/slices/settingsSlice";
import type { ImageListItem } from "../../types/project";
import InferenceModeGateDialog from "./InferenceModeGateDialog";
import { HFTokenDialog } from "../settings/HFTokenDialog";
import type { InferenceMode } from "../../types/inference";

interface BatchAnalysisDialogProps {
  open: boolean;
  onClose: () => void;
  projectId: string;
  images: ImageListItem[];
  analyzedImageIds: Set<string>;
  preSelectedIds?: Set<string>;
}

export default function BatchAnalysisDialog({
  open,
  onClose,
  projectId,
  images,
  analyzedImageIds,
  preSelectedIds,
}: BatchAnalysisDialogProps) {
  const dispatch = useDispatch<AppDispatch>();
  const { batchRunning, batchStatus } = useSelector(
    (state: RootState) => state.analysis
  );
  const inferenceModePicked = useSelector(
    (state: RootState) => state.settings.inferenceModePicked
  );
  const defaultMode = useSelector(
    (state: RootState) => state.settings.defaultInferenceMode
  );
  const hfTokenIsSet = useSelector(
    (state: RootState) => state.settings.hfToken.isSet
  );

  const [gateOpen, setGateOpen] = useState(false);
  const [tokenDialogOpen, setTokenDialogOpen] = useState(false);
  const [tokenDialogMode, setTokenDialogMode] = useState<"tutorial" | "input">("tutorial");

  const hasPreSelection = preSelectedIds != null && preSelectedIds.size > 0;
  const [selectedIds, setSelectedIds] = useState<Set<string>>(
    hasPreSelection ? new Set(preSelectedIds) : new Set()
  );
  const [analyzeAll, setAnalyzeAll] = useState(!hasPreSelection);
  // "skip" = only unanalyzed images, "reanalyze" = include already analyzed
  const [reanalyzeChoice, setReanalyzeChoice] = useState<"skip" | "reanalyze">("skip");

  // Sync when preSelectedIds changes (dialog re-opens with new selection)
  // Also clear stale batch status so the dialog always starts in selection mode.
  useEffect(() => {
    if (!open) return;
    dispatch(clearBatchStatus());
    setReanalyzeChoice("skip");
    if (preSelectedIds && preSelectedIds.size > 0) {
      setSelectedIds(new Set(preSelectedIds));
      setAnalyzeAll(false);
    } else {
      setSelectedIds(new Set());
      setAnalyzeAll(true);
    }
  }, [preSelectedIds, open, dispatch]);

  const unanalyzedImages = images.filter((img) => !analyzedImageIds.has(img.id));

  // How many of the *currently targeted* images are already analyzed
  const candidateIds = analyzeAll ? images.map((i) => i.id) : Array.from(selectedIds);
  const alreadyAnalyzedInSelection = candidateIds.filter((id) => analyzedImageIds.has(id));
  const alreadyAnalyzedCount = alreadyAnalyzedInSelection.length;
  const showReanalyzePrompt = alreadyAnalyzedCount > 0;

  const effectiveIds = analyzeAll
    ? (reanalyzeChoice === "skip" ? unanalyzedImages.map((i) => i.id) : images.map((i) => i.id))
    : (reanalyzeChoice === "skip"
        ? Array.from(selectedIds).filter((id) => !analyzedImageIds.has(id))
        : Array.from(selectedIds));

  const handleToggle = useCallback((id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const handleStart = useCallback(async (mode?: InferenceMode) => {
    if (effectiveIds.length === 0) return;
    await dispatch(
      analyzeImages({ projectId, imageIds: effectiveIds, mode: mode ?? defaultMode })
    );
    dispatch(fetchProjectSegmentations(projectId));
    dispatch(fetchProjectHealth(projectId));
  }, [dispatch, projectId, effectiveIds, defaultMode]);

  const handleStartClick = useCallback(() => {
    if (!inferenceModePicked) {
      setGateOpen(true);
    } else {
      handleStart();
    }
  }, [inferenceModePicked, handleStart]);

  const handleGateConfirm = useCallback((mode: InferenceMode) => {
    dispatch(setDefaultInferenceMode(mode));
    dispatch(setInferenceModePicked(true));
    setGateOpen(false);
    handleStart(mode);
  }, [dispatch, handleStart]);

  const handleNeedToken = useCallback(() => {
    setGateOpen(false);
    setTokenDialogMode("tutorial");
    setTokenDialogOpen(true);
  }, []);

  // Called after the user successfully saves their token — proceed with online analysis
  const handleTokenSaved = useCallback(() => {
    setTokenDialogOpen(false);
    setTokenDialogMode("tutorial");
    dispatch(setDefaultInferenceMode("online"));
    dispatch(setInferenceModePicked(true));
    handleStart("online");
  }, [dispatch, handleStart]);

  const handleCancel = useCallback(() => {
    if (batchStatus?.task_id) {
      dispatch(
        cancelBatchAnalysis({
          projectId,
          taskId: batchStatus.task_id,
        })
      );
    }
  }, [dispatch, projectId, batchStatus]);

  const progress = batchStatus?.progress ?? 0;
  const isComplete =
    batchStatus?.status === "completed" || batchStatus?.status === "failed";

  return (
    <Dialog open={open} onClose={batchRunning ? undefined : onClose} maxWidth="sm" fullWidth>
      <DialogTitle>Batch Analysis</DialogTitle>
      <DialogContent>
        {batchRunning || (batchStatus && !isComplete) ? (
          /* Running state */
          <Box>
            <Typography variant="body2" sx={{ mb: 1 }}>
              Analyzing images... {batchStatus?.completed_count ?? 0} /{" "}
              {batchStatus?.total_count ?? effectiveIds.length} complete
            </Typography>
            <LinearProgress
              variant="determinate"
              value={progress * 100}
              sx={{ mb: 2, height: 8, borderRadius: 1 }}
            />
            {(batchStatus?.failed_count ?? 0) > 0 && (
              <Alert severity="warning" sx={{ mb: 1 }}>
                {batchStatus!.failed_count} image(s) failed
              </Alert>
            )}
            {batchStatus?.errors?.map((err, i) => (
              <Typography key={i} variant="caption" color="error" display="block">
                {err.image_id?.slice(0, 8)}: {err.error}
              </Typography>
            ))}
          </Box>
        ) : isComplete ? (
          /* Complete state */
          <Box>
            {(() => {
              const allFailed =
                batchStatus?.status === "completed" &&
                (batchStatus.completed_count ?? 0) === 0 &&
                (batchStatus.failed_count ?? 0) > 0;
              const severity =
                batchStatus?.status !== "completed" || allFailed ? "error" : "success";
              const message =
                batchStatus?.status !== "completed"
                  ? "Analysis failed or was cancelled."
                  : allFailed
                  ? `Analysis failed — all ${batchStatus.failed_count} image(s) could not be processed.`
                  : `Analysis complete! ${batchStatus!.completed_count} image(s) processed.`;
              return (
                <Alert severity={severity} sx={{ mb: 2 }}>
                  {message}
                </Alert>
              );
            })()}
            {(batchStatus?.failed_count ?? 0) > 0 &&
              (batchStatus?.completed_count ?? 0) > 0 && (
                <Typography variant="body2" color="text.secondary">
                  {batchStatus!.failed_count} image(s) failed to process.
                </Typography>
              )}
            {batchStatus?.errors?.map((err, i) => (
              <Typography key={i} variant="caption" color="error" display="block">
                {typeof err === "object" && err !== null && "image_id" in err
                  ? `${String(err.image_id).slice(0, 8)}: ${String((err as { error?: unknown }).error ?? err)}`
                  : String(err)}
              </Typography>
            ))}
          </Box>
        ) : (
          /* Selection state */
          <Box>
            {/* Already-analyzed warning + choice */}
            {showReanalyzePrompt && (
              <Alert severity="warning" sx={{ mb: 2 }}>
                <Typography variant="body2" sx={{ fontWeight: 600, mb: 1 }}>
                  {alreadyAnalyzedCount} of {images.length} image{alreadyAnalyzedCount > 1 ? "s have" : " has"} already been analyzed.
                </Typography>
                <Typography variant="body2" sx={{ mb: 1.5 }}>
                  Would you like to skip them or re-analyze?
                </Typography>
                <ToggleButtonGroup
                  value={reanalyzeChoice}
                  exclusive
                  onChange={(_, val) => { if (val) setReanalyzeChoice(val); }}
                  size="small"
                >
                  <ToggleButton value="skip">
                    Skip already analyzed ({candidateIds.length - alreadyAnalyzedCount} remaining)
                  </ToggleButton>
                  <ToggleButton value="reanalyze">
                    Re-analyze all ({candidateIds.length})
                  </ToggleButton>
                </ToggleButtonGroup>
              </Alert>
            )}

            {alreadyAnalyzedCount === 0 && (
              <Typography variant="body2" sx={{ mb: 2 }}>
                {images.length} image{images.length !== 1 ? "s" : ""} ready to analyze.
              </Typography>
            )}

            {defaultMode === "online" && (
              <Alert severity="info" sx={{ mb: 2 }}>
                Online mode runs on a free cloud server — inference may take
                30–90 s per image and the server may need a minute to wake up
                after being idle.
              </Alert>
            )}

            <FormControlLabel
              control={
                <Checkbox
                  checked={analyzeAll}
                  onChange={(_, checked) => setAnalyzeAll(checked)}
                />
              }
              label="Select images manually"
              sx={{ "& .MuiFormControlLabel-label": { fontSize: "0.85rem" } }}
            />

            {!analyzeAll && (
              <List dense sx={{ maxHeight: 260, overflow: "auto" }}>
                {images.map((img) => (
                  <ListItem key={img.id} disablePadding>
                    <FormControlLabel
                      control={
                        <Checkbox
                          checked={selectedIds.has(img.id)}
                          onChange={() => handleToggle(img.id)}
                          size="small"
                        />
                      }
                      label={
                        <ListItemText
                          primary={img.filename}
                          secondary={
                            analyzedImageIds.has(img.id) ? "Already analyzed" : undefined
                          }
                        />
                      }
                    />
                  </ListItem>
                ))}
              </List>
            )}
          </Box>
        )}
      </DialogContent>
      <DialogActions>
        {batchRunning ? (
          <Button color="error" onClick={handleCancel}>
            Cancel Analysis
          </Button>
        ) : isComplete ? (
          <Button onClick={onClose}>Close</Button>
        ) : (
          <>
            <Button onClick={onClose}>Cancel</Button>
            <Button
              variant="contained"
              onClick={handleStartClick}
              disabled={effectiveIds.length === 0}
            >
              Start Analysis ({effectiveIds.length} images)
            </Button>
          </>
        )}
      </DialogActions>

      <InferenceModeGateDialog
        open={gateOpen}
        onConfirm={handleGateConfirm}
        onNeedToken={handleNeedToken}
        hfTokenIsSet={hfTokenIsSet}
      />

      <HFTokenDialog
        open={tokenDialogOpen}
        onClose={() => { setTokenDialogOpen(false); setTokenDialogMode("tutorial"); }}
        mode={tokenDialogMode}
        onSwitchToInput={() => setTokenDialogMode("input")}
        onTokenSaved={handleTokenSaved}
      />
    </Dialog>
  );
}
