import Box from "@mui/material/Box";
import ImageList from "@mui/material/ImageList";
import ImageListItem from "@mui/material/ImageListItem";
import ImageListItemBar from "@mui/material/ImageListItemBar";
import Typography from "@mui/material/Typography";
import PhotoIcon from "@mui/icons-material/Photo";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import type { ImageListItem as ImageItem } from "../../types/project";

interface ImageGridProps {
  images: ImageItem[];
  onImageClick: (imageId: string) => void;
  analyzedImageIds?: Set<string>;
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function ImageGrid({
  images,
  onImageClick,
  analyzedImageIds,
}: ImageGridProps) {
  if (images.length === 0) {
    return (
      <Box sx={{ textAlign: "center", py: 4, color: "text.secondary" }}>
        <PhotoIcon sx={{ fontSize: 48, opacity: 0.4, mb: 1 }} />
        <Typography variant="body2">
          No images yet. Upload images above.
        </Typography>
      </Box>
    );
  }

  return (
    <ImageList cols={4} gap={8} sx={{ mt: 1 }}>
      {images.map((img) => (
        <ImageListItem
          key={img.id}
          sx={{
            cursor: "pointer",
            borderRadius: 1,
            overflow: "hidden",
            "&:hover": { opacity: 0.85 },
          }}
          onClick={() => onImageClick(img.id)}
        >
          <Box sx={{ position: "relative" }}>
            <img
              src={`data:image/jpeg;base64,${img.thumbnail_base64}`}
              alt={img.filename}
              loading="lazy"
              style={{ objectFit: "cover", height: 160, width: "100%" }}
            />
            {analyzedImageIds?.has(img.id) && (
              <CheckCircleIcon
                sx={{
                  position: "absolute",
                  top: 4,
                  right: 4,
                  fontSize: 20,
                  color: "#4caf50",
                  bgcolor: "rgba(0,0,0,0.5)",
                  borderRadius: "50%",
                }}
              />
            )}
          </Box>
          <ImageListItemBar
            title={img.filename}
            subtitle={formatSize(img.size)}
            sx={{
              "& .MuiImageListItemBar-title": { fontSize: "0.75rem" },
              "& .MuiImageListItemBar-subtitle": { fontSize: "0.65rem" },
            }}
          />
        </ImageListItem>
      ))}
    </ImageList>
  );
}
