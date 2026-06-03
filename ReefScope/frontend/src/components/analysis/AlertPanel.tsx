import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import type { HealthAlert } from "../../types/analysis";

interface AlertPanelProps {
  alerts: HealthAlert[];
}

export default function AlertPanel({ alerts }: AlertPanelProps) {
  if (alerts.length === 0) {
    return (
      <Typography variant="body2" color="text.secondary">
        No alerts detected
      </Typography>
    );
  }

  return (
    <Box sx={{ display: "flex", flexDirection: "column", gap: 1 }}>
      {alerts.map((alert, i) => (
        <Alert
          key={i}
          severity={alert.level === "critical" ? "error" : "warning"}
          variant="outlined"
        >
          {alert.message}
        </Alert>
      ))}
    </Box>
  );
}
