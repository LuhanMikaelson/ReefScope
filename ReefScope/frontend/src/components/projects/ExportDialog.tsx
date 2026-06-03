import React, { useEffect, useState, useCallback } from "react";
import {
  Box,
  Button,
  Checkbox,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControl,
  FormControlLabel,
  LinearProgress,
  Radio,
  RadioGroup,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import { useDispatch, useSelector } from "react-redux";
import type { AppDispatch, RootState } from "../../store";
import { exportProjectZip } from "../../store/slices/projectSlice";
import * as projectApi from "../../api/projectApi";
import type { Project } from "../../types/project";

interface SubprojectNode {
  project: Project;
  children: SubprojectNode[];
  loading: boolean;
  expanded: boolean;
  fetched: boolean;
}

function buildNode(project: Project): SubprojectNode {
  return { project, children: [], loading: false, expanded: false, fetched: false };
}

interface ExportDialogProps {
  open: boolean;
  onClose: () => void;
  projectId: string;
  projectName: string;
}

export default function ExportDialog({
  open,
  onClose,
  projectId,
  projectName,
}: ExportDialogProps) {
  const dispatch = useDispatch<AppDispatch>();
  const { exporting, exportError } = useSelector(
    (s: RootState) => s.projects
  );

  const defaultFilename = () => {
    const date = new Date().toISOString().slice(0, 10).replace(/-/g, "");
    const safe = projectName.replace(/[<>:"/\\|?*]+/g, "_").trim() || "unnamed";
    return `${safe}_export_${date}`;
  };

  const [filename, setFilename] = useState(defaultFilename);
  const [scope, setScope] = useState<"all" | "selected">("all");
  const [rootNode, setRootNode] = useState<SubprojectNode | null>(null);
  const [loadingRoot, setLoadingRoot] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [progress, setProgress] = useState(0);

  // Reset when opened
  useEffect(() => {
    if (open) {
      setFilename(defaultFilename());
      setScope("all");
      setSelected(new Set());
      setRootNode(null);
      setProgress(0);
    }
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  // Fetch top-level children when "selected" scope is chosen
  useEffect(() => {
    if (scope === "selected" && !rootNode && !loadingRoot) {
      setLoadingRoot(true);
      projectApi
        .getProjectChildren(projectId)
        .then(({ projects }) => {
          const nodes = projects.map(buildNode);
          setRootNode({ project: { id: projectId } as Project, children: nodes, loading: false, expanded: true, fetched: true });
          // Pre-select all
          const ids = new Set(projects.map((p) => p.id));
          setSelected(ids);
        })
        .finally(() => setLoadingRoot(false));
    }
  }, [scope, rootNode, loadingRoot, projectId]);

  const fetchChildren = useCallback(async (nodeProjectId: string) => {
    const { projects } = await projectApi.getProjectChildren(nodeProjectId);
    return projects.map(buildNode);
  }, []);

  const toggleExpand = useCallback(
    async (path: number[]) => {
      if (!rootNode) return;

      const updateTree = async (
        node: SubprojectNode,
        remaining: number[]
      ): Promise<SubprojectNode> => {
        if (remaining.length === 0) {
          if (!node.fetched) {
            const children = await fetchChildren(node.project.id);
            // Pre-select new children if their parent is selected
            setSelected((prev) => {
              const next = new Set(prev);
              children.forEach((c) => {
                if (prev.has(node.project.id) || scope === "all") {
                  next.add(c.project.id);
                }
              });
              return next;
            });
            return { ...node, children, expanded: true, fetched: true, loading: false };
          }
          return { ...node, expanded: !node.expanded };
        }
        const idx = remaining[0];
        const newChildren = [...node.children];
        newChildren[idx] = await updateTree(newChildren[idx], remaining.slice(1));
        return { ...node, children: newChildren };
      };

      setRootNode((prev) => {
        if (!prev) return prev;
        // Mark loading
        return { ...prev };
      });
      const updated = await updateTree(rootNode, path);
      setRootNode(updated);
    },
    [rootNode, fetchChildren, scope]
  );

  const toggleSelect = useCallback((id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const selectAll = useCallback(() => {
    if (!rootNode) return;
    const collectAll = (node: SubprojectNode): string[] => [
      node.project.id,
      ...node.children.flatMap(collectAll),
    ];
    const allIds = rootNode.children.flatMap(collectAll);
    setSelected(new Set(allIds));
  }, [rootNode]);

  const deselectAll = useCallback(() => setSelected(new Set()), []);

  const handleExport = useCallback(() => {
    const includeSubprojectIds =
      scope === "selected" ? Array.from(selected) : undefined;
    dispatch(
      exportProjectZip({
        projectId,
        filename: filename.trim() || undefined,
        includeSubprojectIds,
        onProgress: setProgress,
      })
    ).then((action) => {
      if (exportProjectZip.fulfilled.match(action)) {
        onClose();
      }
    });
  }, [dispatch, projectId, filename, scope, selected, onClose]);

  const isExporting = exporting;

  function renderTree(nodes: SubprojectNode[], path: number[], depth: number) {
    return nodes.map((node, idx) => {
      const id = node.project.id;
      const isSelected = selected.has(id);
      const hasChildren = node.project.children_count > 0 || node.children.length > 0;

      return (
        <Box key={id} sx={{ ml: depth * 2.5 }}>
          <Box sx={{ display: "flex", alignItems: "center", gap: 0.5 }}>
            {hasChildren ? (
              <Button
                size="small"
                sx={{ minWidth: 28, p: 0, fontSize: 12 }}
                onClick={() => toggleExpand([...path, idx])}
              >
                {node.expanded ? "▾" : "▸"}
              </Button>
            ) : (
              <Box sx={{ width: 28 }} />
            )}
            <FormControlLabel
              control={
                <Checkbox
                  size="small"
                  checked={isSelected}
                  onChange={() => toggleSelect(id)}
                />
              }
              label={
                <Typography variant="body2" noWrap sx={{ maxWidth: 260 }}>
                  {node.project.name}
                </Typography>
              }
              sx={{ m: 0 }}
            />
          </Box>
          {node.expanded && node.children.length > 0 && (
            renderTree(node.children, [...path, idx], depth + 1)
          )}
        </Box>
      );
    });
  }

  return (
    <Dialog open={open} onClose={isExporting ? undefined : onClose} maxWidth="sm" fullWidth>
      <DialogTitle>Export Project</DialogTitle>

      <DialogContent dividers sx={{ display: "flex", flexDirection: "column", gap: 2.5 }}>
        {/* Filename */}
        <TextField
          label="File name"
          value={filename}
          onChange={(e) => setFilename(e.target.value)}
          fullWidth
          size="small"
          helperText="The .zip extension will be added automatically"
          disabled={isExporting}
        />

        {/* Scope selection */}
        <FormControl disabled={isExporting}>
          <Typography variant="subtitle2" gutterBottom>
            Export scope
          </Typography>
          <RadioGroup
            value={scope}
            onChange={(e) => setScope(e.target.value as "all" | "selected")}
          >
            <FormControlLabel
              value="all"
              control={<Radio size="small" />}
              label="Export entire project (all subprojects)"
            />
            <FormControlLabel
              value="selected"
              control={<Radio size="small" />}
              label="Export selected subprojects only"
            />
          </RadioGroup>
        </FormControl>

        {/* Subproject tree */}
        {scope === "selected" && (
          <Box>
            <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", mb: 1 }}>
              <Typography variant="subtitle2">Subprojects</Typography>
              <Box sx={{ display: "flex", gap: 1 }}>
                <Tooltip title="Select all">
                  <Button size="small" onClick={selectAll} disabled={isExporting}>
                    All
                  </Button>
                </Tooltip>
                <Tooltip title="Deselect all">
                  <Button size="small" onClick={deselectAll} disabled={isExporting}>
                    None
                  </Button>
                </Tooltip>
              </Box>
            </Box>

            {loadingRoot ? (
              <Box sx={{ display: "flex", justifyContent: "center", py: 2 }}>
                <CircularProgress size={24} />
              </Box>
            ) : rootNode && rootNode.children.length === 0 ? (
              <Typography variant="body2" color="text.secondary">
                This project has no subprojects.
              </Typography>
            ) : rootNode ? (
              <Box
                sx={{
                  maxHeight: 260,
                  overflowY: "auto",
                  border: "1px solid",
                  borderColor: "divider",
                  borderRadius: 1,
                  p: 1,
                }}
              >
                {renderTree(rootNode.children, [], 0)}
              </Box>
            ) : null}

            {selected.size > 0 && (
              <Typography variant="caption" color="text.secondary" sx={{ mt: 0.5, display: "block" }}>
                {selected.size} subproject{selected.size !== 1 ? "s" : ""} selected
              </Typography>
            )}
          </Box>
        )}

        {/* Progress */}
        {isExporting && (
          <Box>
            <Typography variant="caption" color="text.secondary">
              {progress < 50 ? "Fetching data…" : `Packaging… ${progress}%`}
            </Typography>
            <LinearProgress
              variant={progress > 0 ? "determinate" : "indeterminate"}
              value={progress}
              sx={{ mt: 0.5 }}
            />
          </Box>
        )}

        {exportError && (
          <Typography variant="body2" color="error">
            Export failed: {exportError}
          </Typography>
        )}
      </DialogContent>

      <DialogActions>
        <Button onClick={onClose} disabled={isExporting}>
          Cancel
        </Button>
        <Button
          variant="contained"
          onClick={handleExport}
          disabled={
            isExporting ||
            (scope === "selected" && selected.size === 0)
          }
        >
          {isExporting ? "Exporting…" : "Export"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
