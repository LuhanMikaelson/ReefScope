import { useState } from "react";
import Button from "@mui/material/Button";
import CircularProgress from "@mui/material/CircularProgress";
import ListItemIcon from "@mui/material/ListItemIcon";
import ListItemText from "@mui/material/ListItemText";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import DataObjectIcon from "@mui/icons-material/DataObject";
import DownloadIcon from "@mui/icons-material/Download";
import PictureAsPdfIcon from "@mui/icons-material/PictureAsPdf";
import TableChartIcon from "@mui/icons-material/TableChart";
import { saveAs } from "file-saver";
import { exportReport } from "../../api/reportApi";
import type { ExportFormat } from "../../types/report";

const LEVEL_LABEL: Record<string, string> = {
  image: "single",
  subproject: "selected",
  project: "all",
};

interface ReportExportMenuProps {
  reportId: string;
  reportType: string;
  projectName?: string;
  locationName?: string;
  generatedAt?: string;
}

const FORMATS: { format: ExportFormat; label: string; icon: React.ReactNode }[] = [
  { format: "pdf", label: "PDF", icon: <PictureAsPdfIcon fontSize="small" /> },
  { format: "csv", label: "CSV", icon: <TableChartIcon fontSize="small" /> },
  { format: "json", label: "JSON", icon: <DataObjectIcon fontSize="small" /> },
];

function slugify(s: string) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
}

export default function ReportExportMenu({
  reportId,
  reportType,
  projectName,
  locationName,
  generatedAt,
}: ReportExportMenuProps) {
  const [anchorEl, setAnchorEl] = useState<null | HTMLElement>(null);
  const [loading, setLoading] = useState(false);

  const handleExport = async (format: ExportFormat) => {
    setAnchorEl(null);
    setLoading(true);
    try {
      const blob = await exportReport(reportId, format);
      const level = LEVEL_LABEL[reportType] ?? reportType;
      const loc = locationName ? slugify(locationName) : "unknown";
      const date = generatedAt
        ? new Date(generatedAt).toISOString().slice(0, 10)
        : new Date().toISOString().slice(0, 10);
      const filename = `${level}_${loc}_${date}.${format}`;
      saveAs(blob, filename);
    } catch {
      // Error handled by interceptor
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <Button
        variant="outlined"
        size="small"
        startIcon={loading ? <CircularProgress size={16} /> : <DownloadIcon />}
        onClick={(e) => setAnchorEl(e.currentTarget)}
        disabled={loading}
      >
        Export
      </Button>
      <Menu
        anchorEl={anchorEl}
        open={Boolean(anchorEl)}
        onClose={() => setAnchorEl(null)}
      >
        {FORMATS.map(({ format, label, icon }) => (
          <MenuItem key={format} onClick={() => handleExport(format)}>
            <ListItemIcon>{icon}</ListItemIcon>
            <ListItemText>{label}</ListItemText>
          </MenuItem>
        ))}
      </Menu>
    </>
  );
}
