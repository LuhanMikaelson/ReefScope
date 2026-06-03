import { useCallback, useRef, useState } from "react";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import CircularProgress from "@mui/material/CircularProgress";
import Typography from "@mui/material/Typography";
import Alert from "@mui/material/Alert";
import CloudUploadIcon from "@mui/icons-material/CloudUpload";
import { useDispatch, useSelector } from "react-redux";
import type { AppDispatch, RootState } from "../../store";
import { uploadImages } from "../../store/slices/projectSlice";

const ACCEPTED_TYPES = ["image/jpeg", "image/png"];
const WARN_SIZE = 10 * 1024 * 1024; // 10 MB
const MAX_SIZE = 50 * 1024 * 1024; // 50 MB

interface ImageUploadAreaProps {
  projectId: string;
}

export default function ImageUploadArea({ projectId }: ImageUploadAreaProps) {
  const dispatch = useDispatch<AppDispatch>();
  const { uploading } = useSelector((state: RootState) => state.projects);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);
  const [warnings, setWarnings] = useState<string[]>([]);

  const processFiles = useCallback(
    (fileList: FileList | File[]) => {
      const files = Array.from(fileList);
      const valid: File[] = [];
      const warns: string[] = [];

      for (const f of files) {
        if (!ACCEPTED_TYPES.includes(f.type)) {
          warns.push(`${f.name}: Only JPEG and PNG are supported`);
          continue;
        }
        if (f.size > MAX_SIZE) {
          warns.push(`${f.name}: Exceeds 50MB limit`);
          continue;
        }
        if (f.size > WARN_SIZE) {
          warns.push(`${f.name}: Large file (${(f.size / 1024 / 1024).toFixed(1)}MB)`);
        }
        valid.push(f);
      }

      setWarnings(warns);

      if (valid.length > 0) {
        dispatch(uploadImages({ projectId, files: valid }));
      }
    },
    [dispatch, projectId]
  );

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setDragOver(false);
      if (e.dataTransfer.files.length > 0) {
        processFiles(e.dataTransfer.files);
      }
    },
    [processFiles]
  );

  return (
    <Box>
      {warnings.length > 0 && (
        <Alert
          severity="warning"
          onClose={() => setWarnings([])}
          sx={{ mb: 1 }}
        >
          {warnings.map((w, i) => (
            <Typography key={i} variant="body2">
              {w}
            </Typography>
          ))}
        </Alert>
      )}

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
          cursor: "pointer",
          transition: "all 0.2s",
        }}
        onClick={() => fileInputRef.current?.click()}
      >
        {uploading ? (
          <CircularProgress size={40} />
        ) : (
          <>
            <CloudUploadIcon
              sx={{ fontSize: 48, color: "text.secondary", mb: 1 }}
            />
            <Typography variant="body1">
              Drag & drop images here, or click to select
            </Typography>
            <Typography variant="body2" color="text.secondary">
              JPEG and PNG, up to 50MB each
            </Typography>
          </>
        )}
      </Box>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png"
        multiple
        hidden
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            processFiles(e.target.files);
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
        Select Files
      </Button>
    </Box>
  );
}
