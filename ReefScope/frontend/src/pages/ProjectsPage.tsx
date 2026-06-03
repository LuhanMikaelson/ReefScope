import { useCallback, useEffect, useState } from "react";
import Box from "@mui/material/Box";
import CircularProgress from "@mui/material/CircularProgress";
import Grid from "@mui/material/Grid";
import Typography from "@mui/material/Typography";
import TextField from "@mui/material/TextField";
import IconButton from "@mui/material/IconButton";
import InputAdornment from "@mui/material/InputAdornment";
import Paper from "@mui/material/Paper";
import AddIcon from "@mui/icons-material/Add";
import SearchIcon from "@mui/icons-material/Search";
import FolderOpenIcon from "@mui/icons-material/FolderOpen";
import Button from "@mui/material/Button";
import { useDispatch, useSelector } from "react-redux";
import type { AppDispatch, RootState } from "../store";
import {
  fetchProjects,
  createProject,
  updateProject,
  deleteProject,
} from "../store/slices/projectSlice";
import type { Project, ProjectCreate, ProjectUpdate } from "../types/project";
import ProjectCard from "../components/projects/ProjectCard";
import ProjectFormDialog from "../components/projects/ProjectFormDialog";
import ProjectImportButton from "../components/projects/ProjectImportButton";
import DeleteConfirmDialog from "../components/projects/DeleteConfirmDialog";
import { figmaColors } from "../theme";

export default function ProjectsPage() {
  const dispatch = useDispatch<AppDispatch>();
  const { projects, listLoading } = useSelector(
    (state: RootState) => state.projects
  );
  const user = useSelector((state: RootState) => state.auth.user);

  const [formOpen, setFormOpen] = useState(false);
  const [editProject, setEditProject] = useState<Project | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Project | null>(null);
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    dispatch(fetchProjects(undefined));
  }, [dispatch]);

  const handleCreate = useCallback(
    async (data: ProjectCreate | ProjectUpdate) => {
      await dispatch(createProject(data as ProjectCreate));
      setFormOpen(false);
    },
    [dispatch]
  );

  const handleEdit = useCallback(
    async (data: ProjectCreate | ProjectUpdate) => {
      if (editProject) {
        await dispatch(
          updateProject({ id: editProject.id, data: data as ProjectUpdate })
        );
        setEditProject(null);
      }
    },
    [dispatch, editProject]
  );

  const handleDelete = useCallback(async () => {
    if (deleteTarget) {
      await dispatch(deleteProject(deleteTarget.id));
      setDeleteTarget(null);
    }
  }, [dispatch, deleteTarget]);

  const filteredProjects = searchQuery
    ? projects.filter((p) =>
        p.name.toLowerCase().includes(searchQuery.toLowerCase())
      )
    : projects;

  const displayName = user?.full_name || user?.username || "User";

  return (
    <Box>
      {/* Welcome banner */}
      <Typography
        variant="h4"
        sx={{
          fontWeight: 700,
          color: figmaColors.navyText,
          mb: 3,
          textAlign: "center",
        }}
      >
        Welcome, {displayName}!
      </Typography>

      {/* Projects container */}
      <Paper sx={{ p: 3, borderRadius: 3 }}>
        {/* Header: Title + Search + Actions */}
        <Box
          sx={{
            display: "flex",
            alignItems: "center",
            gap: 2,
            mb: 3,
          }}
        >
          <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
            <FolderOpenIcon sx={{ color: figmaColors.navyText }} />
            <Typography variant="h5" sx={{ fontWeight: 700 }}>
              Projects
            </Typography>
          </Box>

          <TextField
            placeholder="Search"
            size="small"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            slotProps={{
              input: {
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchIcon fontSize="small" />
                  </InputAdornment>
                ),
              },
            }}
            sx={{ width: 280 }}
          />

          <Box sx={{ ml: "auto", display: "flex", gap: 1 }}>
            <ProjectImportButton />
            <IconButton
              onClick={() => setFormOpen(true)}
              sx={{
                border: "1px solid",
                borderColor: "divider",
                borderRadius: 2,
              }}
            >
              <AddIcon />
            </IconButton>
          </Box>
        </Box>

        {/* Content */}
        {listLoading ? (
          <Box sx={{ display: "flex", justifyContent: "center", mt: 8 }}>
            <CircularProgress />
          </Box>
        ) : filteredProjects.length === 0 ? (
          <Box sx={{ textAlign: "center", mt: 8, mb: 4, color: "text.secondary" }}>
            <FolderOpenIcon sx={{ fontSize: 64, mb: 2, opacity: 0.4 }} />
            <Typography variant="h6" gutterBottom>
              {searchQuery ? "No matching projects" : "No projects yet"}
            </Typography>
            <Typography variant="body2" sx={{ mb: 3 }}>
              {searchQuery
                ? "Try a different search term."
                : "Create your first project to start analyzing coral reef images."}
            </Typography>
            {!searchQuery && (
              <Button
                variant="outlined"
                startIcon={<AddIcon />}
                onClick={() => setFormOpen(true)}
              >
                Create Project
              </Button>
            )}
          </Box>
        ) : (
          <Grid container spacing={3}>
            {filteredProjects.map((p) => (
              <Grid key={p.id} size={{ xs: 12, sm: 6, md: 4 }}>
                <ProjectCard
                  project={p}
                  onEdit={setEditProject}
                  onDelete={setDeleteTarget}
                />
              </Grid>
            ))}
          </Grid>
        )}
      </Paper>

      {/* Create Dialog */}
      <ProjectFormDialog
        open={formOpen}
        onClose={() => setFormOpen(false)}
        onSubmit={handleCreate}
      />

      {/* Edit Dialog */}
      <ProjectFormDialog
        open={!!editProject}
        onClose={() => setEditProject(null)}
        onSubmit={handleEdit}
        project={editProject}
      />

      {/* Delete Dialog */}
      <DeleteConfirmDialog
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        project={deleteTarget}
      />
    </Box>
  );
}
