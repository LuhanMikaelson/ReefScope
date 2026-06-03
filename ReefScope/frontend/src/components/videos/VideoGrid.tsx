/**
 * VideoGrid — pure controlled table, mirrors the Samples image table.
 * All selection state and toolbar actions live in the parent (ProjectDetailPage).
 */
import { useCallback, useEffect, useRef, useState } from "react";
import Box from "@mui/material/Box";
import Checkbox from "@mui/material/Checkbox";
import Chip from "@mui/material/Chip";
import IconButton from "@mui/material/IconButton";
import LinearProgress from "@mui/material/LinearProgress";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import DownloadIcon from "@mui/icons-material/Download";
import { getVideoStatus } from "../../api/videoApi";
import type { VideoListItem, VideoTaskStatus } from "../../types/project";

const POLL_INTERVAL_MS = 3000;

function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024)
    return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  return `${(bytes / 1024 / 1024 / 1024).toFixed(2)} GB`;
}

function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

// ── Status cell with automatic polling while running ─────────────────────────

interface StatusCellProps {
  video: VideoListItem;
  onStatusUpdate: (id: string, patch: Partial<VideoListItem>) => void;
}

function StatusCell({ video, onStatusUpdate }: StatusCellProps) {
  const [progress, setProgress] = useState(0);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const stopPolling = useCallback(() => {
    if (intervalRef.current !== null) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (video.status !== "pending" && video.status !== "running") {
      stopPolling();
      return;
    }
    const poll = async () => {
      try {
        const s: VideoTaskStatus = await getVideoStatus(video.id);
        setProgress(s.progress);
        if (s.status === "completed" || s.status === "failed") {
          stopPolling();
          onStatusUpdate(video.id, { status: s.status });
        }
      } catch { /* ignore transient errors */ }
    };
    poll();
    intervalRef.current = setInterval(poll, POLL_INTERVAL_MS);
    return stopPolling;
  }, [video.id, video.status, stopPolling, onStatusUpdate]);

  const colorMap: Record<VideoListItem["status"], "default" | "warning" | "info" | "success" | "error"> = {
    uploaded: "default",
    pending:  "warning",
    running:  "info",
    completed:"success",
    failed:   "error",
  };
  const labelMap: Record<VideoListItem["status"], string> = {
    uploaded:  "Not analyzed",
    pending:   "Queued",
    running:   "Analyzing…",
    completed: "Completed",
    failed:    "Failed",
  };

  return (
    <Box>
      <Chip label={labelMap[video.status]} color={colorMap[video.status]} size="small" />
      {(video.status === "pending" || video.status === "running") && (
        <LinearProgress
          variant="determinate"
          value={progress * 100}
          sx={{ mt: 0.5, height: 4, borderRadius: 2 }}
        />
      )}
    </Box>
  );
}

// ── Main component ────────────────────────────────────────────────────────────

export interface VideoGridProps {
  videos: VideoListItem[];
  selectedIds: Set<string>;
  onToggleOne: (id: string) => void;
  onToggleAll: () => void;
  onStatusUpdate: (id: string, patch: Partial<VideoListItem>) => void;
  onDownload: (videoId: string) => void;
  onRowClick?: (video: VideoListItem) => void;
}

export default function VideoGrid({
  videos,
  selectedIds,
  onToggleOne,
  onToggleAll,
  onStatusUpdate,
  onDownload,
  onRowClick,
}: VideoGridProps) {
  if (videos.length === 0) {
    return (
      <Typography variant="body2" color="text.secondary" align="center" sx={{ py: 2 }}>
        No videos yet. Click + to upload.
      </Typography>
    );
  }

  const allSelected = videos.length > 0 && selectedIds.size === videos.length;
  const someSelected = selectedIds.size > 0 && !allSelected;

  return (
    <Table size="small">
      <TableHead>
        <TableRow>
          <TableCell padding="checkbox">
            <Checkbox
              indeterminate={someSelected}
              checked={allSelected}
              onChange={onToggleAll}
              size="small"
            />
          </TableCell>
          <TableCell>Name</TableCell>
          <TableCell>Size</TableCell>
          <TableCell>Duration</TableCell>
          <TableCell>Sample FPS</TableCell>
          <TableCell>Frames</TableCell>
          <TableCell>Status</TableCell>
          <TableCell align="right">Actions</TableCell>
        </TableRow>
      </TableHead>
      <TableBody>
        {videos.map((v) => {
          const isSelected = selectedIds.has(v.id);
          return (
            <TableRow
              key={v.id}
              hover
              selected={isSelected}
              sx={{ cursor: "pointer" }}
              onClick={() => onRowClick ? onRowClick(v) : onToggleOne(v.id)}
            >
              <TableCell padding="checkbox" onClick={(e) => e.stopPropagation()}>
                <Checkbox
                  checked={isSelected}
                  onChange={() => onToggleOne(v.id)}
                  size="small"
                />
              </TableCell>
              <TableCell>
                <Typography variant="body2" sx={{ wordBreak: "break-all" }}>
                  {v.filename}
                </Typography>
              </TableCell>
              <TableCell>{formatBytes(v.size)}</TableCell>
              <TableCell>
                {v.duration_seconds != null ? formatDuration(v.duration_seconds) : "—"}
              </TableCell>
              <TableCell>{v.sample_fps}</TableCell>
              <TableCell>{v.sampled_frame_count ?? "—"}</TableCell>
              <TableCell onClick={(e) => e.stopPropagation()}>
                <StatusCell video={v} onStatusUpdate={onStatusUpdate} />
              </TableCell>
              <TableCell align="right" onClick={(e) => e.stopPropagation()}>
                <Tooltip
                  title={
                    v.status !== "completed"
                      ? "Available after analysis completes"
                      : "Download segmented video"
                  }
                >
                  <span>
                    <IconButton
                      size="small"
                      onClick={() => onDownload(v.id)}
                      disabled={v.status !== "completed"}
                    >
                      <DownloadIcon fontSize="small" />
                    </IconButton>
                  </span>
                </Tooltip>
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
