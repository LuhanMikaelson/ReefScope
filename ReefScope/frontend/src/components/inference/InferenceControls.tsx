import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import CircularProgress from "@mui/material/CircularProgress";
import Chip from "@mui/material/Chip";
import CloudIcon from "@mui/icons-material/Cloud";
import ComputerIcon from "@mui/icons-material/Computer";
import PlayArrowIcon from "@mui/icons-material/PlayArrow";
import DownloadIcon from "@mui/icons-material/Download";
import { useSelector, useDispatch } from "react-redux";
import type { RootState, AppDispatch } from "../../store";
import {
  setMode,
  loadModel,
  runInference,
  fetchModelStatus,
} from "../../store/slices/inferenceSlice";
import { showSnackbar } from "../../store/slices/uiSlice";
import type { InferenceMode } from "../../types/inference";
import { useEffect } from "react";

interface Props {
  file: File | null;
}

export default function InferenceControls({ file }: Props) {
  const dispatch = useDispatch<AppDispatch>();
  const { mode, modelStatus, modelLoading, status } = useSelector(
    (state: RootState) => state.inference
  );

  useEffect(() => {
    dispatch(fetchModelStatus());
  }, [dispatch]);

  const handleModeChange = (
    _: React.MouseEvent<HTMLElement>,
    newMode: InferenceMode | null
  ) => {
    if (newMode) dispatch(setMode(newMode));
  };

  const handleLoadModel = async () => {
    try {
      await dispatch(loadModel()).unwrap();
      dispatch(fetchModelStatus());
      dispatch(
        showSnackbar({ message: "Model loaded successfully", severity: "success" })
      );
    } catch {
      dispatch(
        showSnackbar({ message: "Failed to load model", severity: "error" })
      );
    }
  };

  const handleRun = () => {
    if (!file) return;
    dispatch(runInference({ file, mode }));
  };

  const isRunning = status === "uploading" || status === "processing";
  const canRun =
    file &&
    !isRunning &&
    (mode === "online" || modelStatus?.loaded);

  return (
    <Box sx={{ display: "flex", alignItems: "center", gap: 2, flexWrap: "wrap" }}>
      <ToggleButtonGroup
        value={mode}
        exclusive
        onChange={handleModeChange}
        size="small"
      >
        <ToggleButton value="offline">
          <ComputerIcon sx={{ mr: 0.5 }} />
          Offline
        </ToggleButton>
        <ToggleButton value="online">
          <CloudIcon sx={{ mr: 0.5 }} />
          Online
        </ToggleButton>
      </ToggleButtonGroup>

      {mode === "offline" && (
        <>
          <Chip
            label={modelStatus?.loaded ? "Model Loaded" : "Model Not Loaded"}
            color={modelStatus?.loaded ? "success" : "default"}
            size="small"
          />
          {modelStatus?.loaded && modelStatus.device && (
            <Chip
              label={modelStatus.device.toUpperCase()}
              variant="outlined"
              size="small"
            />
          )}
          {!modelStatus?.loaded && (
            <Button
              variant="outlined"
              size="small"
              onClick={handleLoadModel}
              disabled={modelLoading}
              startIcon={
                modelLoading ? (
                  <CircularProgress size={16} />
                ) : (
                  <DownloadIcon />
                )
              }
            >
              {modelLoading ? "Loading..." : "Load Model"}
            </Button>
          )}
        </>
      )}

      <Button
        variant="contained"
        onClick={handleRun}
        disabled={!canRun}
        startIcon={
          isRunning ? <CircularProgress size={16} color="inherit" /> : <PlayArrowIcon />
        }
      >
        {isRunning ? "Processing..." : "Run Segmentation"}
      </Button>
    </Box>
  );
}
