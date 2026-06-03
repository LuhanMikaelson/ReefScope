import { useState } from "react";
import Dialog from "@mui/material/Dialog";
import DialogTitle from "@mui/material/DialogTitle";
import DialogContent from "@mui/material/DialogContent";
import DialogActions from "@mui/material/DialogActions";
import Button from "@mui/material/Button";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Alert from "@mui/material/Alert";
import Typography from "@mui/material/Typography";
import Box from "@mui/material/Box";
import ComputerIcon from "@mui/icons-material/Computer";
import CloudIcon from "@mui/icons-material/Cloud";
import type { InferenceMode } from "../../types/inference";

interface Props {
  open: boolean;
  onConfirm: (mode: InferenceMode) => void;
  onNeedToken: () => void;
  hfTokenIsSet: boolean;
}

export default function InferenceModeGateDialog({
  open,
  onConfirm,
  onNeedToken,
  hfTokenIsSet,
}: Props) {
  const [selected, setSelected] = useState<InferenceMode>("offline");

  const handleConfirm = () => {
    if (selected === "online" && !hfTokenIsSet) {
      onNeedToken();
      return;
    }
    onConfirm(selected);
  };

  return (
    <Dialog open={open} maxWidth="xs" fullWidth>
      <DialogTitle>Choose Analysis Mode</DialogTitle>
      <DialogContent>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          How would you like to run the analysis?
        </Typography>

        <Box sx={{ display: "flex", justifyContent: "center", mb: 2 }}>
          <ToggleButtonGroup
            value={selected}
            exclusive
            onChange={(_, val) => { if (val) setSelected(val); }}
            size="large"
          >
            <ToggleButton value="offline" sx={{ px: 4, py: 1.5 }}>
              <ComputerIcon sx={{ mr: 1 }} />
              Offline
            </ToggleButton>
            <ToggleButton value="online" sx={{ px: 4, py: 1.5 }}>
              <CloudIcon sx={{ mr: 1 }} />
              Online
            </ToggleButton>
          </ToggleButtonGroup>
        </Box>

        {selected === "offline" && (
          <Alert severity="warning">
            Running locally may be slower depending on your system's capabilities.
          </Alert>
        )}

        {selected === "online" && !hfTokenIsSet && (
          <Alert severity="info">
            Online mode requires a HuggingFace token. You'll be guided to set one up.
          </Alert>
        )}
      </DialogContent>
      <DialogActions>
        <Button variant="contained" onClick={handleConfirm}>
          {selected === "online" && !hfTokenIsSet ? "Set Up Token" : "Start Analysis"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
