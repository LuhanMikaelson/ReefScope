import { useEffect } from "react";
import Box from "@mui/material/Box";
import CircularProgress from "@mui/material/CircularProgress";
import Divider from "@mui/material/Divider";
import Paper from "@mui/material/Paper";
import Typography from "@mui/material/Typography";
import { useDispatch, useSelector } from "react-redux";
import type { AppDispatch, RootState } from "../../store";
import { fetchProjectHealth } from "../../store/slices/analysisSlice";
import HealthScoreBadge from "./HealthScoreBadge";
import AlertPanel from "./AlertPanel";
import { GRADE_COLORS } from "../../utils/healthScoring";

interface HealthDashboardProps {
  projectId: string;
  compact?: boolean;
}

export default function HealthDashboard({ projectId, compact }: HealthDashboardProps) {
  const dispatch = useDispatch<AppDispatch>();
  const { projectHealth, healthLoading } = useSelector(
    (state: RootState) => state.analysis
  );

  useEffect(() => {
    dispatch(fetchProjectHealth(projectId));
  }, [dispatch, projectId]);

  if (healthLoading) {
    return (
      <Box sx={{ display: "flex", justifyContent: "center", py: 4 }}>
        <CircularProgress />
      </Box>
    );
  }

  if (!projectHealth || projectHealth.analyzed_count === 0) {
    return (
      <Box sx={{ textAlign: "center", py: 4 }}>
        <Typography variant="body1" color="text.secondary">
          No images have been analyzed yet.
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
          Use "Analyze All" to run segmentation on project images.
        </Typography>
      </Box>
    );
  }

  const { score_distribution } = projectHealth;

  // Build coverage dict from factors for the chart
  // This is a simplified view — we use factors as pseudo-coverage
  const factorCoverage: Record<string, number> = {};
  const factors = projectHealth.factors;
  if (factors.live_coral > 0) factorCoverage["Live Coral"] = factors.live_coral;
  if (factors.bleached_coral > 0)
    factorCoverage["Bleached Coral"] = factors.bleached_coral;
  if (factors.dead_coral > 0) factorCoverage["Dead Coral"] = factors.dead_coral;
  if (factors.algae > 0) factorCoverage["Algae"] = factors.algae;
  if (factors.cot > 0) factorCoverage["Crown of Thorns"] = factors.cot;
  if (factors.other_organisms > 0)
    factorCoverage["Other Organisms"] = factors.other_organisms;

  if (compact) {
    return (
      <Box sx={{ textAlign: "center" }}>
        <HealthScoreBadge
          score={projectHealth.mean_score}
          grade={projectHealth.grade}
        />
        <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
          {projectHealth.analyzed_count} of {projectHealth.image_count} analyzed
        </Typography>
      </Box>
    );
  }

  return (
    <Box>
      {/* Top row: score + distribution */}
      <Box sx={{ display: "flex", gap: 3, mb: 3, alignItems: "flex-start" }}>
        <Paper sx={{ p: 4, textAlign: "center", flex: 3 }}>
          <Typography variant="subtitle2" gutterBottom>
            Project Health Score
          </Typography>
          <HealthScoreBadge
            score={projectHealth.mean_score}
            grade={projectHealth.grade}
            size="xlarge"
          />
          <Typography
            variant="body2"
            color="text.secondary"
            sx={{ mt: 1 }}
          >
            {projectHealth.analyzed_count} of {projectHealth.image_count}{" "}
            images analyzed
          </Typography>
        </Paper>

        <Box sx={{ display: "flex", flexDirection: "column", gap: 3, flex: 7 }}>
          <Paper sx={{ p: 2 }}>
            <Typography variant="subtitle2" gutterBottom>
              Score Distribution
            </Typography>
            <Box sx={{ display: "flex", gap: 2, mt: 1 }}>
              {(["good", "moderate", "poor"] as const).map((grade) => (
                <Box key={grade} sx={{ textAlign: "center", flex: 1 }}>
                  <Typography
                    variant="h4"
                    fontWeight="bold"
                    sx={{ color: GRADE_COLORS[grade] }}
                  >
                    {score_distribution[grade]}
                  </Typography>
                  <Typography
                    variant="body2"
                    sx={{
                      color: GRADE_COLORS[grade],
                      textTransform: "capitalize",
                    }}
                  >
                    {grade}
                  </Typography>
                </Box>
              ))}
            </Box>

            {/* Distribution bar */}
            <Box
              sx={{
                display: "flex",
                height: 8,
                borderRadius: 1,
                overflow: "hidden",
                mt: 2,
              }}
            >
              {(["good", "moderate", "poor"] as const).map((grade) => {
                const pct =
                  (score_distribution[grade] / projectHealth.analyzed_count) *
                  100;
                return pct > 0 ? (
                  <Box
                    key={grade}
                    sx={{
                      width: `${pct}%`,
                      bgcolor: GRADE_COLORS[grade],
                    }}
                  />
                ) : null;
              })}
            </Box>
          </Paper>

          {/* Ecological factors */}
          <Paper sx={{ p: 2 }}>
            <Typography variant="subtitle2" gutterBottom>
              Average Ecological Factors
            </Typography>
            <Box sx={{ display: "flex", justifyContent: "space-evenly", flexWrap: "wrap" }}>
              {[
                { label: "Live Coral", value: factors.live_coral, color: "#4caf50" },
                { label: "Bleached Coral", value: factors.bleached_coral, color: "#ff9800" },
                { label: "Dead Coral", value: factors.dead_coral, color: "#f44336" },
                { label: "Algae", value: factors.algae, color: "#8bc34a" },
                { label: "Crown of Thorns", value: factors.cot, color: "#e91e63" },
                { label: "Other Organisms", value: factors.other_organisms, color: "#2196f3" },
              ].map((f) => (
                <Box key={f.label} sx={{ textAlign: "center", minWidth: 80 }}>
                  <Typography variant="h6" fontWeight="bold" sx={{ color: f.color }}>
                    {f.value.toFixed(1)}%
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    {f.label}
                  </Typography>
                </Box>
              ))}
            </Box>
          </Paper>
        </Box>
      </Box>

      {/* Alerts */}
      {projectHealth.alerts.length > 0 && (
        <Paper sx={{ p: 2, mb: 3 }}>
          <Typography variant="subtitle2" gutterBottom>
            Alerts
          </Typography>
          <AlertPanel alerts={projectHealth.alerts} />
        </Paper>
      )}

      <Divider sx={{ my: 2 }} />

      {/* Per-image scores */}
      <Typography variant="subtitle2" gutterBottom>
        Image Scores
      </Typography>
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: {
            xs: "repeat(2, 1fr)",
            sm: "repeat(5, 1fr)",
            lg: "repeat(8, 1fr)",
          },
          gap: 1,
        }}
      >
        {projectHealth.image_scores.map((img) => (
          <Paper
            key={img.image_id}
            sx={{
              p: 1,
              display: "flex",
              alignItems: "center",
              gap: 1,
            }}
          >
            <HealthScoreBadge
              score={img.score}
              grade={img.grade}
              size="small"
            />
            <Box>
              <Typography variant="caption" noWrap sx={{ maxWidth: 80, display: "block" }}>
                {img.image_id.slice(0, 8)}...
              </Typography>
              <Typography
                variant="caption"
                sx={{
                  color: GRADE_COLORS[img.grade],
                  textTransform: "capitalize",
                }}
              >
                {img.grade}
              </Typography>
            </Box>
          </Paper>
        ))}
      </Box>
    </Box>
  );
}
