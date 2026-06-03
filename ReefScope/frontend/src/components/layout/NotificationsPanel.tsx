import { useEffect } from "react";
import Badge from "@mui/material/Badge";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import CircularProgress from "@mui/material/CircularProgress";
import Divider from "@mui/material/Divider";
import Drawer from "@mui/material/Drawer";
import IconButton from "@mui/material/IconButton";
import List from "@mui/material/List";
import ListItem from "@mui/material/ListItem";
import ListItemButton from "@mui/material/ListItemButton";
import ListItemText from "@mui/material/ListItemText";
import Typography from "@mui/material/Typography";
import CloseIcon from "@mui/icons-material/Close";
import DeleteSweepIcon from "@mui/icons-material/DeleteSweep";
import DoneAllIcon from "@mui/icons-material/DoneAll";
import ErrorIcon from "@mui/icons-material/Error";
import NotificationsNoneIcon from "@mui/icons-material/NotificationsNone";
import WarningAmberIcon from "@mui/icons-material/WarningAmber";
import { useNavigate } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import type { AppDispatch, RootState } from "../../store";
import {
  fetchNotifications,
  markRead,
  markAllRead,
  clearAll,
  selectUnreadCount,
} from "../../store/slices/notificationsSlice";

interface Props {
  open: boolean;
  onClose: () => void;
}

function formatRelativeTime(isoString: string): string {
  const diff = Date.now() - new Date(isoString).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

export default function NotificationsPanel({ open, onClose }: Props) {
  const dispatch = useDispatch<AppDispatch>();
  const navigate = useNavigate();
  const { items, loading } = useSelector((state: RootState) => state.notifications);
  const unreadCount = useSelector(selectUnreadCount);

  useEffect(() => {
    if (open) dispatch(fetchNotifications());
  }, [open, dispatch]);

  const handleItemClick = (id: string, projectId: string, imageId: string | null) => {
    dispatch(markRead(id));
    const path = imageId
      ? `/projects/${projectId}?highlight=${imageId}`
      : `/projects/${projectId}`;
    navigate(path);
    onClose();
  };

  return (
    <Drawer anchor="right" open={open} onClose={onClose}>
      <Box sx={{ width: 380, display: "flex", flexDirection: "column", height: "100%" }}>
        {/* Header */}
        <Box
          sx={{
            px: 2,
            py: 1.5,
            display: "flex",
            alignItems: "center",
            gap: 1,
            bgcolor: "secondary.main",
            color: "primary.main",
          }}
        >
          <Badge badgeContent={unreadCount} color="error" sx={{ mr: 0.5 }}>
            <NotificationsNoneIcon />
          </Badge>
          <Typography variant="h6" sx={{ fontWeight: 700, flexGrow: 1 }}>
            Notifications
          </Typography>
          <IconButton size="small" onClick={onClose} sx={{ color: "inherit" }}>
            <CloseIcon fontSize="small" />
          </IconButton>
        </Box>

        {/* Actions */}
        {items.length > 0 && (
          <Box sx={{ px: 2, py: 1, display: "flex", gap: 1, borderBottom: "1px solid", borderColor: "divider" }}>
            <Button
              size="small"
              startIcon={<DoneAllIcon />}
              onClick={() => dispatch(markAllRead())}
              disabled={unreadCount === 0}
            >
              Mark all read
            </Button>
            <Button
              size="small"
              color="error"
              startIcon={<DeleteSweepIcon />}
              onClick={() => dispatch(clearAll())}
            >
              Clear all
            </Button>
          </Box>
        )}

        {/* Content */}
        <Box sx={{ flexGrow: 1, overflow: "auto" }}>
          {loading ? (
            <Box sx={{ display: "flex", justifyContent: "center", mt: 6 }}>
              <CircularProgress />
            </Box>
          ) : items.length === 0 ? (
            <Box
              sx={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                height: "60%",
                gap: 2,
                color: "text.secondary",
              }}
            >
              <NotificationsNoneIcon sx={{ fontSize: 48, opacity: 0.4 }} />
              <Typography variant="body2">No alerts detected</Typography>
            </Box>
          ) : (
            <List disablePadding>
              {items.map((notif, idx) => (
                <Box key={notif.id}>
                  {idx > 0 && <Divider />}
                  <ListItem
                    disablePadding
                    sx={{
                      bgcolor: notif.is_read
                        ? "transparent"
                        : notif.level === "critical"
                        ? "rgba(211,47,47,0.08)"
                        : "rgba(237,108,2,0.08)",
                      borderLeft: notif.is_read
                        ? "3px solid transparent"
                        : notif.level === "critical"
                        ? "3px solid #d32f2f"
                        : "3px solid #ed6c02",
                    }}
                  >
                    <ListItemButton onClick={() => handleItemClick(notif.id, notif.project_id, notif.image_id)}>
                      <Box sx={{ mr: 1.5, mt: 0.5 }}>
                        {notif.level === "critical" ? (
                          <ErrorIcon color="error" fontSize="small" />
                        ) : (
                          <WarningAmberIcon color="warning" fontSize="small" />
                        )}
                      </Box>
                      <ListItemText
                        primary={
                          <Box sx={{ display: "flex", alignItems: "center", gap: 0.5, flexWrap: "wrap" }}>
                            <Typography variant="body2" sx={{ fontWeight: notif.is_read ? 400 : 600 }}>
                              {notif.message}
                            </Typography>
                            {!notif.is_read && (
                              <Box
                                sx={{
                                  width: 6,
                                  height: 6,
                                  borderRadius: "50%",
                                  bgcolor: "primary.main",
                                  flexShrink: 0,
                                }}
                              />
                            )}
                          </Box>
                        }
                        secondary={
                          <Box sx={{ mt: 0.5, display: "flex", alignItems: "center", gap: 0.5, flexWrap: "wrap" }}>
                            <Chip
                              label={notif.subproject_name ? `${notif.project_name} › ${notif.subproject_name}` : notif.project_name}
                              size="small"
                              variant="outlined"
                              sx={{ fontSize: "0.68rem", height: 18 }}
                            />
                            <Typography variant="caption" color="text.disabled">
                              {formatRelativeTime(notif.created_at)}
                            </Typography>
                          </Box>
                        }
                      />
                    </ListItemButton>
                  </ListItem>
                </Box>
              ))}
            </List>
          )}
        </Box>
      </Box>
    </Drawer>
  );
}
