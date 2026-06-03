import { useCallback, useEffect, useState } from "react";
import Button from "@mui/material/Button";
import Collapse from "@mui/material/Collapse";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import FormControlLabel from "@mui/material/FormControlLabel";
import Slider from "@mui/material/Slider";
import Switch from "@mui/material/Switch";
import TextField from "@mui/material/TextField";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import LocationPicker from "../map/LocationPicker";
import { DEFAULT_WEIGHTS } from "../../utils/healthScoring";
import type {
  GeoLocation,
  Project,
  ProjectCreate,
  ProjectUpdate,
} from "../../types/project";

const FACTOR_CONFIG = [
  { key: "live_coral", label: "Live Coral", color: "#4caf50" },
  { key: "bleached_coral", label: "Bleached Coral", color: "#ff9800" },
  { key: "dead_coral", label: "Dead Coral", color: "#f44336" },
  { key: "algae", label: "Algae", color: "#8bc34a" },
  { key: "cot", label: "Crown of Thorns", color: "#e91e63" },
  { key: "other_organisms", label: "Other Organisms", color: "#2196f3" },
];

interface ProjectFormDialogProps {
  open: boolean;
  onClose: () => void;
  onSubmit: (data: ProjectCreate | ProjectUpdate) => void;
  project?: Project | null; // null = create mode
  parentId?: string | null;
  loading?: boolean;
}

export default function ProjectFormDialog({
  open,
  onClose,
  onSubmit,
  project,
  parentId,
  loading = false,
}: ProjectFormDialogProps) {
  const isEdit = !!project;

  const [name, setName] = useState("");
  const [location, setLocation] = useState<GeoLocation | null>(null);
  const [ph, setPh] = useState("");
  const [temperature, setTemperature] = useState("");
  const [dateStart, setDateStart] = useState("");
  const [dateEnd, setDateEnd] = useState("");
  const [healthScoring, setHealthScoring] = useState(false);
  const [weights, setWeights] = useState<Record<string, number>>(() => ({ ...DEFAULT_WEIGHTS }));
  const [nameError, setNameError] = useState("");

  // Reset form when opening
  useEffect(() => {
    if (open) {
      if (project) {
        setName(project.name);
        setLocation(project.location);
        setPh(project.ph != null ? String(project.ph) : "");
        setTemperature(
          project.temperature != null ? String(project.temperature) : ""
        );
        setDateStart(project.date_range?.start ?? "");
        setDateEnd(project.date_range?.end ?? "");
        setHealthScoring(project.health_scoring_enabled);
        setWeights(project.weights ?? { ...DEFAULT_WEIGHTS });
      } else {
        setName("");
        setLocation(null);
        setPh("");
        setTemperature("");
        setDateStart("");
        setDateEnd("");
        setHealthScoring(false);
        setWeights({ ...DEFAULT_WEIGHTS });
      }
      setNameError("");
    }
  }, [open, project]);

  const handleSubmit = useCallback(() => {
    if (!name.trim()) {
      setNameError("Name is required");
      return;
    }

    const phVal = ph ? parseFloat(ph) : undefined;
    if (phVal !== undefined && (phVal < 0 || phVal > 14)) {
      return;
    }

    const tempVal = temperature ? parseFloat(temperature) : undefined;
    const dateRange =
      dateStart || dateEnd
        ? { start: dateStart, end: dateEnd }
        : undefined;

    if (isEdit) {
      const data: ProjectUpdate = {
        name: name.trim(),
        location: location ?? undefined,
        ph: phVal ?? undefined,
        temperature: tempVal ?? undefined,
        date_range: dateRange ?? undefined,
        health_scoring_enabled: healthScoring,
        weights: healthScoring ? weights : undefined,
      };
      onSubmit(data);
    } else {
      const data: ProjectCreate = {
        name: name.trim(),
        parent_id: parentId ?? undefined,
        location: location ?? undefined,
        ph: phVal,
        temperature: tempVal,
        date_range: dateRange,
        health_scoring_enabled: healthScoring,
        weights: healthScoring ? weights : undefined,
      };
      onSubmit(data);
    }
  }, [
    name,
    location,
    ph,
    temperature,
    dateStart,
    dateEnd,
    healthScoring,
    weights,
    isEdit,
    parentId,
    onSubmit,
  ]);

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>
        {isEdit ? "Edit Project" : parentId ? "New Subproject" : "New Project"}
      </DialogTitle>
      <DialogContent>
        <TextField
          autoFocus
          label="Project Name"
          fullWidth
          required
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setNameError("");
          }}
          error={!!nameError}
          helperText={nameError}
          sx={{ mt: 1, mb: 2 }}
        />

        <Typography variant="subtitle2" sx={{ mb: 1 }}>
          Location
        </Typography>
        <LocationPicker value={location} onChange={setLocation} height={250} />

        <Box sx={{ display: "flex", gap: 2, mt: 2 }}>
          <TextField
            label="pH"
            type="number"
            size="small"
            value={ph}
            onChange={(e) => setPh(e.target.value)}
            slotProps={{ htmlInput: { min: 0, max: 14, step: 0.1 } }}
            sx={{ flex: 1 }}
          />
          <TextField
            label="Temperature (\u00B0C)"
            type="number"
            size="small"
            value={temperature}
            onChange={(e) => setTemperature(e.target.value)}
            sx={{ flex: 1 }}
          />
        </Box>

        <Box sx={{ display: "flex", gap: 2, mt: 2 }}>
          <TextField
            label="Start Date"
            type="date"
            size="small"
            value={dateStart}
            onChange={(e) => setDateStart(e.target.value)}
            slotProps={{ inputLabel: { shrink: true } }}
            sx={{ flex: 1 }}
          />
          <TextField
            label="End Date"
            type="date"
            size="small"
            value={dateEnd}
            onChange={(e) => setDateEnd(e.target.value)}
            slotProps={{ inputLabel: { shrink: true } }}
            sx={{ flex: 1 }}
          />
        </Box>

        <FormControlLabel
          control={
            <Switch
              checked={healthScoring}
              onChange={(e) => setHealthScoring(e.target.checked)}
            />
          }
          label="Enable Health Scoring"
          sx={{ mt: 2 }}
        />
        <Collapse in={healthScoring}>
          <Box sx={{ mt: 1, ml: 4, mr: 1 }}>
            <Typography variant="caption" color="text.secondary" sx={{ display: "block", mb: 1.5 }}>
              Adjust scoring coefficients below. These can also be modified later in the Health tab.
            </Typography>
            {FACTOR_CONFIG.map(({ key, label, color }) => (
              <Box key={key} sx={{ display: "flex", alignItems: "center", gap: 2, mb: 1 }}>
                <Typography variant="caption" sx={{ minWidth: 130, color }} fontWeight="medium">
                  {label}
                </Typography>
                <Slider
                  value={weights[key] ?? 0}
                  onChange={(_, v) =>
                    setWeights((prev) => ({ ...prev, [key]: Math.round((v as number) * 10) / 10 }))
                  }
                  min={-2}
                  max={2}
                  step={0.1}
                  size="small"
                  sx={{ flex: 1, color, "& .MuiSlider-track": { color }, "& .MuiSlider-thumb": { color } }}
                  valueLabelDisplay="auto"
                />
                <Typography variant="caption" sx={{ minWidth: 36, textAlign: "right" }} fontWeight="bold">
                  {(weights[key] ?? 0) >= 0 ? "+" : ""}{(weights[key] ?? 0).toFixed(1)}
                </Typography>
              </Box>
            ))}
          </Box>
        </Collapse>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={loading}>
          Cancel
        </Button>
        <Button
          onClick={handleSubmit}
          variant="contained"
          disabled={loading}
        >
          {isEdit ? "Save" : "Create"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
