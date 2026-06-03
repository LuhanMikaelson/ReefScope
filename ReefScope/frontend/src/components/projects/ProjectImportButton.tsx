import { useCallback, useRef, useState } from "react";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import CircularProgress from "@mui/material/CircularProgress";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogContentText from "@mui/material/DialogContentText";
import DialogTitle from "@mui/material/DialogTitle";
import Typography from "@mui/material/Typography";
import UploadFileIcon from "@mui/icons-material/UploadFile";
import { useDispatch, useSelector } from "react-redux";
import type { AppDispatch, RootState } from "../../store";
import { importProjectZip } from "../../store/slices/projectSlice";
import { showSnackbar } from "../../store/slices/uiSlice";
import type { ImportValidationResult } from "../../types/project";

export default function ProjectImportButton() {
  const dispatch = useDispatch<AppDispatch>();
  const { importing } = useSelector((state: RootState) => state.projects);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [validation, setValidation] = useState<ImportValidationResult | null>(
    null
  );
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [phase, setPhase] = useState("idle");

  const handleFileSelect = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;

      // Reset input so same file can be selected again
      e.target.value = "";

      try {
        const { validateZip } = await import("../../utils/importProject");
        const result = await validateZip(file);
        if (!result.valid) {
          dispatch(
            showSnackbar({
              message: result.error || "Invalid ZIP file",
              severity: "error",
            })
          );
          return;
        }
        setValidation(result);
        setSelectedFile(file);
      } catch {
        dispatch(
          showSnackbar({
            message: "Failed to read ZIP file",
            severity: "error",
          })
        );
      }
    },
    [dispatch]
  );

  const handleConfirmImport = useCallback(async () => {
    if (!selectedFile) return;
    setValidation(null);

    try {
      const result = await dispatch(
        importProjectZip({
          file: selectedFile,
          onProgress: (p) => setPhase(p),
        })
      ).unwrap();

      dispatch(
        showSnackbar({
          message: `Imported ${result.counts.projects} project(s) with ${result.counts.images} image(s)`,
          severity: "success",
        })
      );
    } catch {
      dispatch(
        showSnackbar({ message: "Import failed", severity: "error" })
      );
    } finally {
      setPhase("idle");
      setSelectedFile(null);
    }
  }, [dispatch, selectedFile]);

  const handleCancel = useCallback(() => {
    setValidation(null);
    setSelectedFile(null);
  }, []);

  return (
    <>
      <input
        ref={fileInputRef}
        type="file"
        accept=".zip"
        hidden
        onChange={handleFileSelect}
      />

      {importing ? (
        <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
          <CircularProgress size={20} />
          <Typography variant="body2" color="text.secondary">
            {phase === "parsing" ? "Parsing ZIP..." : "Importing..."}
          </Typography>
        </Box>
      ) : (
        <Button
          variant="outlined"
          startIcon={<UploadFileIcon />}
          onClick={() => fileInputRef.current?.click()}
        >
          Import Project
        </Button>
      )}

      <Dialog open={!!validation} onClose={handleCancel}>
        <DialogTitle>Import Project</DialogTitle>
        <DialogContent>
          <DialogContentText>
            Import &ldquo;{validation?.manifest?.root_project}&rdquo;
            {validation?.manifest?.exported_at && (
              <>
                {" "}
                (exported{" "}
                {new Date(
                  validation.manifest.exported_at
                ).toLocaleDateString()}
                )
              </>
            )}
            ?
          </DialogContentText>
          {validation?.manifest?.totals && (
            <Box sx={{ mt: 2 }}>
              <Typography variant="body2" color="text.secondary">
                {validation.manifest.totals.projects} project(s),{" "}
                {validation.manifest.totals.images} image(s),{" "}
                {validation.manifest.totals.segmentations} segmentation(s),{" "}
                {validation.manifest.totals.reports} report(s)
              </Typography>
            </Box>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={handleCancel}>Cancel</Button>
          <Button onClick={handleConfirmImport} variant="contained">
            Import
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}
