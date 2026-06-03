import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import Button from "@mui/material/Button";
import Paper from "@mui/material/Paper";
import BiotechIcon from "@mui/icons-material/Biotech";
import { useNavigate } from "react-router-dom";

export default function HomePage() {
  const navigate = useNavigate();

  return (
    <Box
      sx={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        minHeight: "60vh",
        textAlign: "center",
      }}
    >
      <Paper elevation={0} sx={{ p: 4, maxWidth: 600 }}>
        <Typography variant="h4" gutterBottom>
          Welcome to ReefScope
        </Typography>
        <Typography variant="body1" color="text.secondary" sx={{ mb: 3 }}>
          A coral reef health monitoring system powered by AI semantic
          segmentation. Upload underwater images to analyze coral coverage,
          detect bleaching, and assess reef health.
        </Typography>
        <Button
          variant="contained"
          size="large"
          startIcon={<BiotechIcon />}
          onClick={() => navigate("/inference")}
        >
          Start Analyzing
        </Button>
      </Paper>
    </Box>
  );
}
