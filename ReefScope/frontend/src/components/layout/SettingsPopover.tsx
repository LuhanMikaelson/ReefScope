import Popover from "@mui/material/Popover";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import Switch from "@mui/material/Switch";
import Divider from "@mui/material/Divider";
import Button from "@mui/material/Button";
import IconButton from "@mui/material/IconButton";
import Chip from "@mui/material/Chip";
import Tooltip from "@mui/material/Tooltip";
import CloseIcon from "@mui/icons-material/Close";
import LogoutIcon from "@mui/icons-material/Logout";
import VpnKeyIcon from "@mui/icons-material/VpnKey";
import VisibilityIcon from "@mui/icons-material/Visibility";
import VisibilityOffIcon from "@mui/icons-material/VisibilityOff";
import EditIcon from "@mui/icons-material/Edit";
import DeleteIcon from "@mui/icons-material/Delete";
import HelpOutlineIcon from "@mui/icons-material/HelpOutline";
import { useState, useEffect } from "react";
import { useSelector, useDispatch } from "react-redux";
import { useNavigate } from "react-router-dom";
import type { AppDispatch, RootState } from "../../store";
import { logoutUser } from "../../store/slices/authSlice";
import {
  setNotificationsEnabled,
  fetchHFTokenStatus,
  deleteHFToken,
} from "../../store/slices/settingsSlice";
import { revealHFToken } from "../../api/settingsApi";
import { HFTokenDialog } from "../settings/HFTokenDialog";

interface Props {
  anchorEl: HTMLElement | null;
  onClose: () => void;
}

export default function SettingsPopover({ anchorEl, onClose }: Props) {
  const dispatch = useDispatch<AppDispatch>();
  const navigate = useNavigate();
  const settings = useSelector((state: RootState) => state.settings);
  const hfToken = useSelector((state: RootState) => state.settings.hfToken);
  const [tokenDialogOpen, setTokenDialogOpen] = useState(false);
  const [tokenDialogMode, setTokenDialogMode] = useState<"tutorial" | "input">("tutorial");
  const [revealedToken, setRevealedToken] = useState<string | null>(null);
  const [showRevealed, setShowRevealed] = useState(false);

  useEffect(() => {
    if (anchorEl) {
      dispatch(fetchHFTokenStatus());
    }
  }, [anchorEl, dispatch]);

  const handleLogout = async () => {
    onClose();
    await dispatch(logoutUser());
    navigate("/login");
  };

  const handleDeleteToken = async () => {
    await dispatch(deleteHFToken());
  };

  const handleRevealToken = async () => {
    if (showRevealed) {
      setShowRevealed(false);
      setRevealedToken(null);
      return;
    }
    try {
      const result = await revealHFToken();
      setRevealedToken(result.token);
      setShowRevealed(true);
    } catch {
      // silently fail
    }
  };

  return (
    <Popover
      open={!!anchorEl}
      anchorEl={anchorEl}
      onClose={onClose}
      anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
      transformOrigin={{ vertical: "top", horizontal: "right" }}
      slotProps={{
        paper: {
          sx: { width: 300, p: 0 },
        },
      }}
    >
      <Box sx={{ p: 2 }}>
        <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", mb: 1 }}>
          <Typography variant="h6" color="primary.main">
            Settings
          </Typography>
          <IconButton size="small" onClick={onClose} color="error">
            <CloseIcon />
          </IconButton>
        </Box>

        <Divider sx={{ mb: 1 }} />

        {/* Change Password */}
        <Box
          sx={{ py: 1, cursor: "pointer", "&:hover": { opacity: 0.7 } }}
          onClick={() => {
            onClose();
            navigate("/profile");
          }}
        >
          <Typography variant="body1">Change Password</Typography>
        </Box>

        {/* Notifications */}
        <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", py: 1 }}>
          <Typography variant="body1">Notifications</Typography>
          <Switch
            checked={settings.notificationsEnabled}
            onChange={(_, checked) => dispatch(setNotificationsEnabled(checked))}
            color="secondary"
          />
        </Box>

        {/* Download Model */}
        <Box sx={{ py: 1, cursor: "pointer", "&:hover": { opacity: 0.7 } }}>
          <Typography variant="body1">Download Model</Typography>
        </Box>

        <Divider sx={{ my: 1 }} />
        <Box sx={{ py: 1 }}>
          <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <Typography variant="body1" sx={{ fontWeight: 500 }}>
              HuggingFace Token
            </Typography>
            <Chip
              size="small"
              label={hfToken.isSet ? "Set" : "Not Set"}
              color={hfToken.isSet ? "success" : "default"}
            />
          </Box>

          {/* If token is set: show masked token with eye toggle + edit + delete */}
          {hfToken.isSet && (
            <Box sx={{ display: "flex", alignItems: "center", gap: 0.5, mt: 0.5 }}>
              <Typography variant="body2" sx={{ fontFamily: "monospace", flexGrow: 1 }}>
                {showRevealed && revealedToken ? revealedToken : hfToken.maskedToken ?? "hf_****"}
              </Typography>
              <Tooltip title={showRevealed ? "Hide token" : "Reveal token"}>
                <IconButton size="small" onClick={handleRevealToken}>
                  {showRevealed ? (
                    <VisibilityOffIcon fontSize="small" />
                  ) : (
                    <VisibilityIcon fontSize="small" />
                  )}
                </IconButton>
              </Tooltip>
              <Tooltip title="Edit token">
                <IconButton
                  size="small"
                  onClick={() => {
                    setTokenDialogMode("input");
                    setTokenDialogOpen(true);
                  }}
                >
                  <EditIcon fontSize="small" />
                </IconButton>
              </Tooltip>
              <Tooltip title="Delete token">
                <IconButton size="small" color="error" onClick={handleDeleteToken}>
                  <DeleteIcon fontSize="small" />
                </IconButton>
              </Tooltip>
            </Box>
          )}

          {/* If token is NOT set: show a "Set Token" button and "How to get a token" link */}
          {!hfToken.isSet && (
            <Box sx={{ display: "flex", flexDirection: "column", gap: 0.5, mt: 0.5 }}>
              <Button
                size="small"
                variant="outlined"
                startIcon={<VpnKeyIcon />}
                onClick={() => {
                  setTokenDialogMode("input");
                  setTokenDialogOpen(true);
                }}
              >
                Set Token
              </Button>
              <Button
                size="small"
                variant="text"
                startIcon={<HelpOutlineIcon />}
                onClick={() => {
                  setTokenDialogMode("tutorial");
                  setTokenDialogOpen(true);
                }}
                sx={{ textTransform: "none", justifyContent: "flex-start", p: 0 }}
              >
                How to get a token
              </Button>
            </Box>
          )}
        </Box>

        <Divider sx={{ my: 1 }} />
        <Box sx={{ py: 1 }}>
          <Typography variant="body1">Storage</Typography>
        </Box>

        {/* Mode */}
        <Box sx={{ py: 1 }}>
          <Typography variant="body1">
            Mode: {settings.defaultInferenceMode === "online" ? "Online" : "Offline"}
          </Typography>
        </Box>

        <Divider sx={{ my: 1 }} />

        {/* Logout */}
        <Button
          fullWidth
          onClick={handleLogout}
          startIcon={<LogoutIcon />}
          sx={{ justifyContent: "center", color: "primary.main" }}
        >
          Logout
        </Button>
      </Box>

      <HFTokenDialog
        open={tokenDialogOpen}
        onClose={() => setTokenDialogOpen(false)}
        mode={tokenDialogMode}
        onSwitchToInput={() => {
          setTokenDialogMode("input");
          setTokenDialogOpen(true);
        }}
      />
    </Popover>
  );
}
