import { useRef, useState } from "react";
import Avatar from "@mui/material/Avatar";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogContentText from "@mui/material/DialogContentText";
import DialogTitle from "@mui/material/DialogTitle";
import Grid from "@mui/material/Grid";
import MenuItem from "@mui/material/MenuItem";
import Paper from "@mui/material/Paper";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import CameraAltIcon from "@mui/icons-material/CameraAlt";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import WarningAmberIcon from "@mui/icons-material/WarningAmber";
import { useSelector, useDispatch } from "react-redux";
import { useNavigate } from "react-router-dom";
import type { AppDispatch, RootState } from "../store";
import {
  updateUserProfile,
  deleteUserAccount,
  uploadUserAvatar,
  deleteUserAvatar,
} from "../store/slices/authSlice";
import { showSnackbar } from "../store/slices/uiSlice";
import { figmaColors } from "../theme";

const COUNTRIES = [
  "Australia",
  "Brazil",
  "Canada",
  "China",
  "Egypt",
  "France",
  "Germany",
  "India",
  "Indonesia",
  "Japan",
  "Malaysia",
  "Mexico",
  "Philippines",
  "Saudi Arabia",
  "South Korea",
  "Thailand",
  "United Kingdom",
  "United States",
];

const LANGUAGES = [
  { code: "en", label: "English" },
  { code: "es", label: "Spanish" },
  { code: "fr", label: "French" },
  { code: "de", label: "German" },
  { code: "zh", label: "Chinese" },
  { code: "ja", label: "Japanese" },
  { code: "ar", label: "Arabic" },
  { code: "pt", label: "Portuguese" },
];

export default function ProfilePage() {
  const dispatch = useDispatch<AppDispatch>();
  const navigate = useNavigate();
  const user = useSelector((state: RootState) => state.auth.user);
  const profileLoading = useSelector(
    (state: RootState) => state.auth.profileLoading
  );

  const [editing, setEditing] = useState(false);
  const [fullName, setFullName] = useState(user?.full_name || "");
  const [professionalTitle, setProfessionalTitle] = useState(
    user?.professional_title || ""
  );
  const [country, setCountry] = useState(user?.country || "");
  const [language, setLanguage] = useState(user?.language || "en");

  const avatarInputRef = useRef<HTMLInputElement>(null);

  // Delete dialog state
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState("");

  if (!user) return null;

  const displayName = user.full_name || user.username || "User";
  const todayStr = new Date().toLocaleDateString("en-US", {
    weekday: "short",
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

  const handleEditToggle = () => {
    if (editing) {
      setFullName(user.full_name || "");
      setProfessionalTitle(user.professional_title || "");
      setCountry(user.country || "");
      setLanguage(user.language || "en");
    }
    setEditing(!editing);
  };

  const handleSave = async () => {
    try {
      await dispatch(
        updateUserProfile({
          full_name: fullName || null,
          professional_title: professionalTitle || null,
          country: country || null,
          language: language || "en",
        })
      ).unwrap();
      dispatch(
        showSnackbar({ message: "Profile updated", severity: "success" })
      );
      setEditing(false);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      dispatch(
        showSnackbar({
          message: msg || "Profile update failed",
          severity: "error",
        })
      );
    }
  };

  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      await dispatch(uploadUserAvatar(file)).unwrap();
      dispatch(showSnackbar({ message: "Avatar updated", severity: "success" }));
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      dispatch(showSnackbar({ message: msg || "Avatar upload failed", severity: "error" }));
    }
    // Reset input so re-selecting same file triggers change
    if (avatarInputRef.current) avatarInputRef.current.value = "";
  };

  const handleRemoveAvatar = async () => {
    try {
      await dispatch(deleteUserAvatar()).unwrap();
      dispatch(showSnackbar({ message: "Avatar removed", severity: "success" }));
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      dispatch(showSnackbar({ message: msg || "Failed to remove avatar", severity: "error" }));
    }
  };

  const handleDeleteAccount = async () => {
    try {
      await dispatch(deleteUserAccount()).unwrap();
      navigate("/login");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      dispatch(
        showSnackbar({
          message: msg || "Account deletion failed",
          severity: "error",
        })
      );
    }
  };

  return (
    <Box>
      <Paper sx={{ p: 3, borderRadius: 3 }}>
        {/* Header row */}
        <Box
          sx={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-start",
            mb: 3,
          }}
        >
          <Box>
            <Typography
              variant="h5"
              sx={{ fontWeight: 700, color: figmaColors.navyText }}
            >
              Welcome, {displayName}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              {todayStr}
            </Typography>
          </Box>
          <Button
            variant={editing ? "outlined" : "contained"}
            onClick={handleEditToggle}
            sx={{
              minWidth: 80,
              ...(editing
                ? {}
                : {
                    bgcolor: figmaColors.primaryButton,
                    "&:hover": { bgcolor: "#0e2440" },
                  }),
            }}
          >
            {editing ? "Cancel" : "Edit"}
          </Button>
        </Box>

        {/* Avatar + name row */}
        <Box sx={{ display: "flex", alignItems: "center", gap: 2, mb: 3 }}>
          <input
            ref={avatarInputRef}
            type="file"
            accept="image/jpeg,image/png"
            hidden
            onChange={handleAvatarChange}
          />
          <Box
            sx={{
              position: "relative",
              cursor: editing ? "pointer" : "default",
              "&:hover .avatar-overlay": editing ? { opacity: 1 } : {},
            }}
            onClick={() => editing && avatarInputRef.current?.click()}
          >
            <Avatar
              src={user.avatar_base64 ? `data:image/jpeg;base64,${user.avatar_base64}` : undefined}
              sx={{
                width: 64,
                height: 64,
                bgcolor: figmaColors.header,
                fontSize: 28,
                fontWeight: 700,
              }}
            >
              {displayName.charAt(0).toUpperCase()}
            </Avatar>
            {editing && (
              <Box
                className="avatar-overlay"
                sx={{
                  position: "absolute",
                  inset: 0,
                  borderRadius: "50%",
                  bgcolor: "rgba(0,0,0,0.45)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  opacity: 0,
                  transition: "opacity 0.2s",
                }}
              >
                <CameraAltIcon sx={{ color: "#fff", fontSize: 24 }} />
              </Box>
            )}
          </Box>
          <Box>
            <Typography variant="h6" sx={{ fontWeight: 600 }}>
              {displayName}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              {user.email}
            </Typography>
            {editing && user.avatar_base64 && (
              <Button
                size="small"
                color="error"
                onClick={handleRemoveAvatar}
                sx={{ mt: 0.5, p: 0, minWidth: 0, textTransform: "none" }}
              >
                Remove photo
              </Button>
            )}
          </Box>
        </Box>

        {/* Form fields — two columns */}
        <Grid container spacing={2} sx={{ mb: 3 }}>
          <Grid size={{ xs: 12, sm: 6 }}>
            <Typography
              variant="body2"
              sx={{ fontWeight: 600, mb: 0.5, color: figmaColors.navyText }}
            >
              Full Name
            </Typography>
            <TextField
              fullWidth
              size="small"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              disabled={!editing}
              placeholder="Your full name"
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 6 }}>
            <Typography
              variant="body2"
              sx={{ fontWeight: 600, mb: 0.5, color: figmaColors.navyText }}
            >
              Professional Title
            </Typography>
            <TextField
              fullWidth
              size="small"
              value={professionalTitle}
              onChange={(e) => setProfessionalTitle(e.target.value)}
              disabled={!editing}
              placeholder="e.g. Marine Biologist"
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 6 }}>
            <Typography
              variant="body2"
              sx={{ fontWeight: 600, mb: 0.5, color: figmaColors.navyText }}
            >
              Country
            </Typography>
            <TextField
              fullWidth
              size="small"
              select
              value={country}
              onChange={(e) => setCountry(e.target.value)}
              disabled={!editing}
            >
              <MenuItem value="">
                <em>Select country</em>
              </MenuItem>
              {COUNTRIES.map((c) => (
                <MenuItem key={c} value={c}>
                  {c}
                </MenuItem>
              ))}
            </TextField>
          </Grid>
          <Grid size={{ xs: 12, sm: 6 }}>
            <Typography
              variant="body2"
              sx={{ fontWeight: 600, mb: 0.5, color: figmaColors.navyText }}
            >
              Language
            </Typography>
            <TextField
              fullWidth
              size="small"
              select
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              disabled={!editing}
            >
              {LANGUAGES.map((l) => (
                <MenuItem key={l.code} value={l.code}>
                  {l.label}
                </MenuItem>
              ))}
            </TextField>
          </Grid>
        </Grid>

        {/* Email section */}
        <Typography
          variant="h6"
          sx={{ fontWeight: 700, color: figmaColors.navyText, mb: 1.5 }}
        >
          My email Address
        </Typography>
        <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, mb: 1 }}>
          <CheckCircleIcon sx={{ color: figmaColors.statusCompleted }} />
          <Box>
            <Typography variant="body2" sx={{ fontWeight: 600 }}>
              {user.email}
            </Typography>
            <Typography variant="caption" color="text.secondary">
              Member since{" "}
              {new Date(user.created_at).toLocaleDateString("en-US", {
                day: "numeric",
                month: "short",
                year: "numeric",
              })}
            </Typography>
          </Box>
        </Box>
        <Button
          variant="outlined"
          size="small"
          sx={{
            borderRadius: 5,
            color: figmaColors.header,
            borderColor: figmaColors.header,
            mb: 3,
          }}
        >
          +Add Email Address
        </Button>

        {/* Save button */}
        {editing && (
          <Box sx={{ display: "flex", justifyContent: "flex-end" }}>
            <Button
              variant="contained"
              onClick={handleSave}
              disabled={profileLoading}
              sx={{
                minWidth: 100,
                borderRadius: 5,
                bgcolor: figmaColors.primaryButton,
                "&:hover": { bgcolor: "#0e2440" },
              }}
            >
              Save
            </Button>
          </Box>
        )}
      </Paper>

      {/* Danger Zone */}
      <Paper
        sx={{
          p: 3,
          mt: 3,
          borderRadius: 3,
          border: "1px solid",
          borderColor: "error.main",
        }}
      >
        <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 1 }}>
          <WarningAmberIcon color="error" />
          <Typography variant="h6" color="error" sx={{ fontWeight: 600 }}>
            Danger Zone
          </Typography>
        </Box>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          Permanently delete your account and all associated data including
          projects, images, segmentations, and reports. This action cannot be
          undone.
        </Typography>
        <Button
          variant="outlined"
          color="error"
          onClick={() => setDeleteOpen(true)}
        >
          Delete Account
        </Button>
      </Paper>

      {/* Delete Confirmation Dialog */}
      <Dialog open={deleteOpen} onClose={() => setDeleteOpen(false)}>
        <DialogTitle>Delete Account</DialogTitle>
        <DialogContent>
          <DialogContentText sx={{ mb: 2 }}>
            This will permanently delete your account and all associated data.
            Type <strong>{user.username}</strong> to confirm.
          </DialogContentText>
          <TextField
            fullWidth
            size="small"
            placeholder={user.username}
            value={deleteConfirmText}
            onChange={(e) => setDeleteConfirmText(e.target.value)}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteOpen(false)}>Cancel</Button>
          <Button
            color="error"
            variant="contained"
            disabled={deleteConfirmText !== user.username || profileLoading}
            onClick={handleDeleteAccount}
          >
            Delete Account
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
