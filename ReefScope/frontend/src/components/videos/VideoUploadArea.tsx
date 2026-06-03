import { useCallback, useRef, useState } from "react";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import LinearProgress from "@mui/material/LinearProgress";
import Slider from "@mui/material/Slider";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import CloudUploadIcon from "@mui/icons-material/CloudUpload";
import { uploadVideo } from "../../api/videoApi";
import type { VideoUploadResult } from "../../types/project";

// Browsers report different MIME types for the same container format
// (e.g. AVI → video/x-msvideo or video/avi, MKV → video/x-matroska or video/mkv).
// Checking the prefix "video/" catches all variants including unlisted ones.
const isVideoType = (type: string) => type.startsWith("video/");

const ACCEPTED_EXTENSIONS = new Set([".mp4", ".avi", ".mov", ".mkv", ".webm"]);
const MAX_SIZE_BYTES = 2 * 1024 * 1024 * 1024; // 2 GB

interface VideoUploadAreaProps {
  projectId: string;
  onUploaded: (result: VideoUploadResult) => void;
}

export default function VideoUploadArea({
  projectId,
  onUploaded,
}: VideoUploadAreaProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [sampleFps, setSampleFps] = useState<number>(1.0);
  const [error, setError] = useState<string | null>(null);

  const handleFile = useCallback(
    async (file: File) => {
      const ext = "." + file.name.split(".").pop()?.toLowerCase();
      if (!isVideoType(file.type) && !ACCEPTED_EXTENSIONS.has(ext)) {
        setError(
          `Unsupported file type "${file.type || ext}". Supported: MP4, AVI, MOV, MKV, WebM`
        );
        return;
      }
      if (file.size > MAX_SIZE_BYTES) {
        setError("File exceeds the 2 GB maximum size limit.");
        return;
      }

      setError(null);
      setUploading(true);
      try {
        const result = await uploadVideo(projectId, file, sampleFps);
        onUploaded(result);
      } catch (err: unknown) {
        const msg =
          err instanceof Error ? err.message : "Upload failed. Please try again.";
        setError(msg);
      } finally {
        setUploading(false);
      }
    },
    [projectId, sampleFps, onUploaded]
  );

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setDragOver(false);
      const file = e.dataTransfer.files[0];
      if (file) handleFile(file);
    },
    [handleFile]
  );

  return (
    <Box>
      {error && (
        <Alert severity="error" onClose={() => setError(null)} sx={{ mb: 1 }}>
          {error}
        </Alert>
      )}

      {/* Sample FPS control */}
      <Stack direction="row" alignItems="center" spacing={2} sx={{ mb: 2 }}>
        <Typography variant="body2" sx={{ whiteSpace: "nowrap" }}>
          Sample rate: <strong>{sampleFps} fps</strong>
        </Typography>
        <Slider
          min={0.1}
          max={10}
          step={0.1}
          value={sampleFps}
          onChange={(_e, v) => setSampleFps(v as number)}
          disabled={uploading}
          sx={{ maxWidth: 200 }}
        />
        <Typography variant="caption" color="text.secondary">
          Lower = fewer frames processed
        </Typography>
      </Stack>

      {/* Drop zone */}
      <Box
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={handleDrop}
        sx={{
          border: "2px dashed",
          borderColor: dragOver ? "primary.main" : "divider",
          borderRadius: 2,
          p: 3,
          textAlign: "center",
          bgcolor: dragOver ? "action.hover" : "transparent",
          cursor: uploading ? "default" : "pointer",
          transition: "all 0.2s",
        }}
        onClick={() => !uploading && fileInputRef.current?.click()}
      >
        {uploading ? (
          <Box>
            <Typography variant="body2" sx={{ mb: 1 }}>
              Uploading…
            </Typography>
            <LinearProgress />
          </Box>
        ) : (
          <>
            <CloudUploadIcon
              sx={{ fontSize: 48, color: "text.secondary", mb: 1 }}
            />
            <Typography variant="body1">
              Drag & drop a video here, or click to select
            </Typography>
            <Typography variant="body2" color="text.secondary">
              MP4, AVI, MOV, MKV, WebM · up to 2 GB
            </Typography>
          </>
        )}
      </Box>

      <input
        ref={fileInputRef}
        type="file"
        accept="video/*"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) {
            handleFile(file);
            e.target.value = "";
          }
        }}
      />

      <Button
        variant="outlined"
        startIcon={<CloudUploadIcon />}
        onClick={() => fileInputRef.current?.click()}
        disabled={uploading}
        sx={{ mt: 1 }}
      >
        Select Video
      </Button>
    </Box>
  );
}
