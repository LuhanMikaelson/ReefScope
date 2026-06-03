import { useCallback, useMemo, useState } from "react";
import Accordion from "@mui/material/Accordion";
import AccordionDetails from "@mui/material/AccordionDetails";
import AccordionSummary from "@mui/material/AccordionSummary";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Slider from "@mui/material/Slider";
import Typography from "@mui/material/Typography";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import RestoreIcon from "@mui/icons-material/Restore";
import SaveIcon from "@mui/icons-material/Save";
import TuneIcon from "@mui/icons-material/Tune";
import type { EcologicalFactors } from "../../types/analysis";
import {
  computeHealthScore,
  gradeFromScore,
  DEFAULT_WEIGHTS,
} from "../../utils/healthScoring";
import HealthScoreBadge from "./HealthScoreBadge";

const FACTOR_CONFIG = [
  { key: "live_coral", label: "Live Coral", color: "#4caf50" },
  { key: "bleached_coral", label: "Bleached Coral", color: "#ff9800" },
  { key: "dead_coral", label: "Dead Coral", color: "#f44336" },
  { key: "algae", label: "Algae", color: "#8bc34a" },
  { key: "cot", label: "Crown of Thorns", color: "#e91e63" },
  { key: "other_organisms", label: "Other Organisms", color: "#2196f3" },
];

interface WeightConfigPanelProps {
  projectId: string;
  currentWeights: Record<string, number> | null;
  factors: EcologicalFactors | null;
  onSave: (weights: Record<string, number>) => void;
  saving?: boolean;
}

export default function WeightConfigPanel({
  currentWeights,
  factors,
  onSave,
  saving = false,
}: WeightConfigPanelProps) {
  const savedWeights = currentWeights ?? DEFAULT_WEIGHTS;
  const [weights, setWeights] = useState<Record<string, number>>(
    () => ({ ...savedWeights })
  );

  const handleSliderChange = useCallback((key: string, value: number) => {
    setWeights((prev) => ({
      ...prev,
      [key]: Math.round(value * 10) / 10,
    }));
  }, []);

  const handleReset = useCallback(() => {
    setWeights({ ...DEFAULT_WEIGHTS });
  }, []);

  const handleSave = useCallback(() => {
    onSave(weights);
  }, [onSave, weights]);

  const hasChanges = useMemo(() => {
    return FACTOR_CONFIG.some(
      ({ key }) => weights[key] !== savedWeights[key]
    );
  }, [weights, savedWeights]);

  const preview = useMemo(() => {
    if (!factors) return null;
    const score = computeHealthScore(factors, weights);
    const grade = gradeFromScore(score);
    return { score, grade };
  }, [factors, weights]);

  return (
    <Accordion defaultExpanded={false} sx={{ mb: 2 }}>
      <AccordionSummary expandIcon={<ExpandMoreIcon />}>
        <TuneIcon sx={{ mr: 1, color: "text.secondary" }} />
        <Typography variant="subtitle2">Weight Configuration</Typography>
      </AccordionSummary>
      <AccordionDetails>
        <Box sx={{ display: "flex", gap: 4 }}>
          {/* Sliders */}
          <Box sx={{ flex: 1 }}>
            {FACTOR_CONFIG.map(({ key, label, color }) => (
              <Box
                key={key}
                sx={{
                  display: "flex",
                  alignItems: "center",
                  gap: 2,
                  mb: 1.5,
                }}
              >
                <Typography
                  variant="body2"
                  sx={{ minWidth: 130, color }}
                  fontWeight="medium"
                >
                  {label}
                </Typography>
                <Slider
                  value={weights[key]}
                  onChange={(_, v) =>
                    handleSliderChange(key, v as number)
                  }
                  min={-2}
                  max={2}
                  step={0.1}
                  size="small"
                  sx={{
                    flex: 1,
                    color,
                    "& .MuiSlider-track": { color },
                    "& .MuiSlider-thumb": { color },
                  }}
                  valueLabelDisplay="auto"
                />
                <Typography
                  variant="body2"
                  sx={{ minWidth: 40, textAlign: "right" }}
                  fontWeight="bold"
                >
                  {weights[key] >= 0 ? "+" : ""}
                  {weights[key].toFixed(1)}
                </Typography>
              </Box>
            ))}
          </Box>

          {/* Live preview */}
          {preview && (
            <Box
              sx={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                minWidth: 140,
                pl: 2,
                borderLeft: 1,
                borderColor: "divider",
              }}
            >
              <Typography variant="caption" color="text.secondary" gutterBottom>
                Score Preview
              </Typography>
              <HealthScoreBadge score={preview.score} grade={preview.grade} />
            </Box>
          )}
        </Box>

        {/* Actions */}
        <Box sx={{ display: "flex", justifyContent: "flex-end", gap: 1, mt: 2 }}>
          <Button
            size="small"
            startIcon={<RestoreIcon />}
            onClick={handleReset}
            disabled={saving}
          >
            Reset to Defaults
          </Button>
          <Button
            size="small"
            variant="contained"
            startIcon={<SaveIcon />}
            onClick={handleSave}
            disabled={saving || !hasChanges}
          >
            {saving ? "Saving..." : "Save Weights"}
          </Button>
        </Box>
      </AccordionDetails>
    </Accordion>
  );
}
