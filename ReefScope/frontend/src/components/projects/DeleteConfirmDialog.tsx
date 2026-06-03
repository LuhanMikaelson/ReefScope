import { useState } from "react";
import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import Alert from "@mui/material/Alert";
import type { Project } from "../../types/project";

interface DeleteConfirmDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  project: Project | null;
  loading?: boolean;
}

export default function DeleteConfirmDialog({
  open,
  onClose,
  onConfirm,
  project,
  loading = false,
}: DeleteConfirmDialogProps) {
  const [confirmText, setConfirmText] = useState("");

  const handleClose = () => {
    setConfirmText("");
    onClose();
  };

  if (!project) return null;

  const hasChildren = project.children_count > 0;
  const hasImages = project.image_count > 0;

  return (
    <Dialog open={open} onClose={handleClose} maxWidth="xs" fullWidth>
      <DialogTitle>Delete Project</DialogTitle>
      <DialogContent>
        {(hasChildren || hasImages) && (
          <Alert severity="warning" sx={{ mb: 2 }}>
            This will permanently delete:
            {hasChildren && (
              <Typography variant="body2">
                {project.children_count} subproject
                {project.children_count > 1 ? "s" : ""} and all their contents
              </Typography>
            )}
            {hasImages && (
              <Typography variant="body2">
                {project.image_count} image
                {project.image_count > 1 ? "s" : ""}
              </Typography>
            )}
          </Alert>
        )}
        <Typography variant="body2" sx={{ mb: 2 }}>
          Type <strong>{project.name}</strong> to confirm deletion.
        </Typography>
        <TextField
          fullWidth
          size="small"
          placeholder={project.name}
          value={confirmText}
          onChange={(e) => setConfirmText(e.target.value)}
          autoFocus
        />
      </DialogContent>
      <DialogActions>
        <Button onClick={handleClose} disabled={loading}>
          Cancel
        </Button>
        <Button
          onClick={() => {
            onConfirm();
            setConfirmText("");
          }}
          variant="contained"
          color="error"
          disabled={confirmText !== project.name || loading}
        >
          Delete
        </Button>
      </DialogActions>
    </Dialog>
  );
}
