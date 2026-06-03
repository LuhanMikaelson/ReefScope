import Card from "@mui/material/Card";
import CardMedia from "@mui/material/CardMedia";
import CardContent from "@mui/material/CardContent";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Typography from "@mui/material/Typography";
import IconButton from "@mui/material/IconButton";
import DeleteIcon from "@mui/icons-material/Delete";
import EditIcon from "@mui/icons-material/Edit";
import { useNavigate } from "react-router-dom";
import type { Project } from "../../types/project";
import { figmaColors } from "../../theme";

interface ProjectCardProps {
  project: Project;
  onEdit?: (project: Project) => void;
  onDelete?: (project: Project) => void;
}

function getStatus(project: Project): { label: string; color: string } {
  const total = project.image_count + project.video_count;
  const analyzed = project.analyzed_count + project.analyzed_video_count;
  if (total === 0)
    return { label: "No Samples", color: figmaColors.statusNotProcessed };
  if (analyzed === 0)
    return { label: "Not Processed", color: figmaColors.statusNotProcessed };
  if (analyzed < total)
    return { label: `In Progress (${analyzed}/${total})`, color: "#ff9800" };
  return { label: "Completed", color: "#4caf50" };
}

export default function ProjectCard({ project, onEdit, onDelete }: ProjectCardProps) {
  const navigate = useNavigate();
  const status = getStatus(project);

  const locationText = project.location
    ? (project.location.name ?? `${project.location.coordinates[1].toFixed(2)}, ${project.location.coordinates[0].toFixed(2)}`)
    : null;

  return (
    <Card
      sx={{
        height: "100%",
        display: "flex",
        flexDirection: "column",
        borderRadius: 3,
        overflow: "hidden",
      }}
    >
      {/* Thumbnail */}
      <Box sx={{ position: "relative" }}>
        {project.cover_thumbnail ? (
          <CardMedia
            component="img"
            height={200}
            image={`data:image/jpeg;base64,${project.cover_thumbnail}`}
            alt={project.name}
            sx={{ objectFit: "cover" }}
          />
        ) : (
          <Box
            sx={{
              height: 200,
              background:
                "linear-gradient(135deg, #0d2b4e 0%, #1a6b8a 50%, #4EDCD0 100%)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Typography sx={{ color: "rgba(255,255,255,0.4)", fontSize: 48 }}>
              🐠
            </Typography>
          </Box>
        )}
        {/* Action buttons */}
        <Box
          sx={{
            position: "absolute",
            top: 8,
            right: 8,
            display: "flex",
            gap: 0.5,
          }}
        >
          {onEdit && (
            <IconButton
              size="small"
              onClick={(e) => { e.stopPropagation(); onEdit(project); }}
              sx={{
                bgcolor: "rgba(255,255,255,0.8)",
                "&:hover": { bgcolor: "rgba(255,255,255,0.95)" },
              }}
            >
              <EditIcon fontSize="small" sx={{ color: figmaColors.navyText }} />
            </IconButton>
          )}
          {onDelete && (
            <IconButton
              size="small"
              onClick={(e) => { e.stopPropagation(); onDelete(project); }}
              sx={{
                bgcolor: "rgba(255,255,255,0.8)",
                "&:hover": { bgcolor: "rgba(255,0,0,0.1)" },
              }}
            >
              <DeleteIcon fontSize="small" sx={{ color: "#d32f2f" }} />
            </IconButton>
          )}
        </Box>
      </Box>

      {/* Content */}
      <CardContent sx={{ flexGrow: 1, display: "flex", flexDirection: "column" }}>
        <Typography
          variant="h6"
          noWrap
          sx={{ fontWeight: 700, color: figmaColors.navyText, mb: 0.5 }}
        >
          {project.name}
        </Typography>

        {locationText && (
          <Typography variant="body2" color="text.secondary" noWrap>
            {locationText}
          </Typography>
        )}

        <Typography variant="body2" color="text.secondary">
          Images: {project.image_count} · Videos: {project.video_count}
        </Typography>

        <Box
          sx={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            mt: "auto",
            pt: 1.5,
          }}
        >
          <Typography
            variant="body2"
            sx={{ fontWeight: 600, color: status.color }}
          >
            Status : {status.label}
          </Typography>
          <Button
            variant="contained"
            size="small"
            onClick={() => navigate(`/projects/${project.id}`)}
            sx={{
              borderRadius: 2,
              px: 2,
              bgcolor: figmaColors.primaryButton,
              "&:hover": { bgcolor: "#0e2440" },
            }}
          >
            Open project
          </Button>
        </Box>
      </CardContent>
    </Card>
  );
}
