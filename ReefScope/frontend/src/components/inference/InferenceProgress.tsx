import Box from "@mui/material/Box";
import LinearProgress from "@mui/material/LinearProgress";
import Typography from "@mui/material/Typography";
import Alert from "@mui/material/Alert";
import { useSelector } from "react-redux";
import type { RootState } from "../../store";

export default function InferenceProgress() {
  const { status, progress, error } = useSelector(
    (state: RootState) => state.inference
  );

  if (status === "idle" || status === "completed") return null;

  const percentage = Math.round(progress * 100);

  const statusText =
    status === "uploading"
      ? "Uploading image..."
      : status === "processing"
        ? `Segmenting... ${percentage}%`
        : "";

  return (
    <Box sx={{ width: "100%", mt: 2 }}>
      {status === "failed" && error ? (
        <Alert severity="error">{error}</Alert>
      ) : (
        <>
          <Box sx={{ display: "flex", justifyContent: "space-between", mb: 0.5 }}>
            <Typography variant="body2" color="text.secondary">
              {statusText}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              {percentage}%
            </Typography>
          </Box>
          <LinearProgress
            variant={status === "uploading" ? "indeterminate" : "determinate"}
            value={percentage}
          />
        </>
      )}
    </Box>
  );
}
