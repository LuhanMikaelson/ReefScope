import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogContentText from "@mui/material/DialogContentText";
import DialogTitle from "@mui/material/DialogTitle";

interface ReportOverwriteDialogProps {
  open: boolean;
  onClose: () => void;
  onOverwrite: () => void;
  onExportExisting: () => void;
  generatedAt: string | null;
}

export default function ReportOverwriteDialog({
  open,
  onClose,
  onOverwrite,
  onExportExisting,
  generatedAt,
}: ReportOverwriteDialogProps) {
  const dateStr = generatedAt
    ? new Date(generatedAt).toLocaleString()
    : "unknown date";

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>Report Already Exists</DialogTitle>
      <DialogContent>
        <DialogContentText>
          A report was previously generated on {dateStr}. Generating a new
          report will overwrite the existing one. Would you like to export the
          existing report first, or proceed with overwriting?
        </DialogContentText>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button onClick={onExportExisting} variant="outlined">
          Export Existing First
        </Button>
        <Button onClick={onOverwrite} variant="contained" color="warning">
          Overwrite
        </Button>
      </DialogActions>
    </Dialog>
  );
}
