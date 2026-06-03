import { useEffect, useRef, useState } from "react";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import CircularProgress from "@mui/material/CircularProgress";
import Dialog from "@mui/material/Dialog";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import Divider from "@mui/material/Divider";
import IconButton from "@mui/material/IconButton";
import Tab from "@mui/material/Tab";
import Tabs from "@mui/material/Tabs";
import Typography from "@mui/material/Typography";
import CloseIcon from "@mui/icons-material/Close";
import CalculateIcon from "@mui/icons-material/Calculate";
import DownloadIcon from "@mui/icons-material/Download";
import type { VideoDetail, VideoListItem } from "../../types/project";
import { getVideo, getVideoObjectUrl, downloadVideo } from "../../api/videoApi";
import CoverageChart from "../analysis/CoverageChart";
import HealthScoreBadge from "../analysis/HealthScoreBadge";
import AlertPanel from "../analysis/AlertPanel";
import { assessImageHealth } from "../../utils/healthScoring";

function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  return `${(bytes / 1024 / 1024 / 1024).toFixed(2)} GB`;
}

function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

interface VideoDetailModalProps {
  video: VideoListItem | null;
  onClose: () => void;
  healthScoringEnabled?: boolean;
}

export default function VideoDetailModal({ video, onClose, healthScoringEnabled = false }: VideoDetailModalProps) {
  const [tab, setTab] = useState<"original" | "segmented">("original");
  const [originalUrl, setOriginalUrl] = useState<string | null>(null);
  const [segmentedUrl, setSegmentedUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [videoDetail, setVideoDetail] = useState<VideoDetail | null>(null);
  const [showHealth, setShowHealth] = useState(false);
  const urlsRef = useRef<string[]>([]);

  useEffect(() => {
    if (!video) return;
    setVideoDetail(null);
    getVideo(video.id).then((d) => setVideoDetail(d)).catch(() => {});
  }, [video?.id]);

  useEffect(() => {
    if (!video) return;

    let cancelled = false;
    setLoading(true);
    setError(null);
    setOriginalUrl(null);
    setSegmentedUrl(null);

    const toRevoke = [...urlsRef.current];
    urlsRef.current = [];

    const loadUrls = async () => {
      try {
        const origUrl = await getVideoObjectUrl(video.id, "original");
        if (cancelled) { URL.revokeObjectURL(origUrl); return; }
        urlsRef.current.push(origUrl);
        setOriginalUrl(origUrl);

        if (video.status === "completed") {
          const segUrl = await getVideoObjectUrl(video.id, "segmented");
          if (cancelled) { URL.revokeObjectURL(segUrl); return; }
          urlsRef.current.push(segUrl);
          setSegmentedUrl(segUrl);
        }
      } catch {
        if (!cancelled) setError("Failed to load video. Please try again.");
      } finally {
        if (!cancelled) setLoading(false);
        toRevoke.forEach((u) => URL.revokeObjectURL(u));
      }
    };

    loadUrls();
    return () => { cancelled = true; };
  }, [video?.id]);

  // Revoke object URLs when modal fully closes
  const handleClose = () => {
    urlsRef.current.forEach((u) => URL.revokeObjectURL(u));
    urlsRef.current = [];
    setOriginalUrl(null);
    setSegmentedUrl(null);
    setVideoDetail(null);
    setShowHealth(false);
    setTab("original");
    onClose();
  };

  const currentUrl = tab === "original" ? originalUrl : segmentedUrl;

  const videoAggregateCoverage = videoDetail?.aggregate_class_stats
    ? Object.fromEntries(
        Object.entries(videoDetail.aggregate_class_stats).map(([k, v]) => [k, v.mean_percentage])
      )
    : null;

  const videoHealth = videoAggregateCoverage && video
    ? assessImageHealth(video.id, videoAggregateCoverage)
    : null;

  return (
    <Dialog open={!!video} onClose={handleClose} maxWidth="lg" fullWidth>
      <DialogTitle sx={{ display: "flex", alignItems: "center", pr: 1 }}>
        <Typography variant="h6" sx={{ flex: 1 }} noWrap>
          {video?.filename}
        </Typography>
        {video?.status === "completed" && (
          <IconButton
            size="small"
            title="Download segmented video"
            onClick={() => downloadVideo(video.id)}
            sx={{ mr: 1 }}
          >
            <DownloadIcon />
          </IconButton>
        )}
        <IconButton onClick={handleClose} aria-label="close">
          <CloseIcon />
        </IconButton>
      </DialogTitle>

      <DialogContent dividers sx={{ p: 0 }}>
        {video?.status === "completed" && (
          <Tabs
            value={tab}
            onChange={(_, v) => setTab(v)}
            sx={{ px: 2, borderBottom: 1, borderColor: "divider" }}
          >
            <Tab label="Original" value="original" />
            <Tab label="Segmented" value="segmented" />
          </Tabs>
        )}

        <Box sx={{ p: 2, display: "flex", gap: 2 }}>
          {/* Video player */}
          <Box sx={{ flex: 1, display: "flex", justifyContent: "center", alignItems: "center", minHeight: 360 }}>
            {loading ? (
              <CircularProgress />
            ) : error ? (
              <Typography color="error">{error}</Typography>
            ) : currentUrl ? (
              <video
                key={currentUrl}
                src={currentUrl}
                controls
                style={{ maxWidth: "100%", maxHeight: 480, borderRadius: 4, background: "#000" }}
              />
            ) : null}
          </Box>

          {/* Metadata panel */}
          {video && (
            <Box sx={{ width: 220, flexShrink: 0 }}>
              <Typography variant="subtitle2" gutterBottom>Details</Typography>
              <Typography variant="body2" color="text.secondary">
                Size: {formatBytes(video.size)}
              </Typography>
              {video.duration_seconds != null && (
                <Typography variant="body2" color="text.secondary">
                  Duration: {formatDuration(video.duration_seconds)}
                </Typography>
              )}
              <Typography variant="body2" color="text.secondary">
                Sample FPS: {video.sample_fps}
              </Typography>
              {video.original_fps != null && (
                <Typography variant="body2" color="text.secondary">
                  Original FPS: {video.original_fps}
                </Typography>
              )}
              {video.sampled_frame_count != null && (
                <Typography variant="body2" color="text.secondary">
                  Frames analyzed: {video.sampled_frame_count}
                </Typography>
              )}
              <Typography variant="body2" color="text.secondary">
                Uploaded: {new Date(video.uploaded_at).toLocaleDateString()}
              </Typography>
              {video.processed_at && (
                <Typography variant="body2" color="text.secondary">
                  Analyzed: {new Date(video.processed_at).toLocaleDateString()}
                </Typography>
              )}
              {videoAggregateCoverage && Object.keys(videoAggregateCoverage).length > 0 && (
                <>
                  <Divider sx={{ my: 1.5 }} />
                  {videoHealth && (
                    (healthScoringEnabled || showHealth) ? (
                      <>
                        <Box sx={{ display: "flex", justifyContent: "center", mb: 1 }}>
                          <HealthScoreBadge score={videoHealth.score} grade={videoHealth.grade} size="small" />
                        </Box>
                        <Divider sx={{ my: 1 }} />
                      </>
                    ) : (
                      <Box sx={{ mb: 1.5 }}>
                        <Button
                          size="small"
                          variant="outlined"
                          startIcon={<CalculateIcon />}
                          fullWidth
                          onClick={() => setShowHealth(true)}
                        >
                          Calculate Health Score
                        </Button>
                      </Box>
                    )
                  )}
                  <Typography variant="subtitle2" gutterBottom>
                    Avg. Coverage
                  </Typography>
                  <CoverageChart coverage={videoAggregateCoverage} height={180} />
                  {videoHealth && (healthScoringEnabled || showHealth) && (
                    <>
                      <Divider sx={{ my: 1 }} />
                      <Typography variant="subtitle2" gutterBottom>Alerts</Typography>
                      <AlertPanel alerts={videoHealth.alerts} />
                    </>
                  )}
                </>
              )}
              {video.status === "completed" && (
                <>
                  <Divider sx={{ my: 1.5 }} />
                  <Button
                    size="small"
                    startIcon={<DownloadIcon />}
                    onClick={() => downloadVideo(video.id)}
                    fullWidth
                  >
                    Download segmented
                  </Button>
                </>
              )}
            </Box>
          )}
        </Box>
      </DialogContent>
    </Dialog>
  );
}
