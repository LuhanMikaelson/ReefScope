import { useCallback, useRef, useState } from "react";
import Paper from "@mui/material/Paper";
import Typography from "@mui/material/Typography";
import Button from "@mui/material/Button";
import CloudUploadIcon from "@mui/icons-material/CloudUpload";
import { useDispatch } from "react-redux";
import { setPreviewUrl } from "../../store/slices/inferenceSlice";
import { showSnackbar } from "../../store/slices/uiSlice";
import {
  ACCEPTED_IMAGE_EXTENSIONS,
  ACCEPTED_IMAGE_TYPES,
  MAX_IMAGE_SIZE_BYTES,
  MAX_IMAGE_SIZE_MB,
} from "../../utils/constants";

interface Props {
  onFileSelected: (file: File) => void;
}

export default function ImageUploader({ onFileSelected }: Props) {
  const dispatch = useDispatch();
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);

  const validateAndSelect = useCallback(
    (file: File) => {
      if (!ACCEPTED_IMAGE_TYPES.includes(file.type)) {
        dispatch(
          showSnackbar({
            message: "Unsupported file type. Use JPG, PNG, TIFF, or WebP.",
            severity: "error",
          })
        );
        return;
      }
      if (file.size > MAX_IMAGE_SIZE_BYTES) {
        dispatch(
          showSnackbar({
            message: `File exceeds ${MAX_IMAGE_SIZE_MB}MB limit.`,
            severity: "error",
          })
        );
        return;
      }
      const url = URL.createObjectURL(file);
      dispatch(setPreviewUrl(url));
      onFileSelected(file);
    },
    [dispatch, onFileSelected]
  );

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setDragOver(false);
      const file = e.dataTransfer.files?.[0];
      if (file) validateAndSelect(file);
    },
    [validateAndSelect]
  );

  const handleFileInput = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (file) validateAndSelect(file);
    },
    [validateAndSelect]
  );

  return (
    <Paper
      elevation={dragOver ? 8 : 2}
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={handleDrop}
      sx={{
        p: 6,
        textAlign: "center",
        border: "2px dashed",
        borderColor: dragOver ? "primary.main" : "grey.300",
        bgcolor: dragOver ? "action.hover" : "background.paper",
        cursor: "pointer",
        transition: "all 0.2s",
        "&:hover": {
          borderColor: "primary.light",
          bgcolor: "action.hover",
        },
      }}
      onClick={() => inputRef.current?.click()}
    >
      <input
        ref={inputRef}
        type="file"
        accept={ACCEPTED_IMAGE_EXTENSIONS}
        hidden
        onChange={handleFileInput}
      />
      <CloudUploadIcon sx={{ fontSize: 64, color: "grey.400", mb: 2 }} />
      <Typography variant="h6" gutterBottom>
        Drop a coral reef image here
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        or click to browse (JPG, PNG, TIFF, WebP up to {MAX_IMAGE_SIZE_MB}MB)
      </Typography>
      <Button variant="outlined" startIcon={<CloudUploadIcon />}>
        Browse Files
      </Button>
    </Paper>
  );
}
