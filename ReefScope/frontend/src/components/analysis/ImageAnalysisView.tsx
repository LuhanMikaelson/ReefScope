import { useEffect, useState } from "react";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import CircularProgress from "@mui/material/CircularProgress";
import Divider from "@mui/material/Divider";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Typography from "@mui/material/Typography";
import CalculateIcon from "@mui/icons-material/Calculate";
import { useDispatch, useSelector } from "react-redux";
import type { AppDispatch, RootState } from "../../store";
import { fetchImageSegmentation } from "../../store/slices/analysisSlice";
import CoverageChart from "./CoverageChart";
import HealthScoreBadge from "./HealthScoreBadge";
import AlertPanel from "./AlertPanel";
import { assessImageHealth } from "../../utils/healthScoring";

interface ImageAnalysisViewProps {
  imageId: string;
  imageBase64: string;
  healthScoringEnabled?: boolean;
}

export default function ImageAnalysisView({
  imageId,
  imageBase64,
  healthScoringEnabled = false,
}: ImageAnalysisViewProps) {
  const dispatch = useDispatch<AppDispatch>();
  const { currentSegmentation, currentOverlay, segmentationLoading } =
    useSelector((state: RootState) => state.analysis);

  const [viewMode, setViewMode] = useState<"original" | "overlay">("overlay");
  const [showHealth, setShowHealth] = useState(false);

  useEffect(() => {
    dispatch(fetchImageSegmentation(imageId));
  }, [dispatch, imageId]);

  if (segmentationLoading || !currentSegmentation) {
    return (
      <Box sx={{ display: "flex", justifyContent: "center", py: 4 }}>
        <CircularProgress />
      </Box>
    );
  }

  const health = assessImageHealth(imageId, currentSegmentation.coverage);

  return (
    <Box sx={{ display: "flex", gap: 2 }}>
      {/* Image with overlay toggle */}
      <Box sx={{ flex: 1, textAlign: "center" }}>
        <ToggleButtonGroup
          value={viewMode}
          exclusive
          onChange={(_, v) => v && setViewMode(v)}
          size="small"
          sx={{ mb: 1 }}
        >
          <ToggleButton value="original">Original</ToggleButton>
          <ToggleButton value="overlay">Analysis</ToggleButton>
        </ToggleButtonGroup>

        {viewMode === "original" ? (
          <img
            src={`data:image/png;base64,${imageBase64}`}
            alt="Original"
            style={{ maxWidth: "100%", maxHeight: 400, objectFit: "contain", borderRadius: 4 }}
          />
        ) : currentOverlay ? (
          <Box sx={{ position: "relative", display: "inline-block" }}>
            <img
              src={`data:image/png;base64,${imageBase64}`}
              alt="Original"
              style={{ maxWidth: "100%", maxHeight: 400, objectFit: "contain", borderRadius: 4 }}
            />
            <img
              src={`data:image/png;base64,${currentOverlay}`}
              alt="Overlay"
              style={{
                position: "absolute",
                inset: 0,
                width: "100%",
                height: "100%",
                objectFit: "contain",
                opacity: 0.6,
                borderRadius: 4,
              }}
            />
          </Box>
        ) : (
          <Typography variant="body2" color="text.secondary">
            Overlay not available
          </Typography>
        )}
      </Box>

      {/* Side panel: health + chart */}
      <Box sx={{ width: 280, flexShrink: 0 }}>
        {(healthScoringEnabled || showHealth) ? (
          <>
            <Box sx={{ display: "flex", justifyContent: "center", mb: 1 }}>
              <HealthScoreBadge score={health.score} grade={health.grade} />
            </Box>
            <Divider sx={{ my: 1.5 }} />
          </>
        ) : (
          <Box sx={{ mb: 1.5 }}>
            <Button
              size="small"
              variant="outlined"
              startIcon={<CalculateIcon />}
              fullWidth
              onClick={() => setShowHealth(true)}
            >
              Calculate Health Score
            </Button>
          </Box>
        )}

        <Typography variant="subtitle2" gutterBottom>
          Coverage
        </Typography>
        <CoverageChart coverage={currentSegmentation.coverage} height={200} />

        <Divider sx={{ my: 1.5 }} />

        {(healthScoringEnabled || showHealth) && (
          <>
            <Typography variant="subtitle2" gutterBottom>
              Alerts
            </Typography>
            <AlertPanel alerts={health.alerts} />
          </>
        )}

        <Divider sx={{ my: 1.5 }} />

        <Typography variant="body2" color="text.secondary">
          Mode: {currentSegmentation.inference_mode}
        </Typography>
        <Typography variant="body2" color="text.secondary">
          Processing: {currentSegmentation.processing_time}ms
        </Typography>
      </Box>
    </Box>
  );
}
