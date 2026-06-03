import { useEffect } from "react";
import Box from "@mui/material/Box";
import Toolbar from "@mui/material/Toolbar";
import Snackbar from "@mui/material/Snackbar";
import Alert from "@mui/material/Alert";
import Typography from "@mui/material/Typography";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import { Outlet } from "react-router-dom";
import { useSelector, useDispatch } from "react-redux";
import type { AppDispatch, RootState } from "../../store";
import { hideSnackbar } from "../../store/slices/uiSlice";
import { fetchHFTokenStatus } from "../../store/slices/settingsSlice";
import TopBar from "./TopBar";

export default function AppShell() {
  const dispatch = useDispatch<AppDispatch>();
  const snackbar = useSelector((state: RootState) => state.ui.snackbar);

  useEffect(() => {
    dispatch(fetchHFTokenStatus());
  }, [dispatch]);

  return (
    <Box sx={{ display: "flex", flexDirection: "column", minHeight: "100vh" }}>
      <TopBar />
      <Box
        component="main"
        sx={{
          flexGrow: 1,
          p: 3,
        }}
      >
        <Toolbar />
        <Outlet />
      </Box>

      {/* Footer */}
      <Box
        component="footer"
        sx={{
          bgcolor: "secondary.main",
          px: 3,
          py: 2.5,
          textAlign: "center",
        }}
      >
        <Typography sx={{ fontSize: "1.5rem", letterSpacing: "0.18em", mb: 0.5 }}>
          🪸 🐠 🌊 🐡 🦀 🐙 🦈 🐢
        </Typography>
        <Typography sx={{ fontSize: "0.78rem", color: "primary.main", fontWeight: 500, mb: 0.2 }}>
          Built with 💙 for coral reef conservation
        </Typography>
        <Typography sx={{ fontSize: "0.72rem", color: "primary.dark", fontStyle: "italic", mb: 0.4 }}>
          Protecting our oceans, one image at a time
        </Typography>
        <Typography sx={{ fontSize: "0.68rem", color: "primary.main", opacity: 0.6, letterSpacing: "0.05em" }}>
          © 2026 ReefScope
        </Typography>
      </Box>

      <Snackbar
        open={snackbar.open}
        autoHideDuration={5000}
        onClose={() => dispatch(hideSnackbar())}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
      >
        <Alert
          onClose={() => dispatch(hideSnackbar())}
          severity={snackbar.severity}
          icon={snackbar.severity === "success" ? <CheckCircleIcon sx={{ color: "#1B3A5C" }} /> : undefined}
          sx={{
            width: "100%",
            backgroundColor: "#4EDCD0 !important",
            color: "#1B3A5C",
            fontWeight: 600,
            "& .MuiAlert-icon": { color: "#1B3A5C" },
            "& .MuiAlert-action": { color: "#1B3A5C" },
          }}
        >
          {snackbar.message}
        </Alert>
      </Snackbar>
    </Box>
  );
}
