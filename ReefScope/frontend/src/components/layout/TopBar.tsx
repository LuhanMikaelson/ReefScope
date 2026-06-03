import { useEffect, useRef, useState } from "react";
import AppBar from "@mui/material/AppBar";
import Badge from "@mui/material/Badge";
import Box from "@mui/material/Box";
import IconButton from "@mui/material/IconButton";
import Toolbar from "@mui/material/Toolbar";
import Typography from "@mui/material/Typography";
import Avatar from "@mui/material/Avatar";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import SettingsIcon from "@mui/icons-material/Settings";
import NotificationsIcon from "@mui/icons-material/Notifications";
import NotificationsOffIcon from "@mui/icons-material/NotificationsOff";
import HelpOutlineIcon from "@mui/icons-material/HelpOutline";
import { useNavigate, useLocation } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import type { AppDispatch, RootState } from "../../store";
import { fetchNotifications, selectUnreadCount } from "../../store/slices/notificationsSlice";
import NotificationsPanel from "./NotificationsPanel";
import SettingsPopover from "./SettingsPopover";

const NOTIF_POLL_MS = 30_000;

function playAlertSound() {
  try {
    const audio = new Audio("/sounds/notification.wav");
    audio.volume = 0.7;
    audio.play();
  } catch {
    // Audio not available — silently skip
  }
}

export default function TopBar() {
  const navigate = useNavigate();
  const location = useLocation();
  const dispatch = useDispatch<AppDispatch>();
  const user = useSelector((state: RootState) => state.auth.user);
  const unreadCount = useSelector(selectUnreadCount);
  const notificationsEnabled = useSelector((state: RootState) => state.settings.notificationsEnabled);
  const [settingsAnchor, setSettingsAnchor] = useState<null | HTMLElement>(null);
  const [notifOpen, setNotifOpen] = useState(false);
  const prevUnreadRef = useRef<number | null>(null);

  useEffect(() => {
    dispatch(fetchNotifications());
    const id = setInterval(() => dispatch(fetchNotifications()), NOTIF_POLL_MS);
    return () => clearInterval(id);
  }, [dispatch]);

  // Play sound when unread count increases (new alerts arrived)
  useEffect(() => {
    if (!notificationsEnabled) return;
    if (prevUnreadRef.current !== null && unreadCount > prevUnreadRef.current) {
      playAlertSound();
    }
    prevUnreadRef.current = unreadCount;
  }, [unreadCount, notificationsEnabled]);

  const isMainPage =
    location.pathname === "/" || location.pathname === "/projects";

  const initials = user ? user.username.slice(0, 2).toUpperCase() : "?";

  return (
    <>
      <AppBar position="fixed" elevation={0}>
        <Toolbar>
          {/* Left: Back arrow (hidden on main page) */}
          <Box sx={{ width: 120, display: "flex", justifyContent: "flex-start" }}>
            {!isMainPage ? (
              <IconButton
                edge="start"
                onClick={() => navigate(-1)}
                sx={{ color: "inherit" }}
              >
                <ArrowBackIcon />
              </IconButton>
            ) : (
              <IconButton edge="start" sx={{ visibility: "hidden" }}>
                <ArrowBackIcon />
              </IconButton>
            )}
          </Box>

          {/* Center: ReefScope title */}
          <Typography
            variant="h5"
            noWrap
            component="div"
            sx={{
              flexGrow: 1,
              textAlign: "center",
              fontStyle: "italic",
              fontWeight: 700,
              color: "inherit",
            }}
          >
            ReefScope
          </Typography>

          {/* Right: Help, Settings, Notifications, Avatar */}
          <Box sx={{ width: 120, display: "flex", justifyContent: "flex-end", alignItems: "center" }}>
            <IconButton onClick={() => navigate("/faq")} sx={{ color: "inherit" }} title="Help & FAQ">
              <HelpOutlineIcon />
            </IconButton>
            <IconButton
              onClick={(e) => setSettingsAnchor(e.currentTarget)}
              sx={{ color: "inherit" }}
            >
              <SettingsIcon />
            </IconButton>
            {notificationsEnabled ? (
              <IconButton sx={{ color: "inherit" }} onClick={() => setNotifOpen(true)}>
                <Badge badgeContent={unreadCount} color="error">
                  <NotificationsIcon />
                </Badge>
              </IconButton>
            ) : (
              <IconButton sx={{ color: "rgba(27,58,92,0.35)" }} disabled>
                <NotificationsOffIcon />
              </IconButton>
            )}
            <IconButton onClick={() => navigate("/profile")} sx={{ color: "inherit" }}>
              <Avatar
                src={user?.avatar_base64 ? `data:image/jpeg;base64,${user.avatar_base64}` : undefined}
                sx={{
                  width: 32,
                  height: 32,
                  bgcolor: "primary.main",
                  fontSize: 14,
                }}
              >
                {initials}
              </Avatar>
            </IconButton>
          </Box>
        </Toolbar>
      </AppBar>

      <SettingsPopover
        anchorEl={settingsAnchor}
        onClose={() => setSettingsAnchor(null)}
      />

      <NotificationsPanel open={notifOpen} onClose={() => setNotifOpen(false)} />
    </>
  );
}
