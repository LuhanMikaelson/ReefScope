/**
 * MediaUploadArea — accepts both images (JPEG/PNG) and videos (MP4, AVI, MOV, MKV, WebM)
 * in a single drag-and-drop zone. Images are dispatched through the existing Redux
 * uploadImages thunk; videos are uploaded via videoApi and reported through onVideoUploaded.
 */
import { useCallback, useRef, useState } from "react";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import LinearProgress from "@mui/material/LinearProgress";
import Slider from "@mui/material/Slider";
import Stack from "@mui/material/Stack";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import CloudUploadIcon from "@mui/icons-material/CloudUpload";
import { useDispatch, useSelector } from "react-redux";
import type { AppDispatch, RootState } from "../../store";
import { uploadImages } from "../../store/slices/projectSlice";
import * as videoApi from "../../api/videoApi";
import type { VideoUploadResult } from "../../types/project";

const IMAGE_TYPES = new Set(["image/jpeg", "image/png"]);
const IMAGE_MAX_BYTES = 50 * 1024 * 1024; // 50 MB
const VIDEO_MAX_BYTES = 2 * 1024 * 1024 * 1024; // 2 GB

const isVideoFile = (f: File) =>
  f.type.startsWith("video/") ||
  /\.(mp4|avi|mov|mkv|webm)$/i.test(f.name);

const isImageFile = (f: File) => IMAGE_TYPES.has(f.type);

interface MediaUploadAreaProps {
  projectId: string;
  onVideoUploaded: (result: VideoUploadResult) => void;
}

export default function MediaUploadArea({
  projectId,
  onVideoUploaded,
}: MediaUploadAreaProps) {
  const dispatch = useDispatch<AppDispatch>();
  const { uploading: imageUploading } = useSelector(
    (state: RootState) => state.projects
  );

  const imageInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);

  const [dragOver, setDragOver] = useState(false);
  const [videoUploading, setVideoUploading] = useState(false);
  const [sampleFps, setSampleFps] = useState<number>(1.0);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  const busy = imageUploading || videoUploading;

  const processFiles = useCallback(
    async (fileList: FileList | File[]) => {
      const files = Array.from(fileList);
      const imageFiles: File[] = [];
      const videoFiles: File[] = [];
      const warns: string[] = [];

      for (const f of files) {
        if (isImageFile(f)) {
          if (f.size > IMAGE_MAX_BYTES) {
            warns.push(`${f.name}: Exceeds 50 MB image limit — skipped`);
          } else {
            imageFiles.push(f);
          }
        } else if (isVideoFile(f)) {
          if (f.size > VIDEO_MAX_BYTES) {
            warns.push(`${f.name}: Exceeds 2 GB video limit — skipped`);
          } else {
            videoFiles.push(f);
          }
        } else {
          warns.push(
            `${f.name}: Unsupported format — use JPEG/PNG for images or MP4/AVI/MOV/MKV/WebM for videos`
          );
        }
      }

      setWarnings(warns);
      setError(null);

      // Upload images via Redux (handles multiple files)
      if (imageFiles.length > 0) {
        dispatch(uploadImages({ projectId, files: imageFiles }));
      }

      // Upload videos sequentially (each is a separate processing job)
      if (videoFiles.length > 0) {
        setVideoUploading(true);
        try {
          for (const vf of videoFiles) {
            const result = await videoApi.uploadVideo(projectId, vf, sampleFps);
            onVideoUploaded(result);
          }
        } catch (err: unknown) {
          setError(
            err instanceof Error
              ? err.message
              : "Video upload failed. Please try again."
          );
        } finally {
          setVideoUploading(false);
        }
      }
    },
    [dispatch, projectId, sampleFps, onVideoUploaded]
  );

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setDragOver(false);
      if (e.dataTransfer.files.length > 0) processFiles(e.dataTransfer.files);
    },
    [processFiles]
  );

  return (
    <Box>
      {warnings.length > 0 && (
        <Alert severity="warning" onClose={() => setWarnings([])} sx={{ mb: 1 }}>
          {warnings.map((w, i) => (
            <Typography key={i} variant="body2">{w}</Typography>
          ))}
        </Alert>
      )}
      {error && (
        <Alert severity="error" onClose={() => setError(null)} sx={{ mb: 1 }}>
          {error}
        </Alert>
      )}

      {/* Sample FPS control for videos */}
      <Stack direction="row" alignItems="center" spacing={2} sx={{ mb: 2 }}>
        <Tooltip title="How many frames per second to extract and segment from uploaded videos. Lower = faster processing.">
          <Typography variant="body2" sx={{ whiteSpace: "nowrap", cursor: "default" }}>
            Video sample rate: <strong>{sampleFps} fps</strong>
          </Typography>
        </Tooltip>
        <Slider
          min={0.1}
          max={10}
          step={0.1}
          value={sampleFps}
          onChange={(_e, v) => setSampleFps(v as number)}
          disabled={busy}
          sx={{ maxWidth: 180 }}
        />
        <Typography variant="caption" color="text.secondary">
          Lower = fewer frames processed
        </Typography>
      </Stack>

      {/* Unified drop zone */}
      <Box
        onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
        onDragLeave={() => setDragOver(false)}
        onDrop={handleDrop}
        sx={{
          border: "2px dashed",
          borderColor: dragOver ? "primary.main" : "divider",
          borderRadius: 2,
          p: 3,
          textAlign: "center",
          bgcolor: dragOver ? "action.hover" : "transparent",
          cursor: busy ? "default" : "pointer",
          transition: "all 0.2s",
        }}
        onClick={() => !busy && imageInputRef.current?.click()}
      >
        {busy ? (
          <Box>
            <Typography variant="body2" sx={{ mb: 1 }}>
              {videoUploading ? "Uploading video…" : "Uploading images…"}
            </Typography>
            <LinearProgress />
          </Box>
        ) : (
          <>
            <CloudUploadIcon sx={{ fontSize: 48, color: "text.secondary", mb: 1 }} />
            <Typography variant="body1">
              Drag & drop files here, or use the buttons below
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Images: JPEG, PNG · up to 50 MB each
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Videos: MP4, AVI, MOV, MKV, WebM · up to 2 GB
            </Typography>
          </>
        )}
      </Box>

      {/* Separate file inputs so the OS picker filters correctly */}
      <input
        ref={imageInputRef}
        type="file"
        accept="image/jpeg,image/png"
        multiple
        hidden
        onChange={(e) => {
          if (e.target.files?.length) {
            processFiles(e.target.files);
            e.target.value = "";
          }
        }}
      />
      <input
        ref={videoInputRef}
        type="file"
        accept="video/*"
        hidden
        onChange={(e) => {
          if (e.target.files?.length) {
            processFiles(e.target.files);
            e.target.value = "";
          }
        }}
      />

      {/* Explicit buttons for each type (clicking drop zone opens image picker by default) */}
      <Stack direction="row" spacing={1} sx={{ mt: 1 }}>
        <Button
          variant="outlined"
          startIcon={<CloudUploadIcon />}
          onClick={() => imageInputRef.current?.click()}
          disabled={busy}
          size="small"
        >
          Select Images
        </Button>
        <Button
          variant="outlined"
          startIcon={<CloudUploadIcon />}
          onClick={() => videoInputRef.current?.click()}
          disabled={busy}
          size="small"
        >
          Select Video
        </Button>
      </Stack>
    </Box>
  );
}
