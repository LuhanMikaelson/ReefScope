import { useState } from "react";
import IconButton from "@mui/material/IconButton";
import Tooltip from "@mui/material/Tooltip";
import DownloadIcon from "@mui/icons-material/Download";
import ExportDialog from "./ExportDialog";

interface ProjectExportButtonProps {
  projectId: string;
  projectName: string;
}

export default function ProjectExportButton({
  projectId,
  projectName,
}: ProjectExportButtonProps) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Tooltip title="Export Project">
        <IconButton onClick={() => setOpen(true)}>
          <DownloadIcon />
        </IconButton>
      </Tooltip>

      <ExportDialog
        open={open}
        onClose={() => setOpen(false)}
        projectId={projectId}
        projectName={projectName}
      />
    </>
  );
}
