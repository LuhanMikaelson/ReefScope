import { useCallback, useEffect, useState } from "react";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Checkbox from "@mui/material/Checkbox";
import CircularProgress from "@mui/material/CircularProgress";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import FormControlLabel from "@mui/material/FormControlLabel";
import Radio from "@mui/material/Radio";
import RadioGroup from "@mui/material/RadioGroup";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { saveAs } from "file-saver";
import { useDispatch, useSelector } from "react-redux";
import type { AppDispatch, RootState } from "../../store";
import {
  checkExistingReport,
  clearExistingCheck,
  clearReportError,
  generateReport,
  fetchReport,
  fetchReports,
} from "../../store/slices/reportSlice";
import {
  analyzeImages,
  fetchProjectSegmentations,
  fetchProjectHealth,
} from "../../store/slices/analysisSlice";
import {
  setDefaultInferenceMode,
  setInferenceModePicked,
} from "../../store/slices/settingsSlice";
import { exportReport } from "../../api/reportApi";
import type { ReportGenerateRequest, ReportType } from "../../types/report";
import type { Project } from "../../types/project";
import type { InferenceMode } from "../../types/inference";
import ReportOverwriteDialog from "./ReportOverwriteDialog";
import InferenceModeGateDialog from "../analysis/InferenceModeGateDialog";
import { HFTokenDialog } from "../settings/HFTokenDialog";

interface ReportGenerateDialogProps {
  open: boolean;
  onClose: () => void;
  projectId: string;
  children: Project[];
  preselectedImageIds?: string[];
  analyzedImageIds?: Set<string>;
}

export default function ReportGenerateDialog({
  open,
  onClose,
  projectId,
  children,
  preselectedImageIds,
  analyzedImageIds,
}: ReportGenerateDialogProps) {
  const dispatch = useDispatch<AppDispatch>();
  const { generating, existingCheck, error } = useSelector(
    (state: RootState) => state.reports
  );
  const defaultMode = useSelector(
    (state: RootState) => state.settings.defaultInferenceMode
  );
  const inferenceModePicked = useSelector(
    (state: RootState) => state.settings.inferenceModePicked
  );
  const hfTokenIsSet = useSelector(
    (state: RootState) => state.settings.hfToken.isSet
  );

  const [reportType, setReportType] = useState<ReportType>("project");
  const [dateStart, setDateStart] = useState("");
  const [dateEnd, setDateEnd] = useState("");
  const [selectedSubprojects, setSelectedSubprojects] = useState<string[]>([]);
  const [overwriteOpen, setOverwriteOpen] = useState(false);
  const [success, setSuccess] = useState(false);

  // Unanalyzed images flow
  const [unanalyzedIds, setUnanalyzedIds] = useState<string[]>([]);
  const [showUnanalyzedPrompt, setShowUnanalyzedPrompt] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [gateOpen, setGateOpen] = useState(false);
  const [tokenDialogOpen, setTokenDialogOpen] = useState(false);
  const [tokenDialogMode, setTokenDialogMode] = useState<"tutorial" | "input">("tutorial");

  const isImageSelection = (preselectedImageIds?.length ?? 0) > 0;

  useEffect(() => {
    if (!open) {
      setSuccess(false);
      setUnanalyzedIds([]);
      setShowUnanalyzedPrompt(false);
      setAnalyzing(false);
      setGateOpen(false);
      dispatch(clearExistingCheck());
    }
  }, [open, dispatch]);

  useEffect(() => {
    if (open && isImageSelection) {
      setReportType("image" as ReportType);
    }
  }, [open, isImageSelection]);

  const toggleSubproject = (id: string) => {
    setSelectedSubprojects((prev) =>
      prev.includes(id) ? prev.filter((s) => s !== id) : [...prev, id]
    );
  };

  const buildRequest = useCallback(
    (imageIdOverride?: string[]): ReportGenerateRequest => {
      if (isImageSelection) {
        return {
          report_type: "image",
          image_ids: imageIdOverride ?? preselectedImageIds,
        };
      }
      const req: ReportGenerateRequest = { report_type: reportType };
      if (dateStart) req.date_range_start = dateStart;
      if (dateEnd) req.date_range_end = dateEnd;
      if (reportType === "project" && selectedSubprojects.length > 0) {
        req.included_subproject_ids = selectedSubprojects;
      }
      return req;
    },
    [isImageSelection, preselectedImageIds, reportType, dateStart, dateEnd, selectedSubprojects]
  );

  const doGenerate = useCallback(
    async (imageIdOverride?: string[]) => {
      setOverwriteOpen(false);
      dispatch(clearReportError());
      const req = buildRequest(imageIdOverride);
      try {
        const result = await dispatch(
          generateReport({ projectId, request: req })
        ).unwrap();
        dispatch(fetchReports(projectId));
        dispatch(fetchReport(result.id));
        setSuccess(true);
      } catch {
        // error stored in Redux state.reports.error, displayed via Alert
      }
    },
    [dispatch, projectId, buildRequest]
  );

  const runAnalysisThenGenerate = useCallback(
    async (mode: InferenceMode) => {
      setAnalyzing(true);
      try {
        await dispatch(
          analyzeImages({ projectId, imageIds: unanalyzedIds, mode })
        ).unwrap();
      } catch {
        // analysis errors will surface through the analysisSlice; still try to generate
      }
      dispatch(fetchProjectSegmentations(projectId));
      dispatch(fetchProjectHealth(projectId));
      setAnalyzing(false);
      setShowUnanalyzedPrompt(false);
      await doGenerate();
    },
    [dispatch, projectId, unanalyzedIds, doGenerate]
  );

  const handleAnalyzeThenGenerate = useCallback(() => {
    if (!inferenceModePicked) {
      setGateOpen(true);
    } else {
      runAnalysisThenGenerate(defaultMode);
    }
  }, [inferenceModePicked, defaultMode, runAnalysisThenGenerate]);

  const handleSkipAndGenerate = useCallback(async () => {
    const analyzedOnly = (preselectedImageIds ?? []).filter(
      (id) => analyzedImageIds?.has(id)
    );
    if (analyzedOnly.length === 0) {
      // Nothing to report — keep prompt visible, error shown via Alert below
      return;
    }
    setShowUnanalyzedPrompt(false);
    await doGenerate(analyzedOnly);
  }, [preselectedImageIds, analyzedImageIds, doGenerate]);

  const handleGenerate = useCallback(async () => {
    if (isImageSelection) {
      // Check for unanalyzed images before hitting the API
      if (analyzedImageIds) {
        const missing = (preselectedImageIds ?? []).filter(
          (id) => !analyzedImageIds.has(id)
        );
        if (missing.length > 0) {
          setUnanalyzedIds(missing);
          setShowUnanalyzedPrompt(true);
          return;
        }
      }
      await doGenerate();
      return;
    }
    const result = await dispatch(
      checkExistingReport({ projectId, reportType })
    ).unwrap();

    if (result.exists) {
      setOverwriteOpen(true);
    } else {
      await doGenerate();
    }
  }, [
    dispatch,
    projectId,
    reportType,
    isImageSelection,
    analyzedImageIds,
    preselectedImageIds,
    doGenerate,
  ]);

  // InferenceModeGate callbacks
  const handleGateConfirm = useCallback(
    (mode: InferenceMode) => {
      dispatch(setDefaultInferenceMode(mode));
      dispatch(setInferenceModePicked(true));
      setGateOpen(false);
      runAnalysisThenGenerate(mode);
    },
    [dispatch, runAnalysisThenGenerate]
  );

  const handleNeedToken = useCallback(() => {
    setGateOpen(false);
    setTokenDialogMode("tutorial");
    setTokenDialogOpen(true);
  }, []);

  const handleTokenSaved = useCallback(() => {
    setTokenDialogOpen(false);
    setTokenDialogMode("tutorial");
    dispatch(setDefaultInferenceMode("online"));
    dispatch(setInferenceModePicked(true));
    runAnalysisThenGenerate("online");
  }, [dispatch, runAnalysisThenGenerate]);

  const handleExportExisting = useCallback(async () => {
    if (existingCheck?.report_id) {
      try {
        const blob = await exportReport(existingCheck.report_id, "json");
        saveAs(blob, `reefscope_report_existing.json`);
      } catch {
        // handled by interceptor
      }
    }
    setOverwriteOpen(false);
  }, [existingCheck]);

  const allUnanalyzed =
    showUnanalyzedPrompt &&
    (preselectedImageIds ?? []).every((id) => !analyzedImageIds?.has(id));

  const isBusy = generating || analyzing;

  return (
    <>
      <Dialog open={open} onClose={isBusy ? undefined : onClose} maxWidth="sm" fullWidth>
        <DialogTitle>
          {isImageSelection ? "Generate Image Report" : "Generate Report"}
        </DialogTitle>
        <DialogContent>
          {success ? (
            <Alert severity="success" sx={{ mt: 1 }}>
              Report generated successfully! View it in the Reports tab.
            </Alert>
          ) : (
            <Box sx={{ display: "flex", flexDirection: "column", gap: 2, mt: 1 }}>
              {isImageSelection ? (
                showUnanalyzedPrompt ? (
                  <>
                    {allUnanalyzed ? (
                      <Alert severity="error">
                        None of the selected images have been analyzed. Analyze
                        them first, or go back and select analyzed images.
                      </Alert>
                    ) : (
                      <Alert severity="warning">
                        <strong>{unanalyzedIds.length}</strong> of your{" "}
                        {preselectedImageIds!.length} selected images{" "}
                        {unanalyzedIds.length === 1 ? "has" : "have"} not been
                        analyzed yet and cannot be included in a report.
                      </Alert>
                    )}
                    <Box sx={{ display: "flex", flexDirection: "column", gap: 1 }}>
                      <Button
                        variant="contained"
                        onClick={handleAnalyzeThenGenerate}
                        disabled={analyzing}
                        startIcon={analyzing ? <CircularProgress size={16} /> : null}
                      >
                        {analyzing
                          ? "Analyzing…"
                          : `Analyze ${unanalyzedIds.length} missing & generate`}
                      </Button>
                      <Button
                        variant="outlined"
                        onClick={handleSkipAndGenerate}
                        disabled={analyzing || allUnanalyzed}
                      >
                        Skip unanalyzed & generate with{" "}
                        {(preselectedImageIds?.length ?? 0) - unanalyzedIds.length} analyzed
                      </Button>
                    </Box>
                  </>
                ) : (
                  <Alert severity="info" sx={{ alignItems: "center" }}>
                    Generating report for{" "}
                    <strong>{preselectedImageIds!.length}</strong> selected image
                    {preselectedImageIds!.length > 1 ? "s" : ""}.
                  </Alert>
                )
              ) : (
                <>
                  <Typography variant="subtitle2">Report Type</Typography>
                  <RadioGroup
                    value={reportType}
                    onChange={(e) => setReportType(e.target.value as ReportType)}
                    row
                  >
                    <FormControlLabel
                      value="subproject"
                      control={<Radio />}
                      label="Subproject"
                    />
                    <FormControlLabel
                      value="project"
                      control={<Radio />}
                      label="Project"
                    />
                  </RadioGroup>

                  <Typography variant="subtitle2">
                    Date Range (optional)
                  </Typography>
                  <Box sx={{ display: "flex", gap: 2 }}>
                    <TextField
                      label="Start"
                      type="date"
                      size="small"
                      value={dateStart}
                      onChange={(e) => setDateStart(e.target.value)}
                      slotProps={{ inputLabel: { shrink: true } }}
                    />
                    <TextField
                      label="End"
                      type="date"
                      size="small"
                      value={dateEnd}
                      onChange={(e) => setDateEnd(e.target.value)}
                      slotProps={{ inputLabel: { shrink: true } }}
                    />
                  </Box>

                  {reportType === "project" && children.length > 0 && (
                    <>
                      <Typography variant="subtitle2">
                        Include Subprojects (leave unchecked for all)
                      </Typography>
                      <Box sx={{ display: "flex", flexDirection: "column", ml: 1 }}>
                        {children.map((child) => (
                          <FormControlLabel
                            key={child.id}
                            control={
                              <Checkbox
                                checked={selectedSubprojects.includes(child.id)}
                                onChange={() => toggleSubproject(child.id)}
                                size="small"
                              />
                            }
                            label={child.name}
                          />
                        ))}
                      </Box>
                    </>
                  )}
                </>
              )}

              {error && <Alert severity="error">{error}</Alert>}
            </Box>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose} disabled={isBusy}>
            {success ? "Close" : "Cancel"}
          </Button>
          {!success && !showUnanalyzedPrompt && (
            <Button
              variant="contained"
              onClick={handleGenerate}
              disabled={isBusy}
              startIcon={isBusy ? <CircularProgress size={16} /> : null}
            >
              {generating ? "Generating..." : "Generate"}
            </Button>
          )}
        </DialogActions>
      </Dialog>

      <ReportOverwriteDialog
        open={overwriteOpen}
        onClose={() => setOverwriteOpen(false)}
        onOverwrite={doGenerate}
        onExportExisting={handleExportExisting}
        generatedAt={existingCheck?.generated_at ?? null}
      />

      <InferenceModeGateDialog
        open={gateOpen}
        onConfirm={handleGateConfirm}
        onNeedToken={handleNeedToken}
        hfTokenIsSet={hfTokenIsSet}
      />

      <HFTokenDialog
        open={tokenDialogOpen}
        onClose={() => {
          setTokenDialogOpen(false);
          setTokenDialogMode("tutorial");
        }}
        mode={tokenDialogMode}
        onSwitchToInput={() => setTokenDialogMode("input")}
        onTokenSaved={handleTokenSaved}
      />
    </>
  );
}
