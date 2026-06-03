import { useState, useMemo } from "react";
import { Doughnut } from "react-chartjs-2";
import { Chart as ChartJS, ArcElement, Tooltip, Legend } from "chart.js";
ChartJS.register(ArcElement, Tooltip, Legend);
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import Divider from "@mui/material/Divider";
import IconButton from "@mui/material/IconButton";
import LinearProgress from "@mui/material/LinearProgress";
import List from "@mui/material/List";
import ListItem from "@mui/material/ListItem";
import ListItemButton from "@mui/material/ListItemButton";
import ListItemText from "@mui/material/ListItemText";
import Paper from "@mui/material/Paper";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Typography from "@mui/material/Typography";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import DeleteIcon from "@mui/icons-material/Delete";
import ImageIcon from "@mui/icons-material/Image";
import VideocamIcon from "@mui/icons-material/Videocam";
import AccountTreeIcon from "@mui/icons-material/AccountTree";
import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";
import ScienceIcon from "@mui/icons-material/Science";
import ThermostatIcon from "@mui/icons-material/Thermostat";
import PlaceIcon from "@mui/icons-material/Place";
import WarningAmberIcon from "@mui/icons-material/WarningAmber";
import { useDispatch, useSelector } from "react-redux";
import type { AppDispatch, RootState } from "../../store";
import { fetchReport, removeReport, fetchReports, clearCurrentReport } from "../../store/slices/reportSlice";
import { fetchImageDetail } from "../../store/slices/projectSlice";
import type { ReportContentSection, ReportListItem } from "../../types/report";
import HealthScoreBadge from "../analysis/HealthScoreBadge";
import CoverageChart from "../analysis/CoverageChart";
import { classById, rgbToHex } from "../../utils/colorMap";
import ReportExportMenu from "./ReportExportMenu";
import { figmaColors } from "../../theme";

interface ReportViewerProps {
  projectId: string;
}

const GRADE_COLORS: Record<string, string> = {
  good: "#4caf50",
  moderate: "#ff9800",
  poor: "#f44336",
};

export default function ReportViewer({ projectId }: ReportViewerProps) {
  const dispatch = useDispatch<AppDispatch>();
  const { currentReport, reportLoading, reports } = useSelector(
    (state: RootState) => state.reports
  );
  const { currentProject } = useSelector(
    (state: RootState) => state.projects
  );
  const [deleteReportId, setDeleteReportId] = useState<string | null>(null);
  const [activeTagFilter, setActiveTagFilter] = useState<string | null>(null);

  const uniqueTags = useMemo(() => {
    const tags = reports.map((r) => r.tag).filter((t): t is string => !!t);
    return Array.from(new Set(tags));
  }, [reports]);

  const filteredReports = useMemo(() => {
    if (!activeTagFilter) return reports;
    return reports.filter((r) => r.tag === activeTagFilter);
  }, [reports, activeTagFilter]);

  const deleteConfirmDialog = (
    <Dialog
      open={!!deleteReportId}
      onClose={() => setDeleteReportId(null)}
      maxWidth="xs"
      fullWidth
    >
      <DialogTitle>Delete Report</DialogTitle>
      <DialogContent>
        <Typography variant="body2">
          Are you sure you want to delete this report? This action cannot be undone.
        </Typography>
      </DialogContent>
      <DialogActions>
        <Button onClick={() => setDeleteReportId(null)}>Cancel</Button>
        <Button
          variant="contained"
          color="error"
          onClick={async () => {
            if (deleteReportId) {
              await dispatch(removeReport({ reportId: deleteReportId, projectId }));
              dispatch(fetchReports(projectId));
              setDeleteReportId(null);
            }
          }}
        >
          Delete
        </Button>
      </DialogActions>
    </Dialog>
  );

  if (reportLoading) {
    return (
      <>
        <LinearProgress />
        {deleteConfirmDialog}
      </>
    );
  }

  if (!currentReport) {
    return (
      <Box>
        {uniqueTags.length > 0 && (
          <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap", mb: 2 }}>
            <Chip
              label="All"
              size="small"
              variant={activeTagFilter === null ? "filled" : "outlined"}
              onClick={() => setActiveTagFilter(null)}
              color={activeTagFilter === null ? "primary" : "default"}
            />
            {uniqueTags.map((tag) => (
              <Chip
                key={tag}
                label={tag}
                size="small"
                variant={activeTagFilter === tag ? "filled" : "outlined"}
                onClick={() => setActiveTagFilter(tag === activeTagFilter ? null : tag)}
                color={activeTagFilter === tag ? "primary" : "default"}
              />
            ))}
          </Box>
        )}
        {filteredReports.length > 0 ? (
          <ReportList reports={filteredReports} projectId={projectId} onDelete={setDeleteReportId} />
        ) : (
          <Typography variant="body2" color="text.secondary" align="center">
            {reports.length === 0
              ? 'No reports generated yet. Click "Generate Report" to create one.'
              : "No reports match the selected filter."}
          </Typography>
        )}
        {deleteConfirmDialog}
      </Box>
    );
  }

  const { content } = currentReport;
  const currentReportTag = reports.find((r) => r.id === currentReport.id)?.tag;

  // Extract summary data for sidebar
  const summary = content.summary as Record<string, unknown> | undefined;
  const metadataSection = content.sections.find(
    (s) => s.section_type === "metadata"
  );
  const metadata = metadataSection?.data as Record<string, unknown> | undefined;

  return (
    <Paper sx={{ borderRadius: 3, overflow: "hidden" }}>
      <Box sx={{ px: 2, pt: 1.5, pb: 0 }}>
        <Button
          size="small"
          startIcon={<ArrowBackIcon fontSize="small" />}
          onClick={() => dispatch(clearCurrentReport())}
          sx={{ textTransform: "none", color: "text.secondary" }}
        >
          Back to Reports
        </Button>
      </Box>
      <Box sx={{ display: "flex", minHeight: 400 }}>
        {/* Left Sidebar */}
        <Box
          sx={{
            width: 260,
            minWidth: 260,
            bgcolor: "#f8fffe",
            borderRight: "1px solid",
            borderColor: "divider",
            p: 2,
          }}
        >
          <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap", mb: 2 }}>
            <Typography
              variant="subtitle1"
              sx={{ fontWeight: 700, color: figmaColors.navyText }}
            >
              Report
            </Typography>
            {currentReportTag && (
              <Chip
                label={currentReportTag}
                size="small"
                color={
                  currentReportTag === "All Images" ? "success"
                  : currentReportTag === "Single Image" ? "default"
                  : currentReportTag.startsWith("Subproject:") ? "secondary"
                  : "primary"
                }
                sx={{ fontSize: "0.7rem", height: 20 }}
              />
            )}
          </Box>

          <Typography
            variant="body2"
            sx={{ fontWeight: 600, color: figmaColors.navyText, mb: 1.5 }}
          >
            {content.project_name || currentProject?.name || "Project"}
          </Typography>

          <SidebarItem
            icon={<ImageIcon fontSize="small" />}
            label="Data Samples"
            value={String(
              (summary?.total_images as number) ??
                (metadata?.total_images as number) ??
                currentProject?.image_count ??
                0
            )}
          />
          <SidebarItem
            icon={<AccountTreeIcon fontSize="small" />}
            label="Subprojects"
            value={String(
              (summary?.subproject_count as number) ??
                currentProject?.children_count ??
                0
            )}
          />
          <SidebarItem
            icon={<ScienceIcon fontSize="small" />}
            label="Average PH"
            value={
              (metadata?.average_ph as number)?.toFixed(1) ??
              currentProject?.ph?.toFixed(1) ??
              "N/A"
            }
          />
          <SidebarItem
            icon={<ThermostatIcon fontSize="small" />}
            label="Average Temperature"
            value={
              (metadata?.average_temperature as number) != null
                ? `${(metadata?.average_temperature as number).toFixed(1)}\u00B0`
                : currentProject?.temperature != null
                  ? `${currentProject.temperature}\u00B0`
                  : "N/A"
            }
          />

          {/* Alerts distribution */}
          {(() => {
            const alertsSection = content.sections.find(
              (s) => s.section_type === "alerts"
            );
            const alerts = (alertsSection?.data as Record<string, unknown>)
              ?.alerts as { level: string }[] | undefined;
            if (alerts && alerts.length > 0) {
              const critical = alerts.filter(
                (a) => a.level === "critical"
              ).length;
              const warning = alerts.filter(
                (a) => a.level === "warning"
              ).length;
              const info = alerts.filter((a) => a.level === "info").length;
              return (
                <Box sx={{ mt: 1.5 }}>
                  <Typography
                    variant="caption"
                    sx={{ fontWeight: 600, color: figmaColors.navyText }}
                  >
                    Alerts distribution:
                  </Typography>
                  <Box sx={{ display: "flex", gap: 0.5, mt: 0.5, flexWrap: "wrap" }}>
                    {critical > 0 && (
                      <Chip
                        size="small"
                        label={`Red Alerts: ${critical}`}
                        sx={{
                          bgcolor: "#f4433622",
                          color: "#f44336",
                          fontSize: "0.7rem",
                        }}
                      />
                    )}
                    {warning > 0 && (
                      <Chip
                        size="small"
                        label={`Yellow Alerts: ${warning}`}
                        sx={{
                          bgcolor: "#ff980022",
                          color: "#ff9800",
                          fontSize: "0.7rem",
                        }}
                      />
                    )}
                    {info > 0 && (
                      <Chip
                        size="small"
                        label={`Green Alerts: ${info}`}
                        sx={{
                          bgcolor: "#4caf5022",
                          color: "#4caf50",
                          fontSize: "0.7rem",
                        }}
                      />
                    )}
                  </Box>
                </Box>
              );
            }
            return null;
          })()}

          <SidebarItem
            icon={<PlaceIcon fontSize="small" />}
            label="Location"
            value={(() => {
              const loc = metadata?.location;
              if (!loc) {
                const pl = currentProject?.location;
                if (!pl) return "N/A";
                return pl.name ?? `${pl.coordinates[1].toFixed(2)}, ${pl.coordinates[0].toFixed(2)}`;
              }
              if (typeof loc === "string") return loc;
              const geoLoc = loc as { coordinates?: number[]; name?: string };
              if (geoLoc.name) return geoLoc.name;
              const coords = geoLoc.coordinates;
              return coords
                ? `${coords[1].toFixed(2)}, ${coords[0].toFixed(2)}`
                : "N/A";
            })()}
          />

          {/* Report actions */}
          <Divider sx={{ my: 2 }} />
          <Box sx={{ display: "flex", gap: 1 }}>
            <ReportExportMenu
              reportId={currentReport.id}
              reportType={currentReport.report_type}
              projectName={currentReport.content.project_name}
              locationName={(() => {
                const loc = metadata?.location;
                if (loc) {
                  if (typeof loc === "string") return loc;
                  const g = loc as { coordinates?: number[]; name?: string };
                  if (g.name) return g.name;
                  const c = g.coordinates;
                  return c ? `${c[1].toFixed(2)}_${c[0].toFixed(2)}` : undefined;
                }
                const pl = currentProject?.location;
                if (!pl) return undefined;
                return pl.name ?? `${pl.coordinates[1].toFixed(2)}_${pl.coordinates[0].toFixed(2)}`;
              })()}
              generatedAt={currentReport.generated_at}
            />
            <IconButton
              color="error"
              size="small"
              onClick={() => setDeleteReportId(currentReport.id)}
              title="Delete report"
            >
              <DeleteIcon />
            </IconButton>
          </Box>
        </Box>

        {/* Main Content */}
        <Box sx={{ flex: 1, p: 3, overflow: "auto" }}>
          <ReportTopPanels
            sections={content.sections}
            healthScoringEnabled={currentProject?.health_scoring_enabled ?? false}
          />
          {content.sections
            .filter((s) => !["metadata", "executive_summary", "health", "alerts", "coverage"].includes(s.section_type))
            .map((section, idx) => (
              <Box key={idx} sx={{ mb: 3 }}>
                <Typography
                  variant="h6"
                  sx={{
                    fontWeight: 700,
                    color: figmaColors.navyText,
                    mb: 1.5,
                    display: "flex",
                    alignItems: "center",
                    gap: 1,
                  }}
                >
                  {getSectionIcon(section.section_type)}
                  {section.title}
                </Typography>
                <SectionRenderer section={section} projectId={projectId} />
              </Box>
            ))}

        </Box>
      </Box>
      {deleteConfirmDialog}
    </Paper>
  );
}

function SidebarItem({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
}) {
  return (
    <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 1 }}>
      <Box sx={{ color: figmaColors.navyText, display: "flex" }}>{icon}</Box>
      <Typography variant="caption" color="text.secondary">
        {label}:{" "}
        <strong style={{ color: figmaColors.navyText }}>{value}</strong>
      </Typography>
    </Box>
  );
}

function getSectionIcon(sectionType: string): React.ReactNode {
  switch (sectionType) {
    case "alerts":
      return <WarningAmberIcon fontSize="small" />;
    case "coverage":
      return "🔬";
    case "images":
      return <ImageIcon fontSize="small" />;
    case "videos":
      return <VideocamIcon fontSize="small" />;
    case "subproject_summaries":
      return <AccountTreeIcon fontSize="small" />;
    default:
      return null;
  }
}

function ReportList({
  reports,
  projectId,
  onDelete,
}: {
  reports: ReportListItem[];
  projectId: string;
  onDelete?: (reportId: string) => void;
}) {
  const dispatch = useDispatch<AppDispatch>();

  return (
    <List dense>
      {reports.map((report) => (
        <ListItem
          key={report.id}
          disablePadding
          secondaryAction={
            onDelete && (
              <IconButton
                edge="end"
                size="small"
                onClick={() => onDelete(report.id)}
              >
                <DeleteIcon fontSize="small" />
              </IconButton>
            )
          }
        >
          <ListItemButton onClick={() => dispatch(fetchReport(report.id))}>
            <ListItemText
              primary={
                <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap" }}>
                  <span>{`${report.report_type.charAt(0).toUpperCase() + report.report_type.slice(1)} Report`}</span>
                  {report.tag && (
                    <Chip
                      label={report.tag}
                      size="small"
                      color={
                        report.tag === "All Images" ? "success"
                        : report.tag === "Single Image" ? "default"
                        : report.tag.startsWith("Subproject:") ? "secondary"
                        : "primary"
                      }
                      sx={{ fontSize: "0.7rem", height: 20 }}
                    />
                  )}
                </Box>
              }
              secondary={
                <>
                  {new Date(report.generated_at).toLocaleString()}
                  {report.filters_summary && ` — ${report.filters_summary}`}
                </>
              }
            />
          </ListItemButton>
        </ListItem>
      ))}
    </List>
  );
}

function ReportTopPanels({
  sections,
  healthScoringEnabled,
}: {
  sections: ReportContentSection[];
  healthScoringEnabled: boolean;
}) {
  const coverageSection = sections.find((s) => s.section_type === "coverage");
  const healthSection   = sections.find((s) => s.section_type === "health");
  const alertsSection   = sections.find((s) => s.section_type === "alerts");

  // Gate health on both section presence AND project setting
  const hasHealth = !!healthSection && healthScoringEnabled;
  // Alerts are independent of health scoring
  const hasAlerts = !!alertsSection;

  const coverageData = coverageSection?.data as Record<string, unknown> | undefined;

  // All report types now send data.coverage (averaged raw class-ID percentages).
  const rawCoverage = (coverageData?.coverage ?? {}) as Record<string, number>;

  const coverageEntries = Object.entries(rawCoverage)
    .filter(([, v]) => typeof v === "number" && v >= 0.5)
    .sort(([, a], [, b]) => b - a);

  const healthData  = healthSection?.data as Record<string, unknown> | undefined;
  const healthScore = (healthData?.score ?? healthData?.mean_score) as number | undefined;
  const healthGrade = (healthData?.grade ?? "moderate") as string;
  const scoreDist   = healthData?.score_distribution as Record<string, number> | undefined;

  const alerts = (alertsSection?.data as Record<string, unknown>)?.alerts as
    | { level: string; message: string }[]
    | undefined;

  const panelCount = 1 + (hasHealth ? 1 : 0) + (hasAlerts ? 1 : 0);
  const gridCols =
    panelCount === 3 ? "1fr 1fr 1fr" :
    panelCount === 2 ? "1fr 1fr" :
    "1fr";

  const coveragePanelSx = {
    border: "1px solid",
    borderColor: "divider",
    borderRadius: 2,
    p: 2,
    bgcolor: "#fff",
    display: "flex",
    flexDirection: "column" as const,
  };

  return (
    <Box sx={{ display: "grid", gridTemplateColumns: gridCols, gap: 2, mb: 3 }}>
      {/* Coverage panel — always rendered */}
      <Box sx={coveragePanelSx}>
        <Typography sx={{ fontWeight: 700, color: figmaColors.navyText, mb: 1.5, fontSize: "0.9rem" }}>
          🔬 Coverage Analysis
        </Typography>

        {coverageEntries.length > 0 ? (
          <>
            <CoverageChart coverage={rawCoverage} height={200} />
            <Box sx={{ mt: 1.5 }}>
              {coverageEntries.map(([k, v]) => {
                const cls   = classById[parseInt(k, 10)];
                const color = cls ? rgbToHex(cls.color) : "#999";
                const label = cls?.name ?? `Class ${k}`;
                return (
                  <Box key={k} sx={{ display: "flex", alignItems: "center", gap: 1, mb: 0.5 }}>
                    <Box sx={{ width: 8, height: 8, borderRadius: "50%", bgcolor: color, flexShrink: 0 }} />
                    <Typography variant="caption" sx={{ flex: 1, textTransform: "capitalize" }}>{label}</Typography>
                    <Typography variant="caption" fontWeight="bold">{(v as number).toFixed(1)}%</Typography>
                  </Box>
                );
              })}
            </Box>
          </>
        ) : (
          <Typography variant="body2" color="text.secondary">
            No coverage data available for this report.
          </Typography>
        )}
      </Box>

      {/* Health score panel — only when enabled in project settings */}
      {hasHealth && (
        <HealthScorePanel
          healthScore={healthScore}
          healthGrade={healthGrade}
          scoreDist={scoreDist}
          healthFactors={healthData?.factors as Record<string, number> | undefined}
        />
      )}

      {/* Alerts panel — independent of health scoring */}
      {hasAlerts && (
        <AlertsPanel alerts={alerts} />
      )}
    </Box>
  );
}

const FACTOR_COLORS: Record<string, string> = {
  live_coral: "#4caf50",
  bleached_coral: "#ff9800",
  dead_coral: "#f44336",
  algae: "#66bb6a",
  cot: "#e91e63",
  other_organisms: "#2196f3",
};

const FACTOR_LABELS: Record<string, string> = {
  live_coral: "Live Coral",
  bleached_coral: "Bleached Coral",
  dead_coral: "Dead Coral",
  algae: "Algae",
  cot: "Crown of Thorns",
  other_organisms: "Other Organisms",
};

const ALERT_COLORS: Record<string, string> = {
  critical: "#f44336",
  warning: "#ff9800",
  info: "#2196f3",
};

function HealthScorePanel({
  healthScore,
  healthGrade,
  scoreDist,
  healthFactors,
}: {
  healthScore: number | undefined;
  healthGrade: string;
  scoreDist: Record<string, number> | undefined;
  healthFactors: Record<string, number> | undefined;
}) {
  const [infoOpen, setInfoOpen] = useState(false);

  const panelSx = {
    border: "1px solid",
    borderColor: "divider",
    borderRadius: 2,
    p: 2,
    bgcolor: "#fff",
    display: "flex",
    flexDirection: "column" as const,
  };

  return (
    <Box sx={panelSx}>
      <Box sx={{ display: "flex", alignItems: "center", mb: 1.5 }}>
        <Typography sx={{ fontWeight: 700, color: figmaColors.navyText, fontSize: "0.9rem", flex: 1 }}>
          Health Score
        </Typography>
        <IconButton size="small" onClick={() => setInfoOpen(true)} aria-label="Health score information">
          <InfoOutlinedIcon fontSize="small" />
        </IconButton>
      </Box>

      <Dialog open={infoOpen} onClose={() => setInfoOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>How Health Score is Calculated</DialogTitle>
        <DialogContent>
          <Typography variant="body2" paragraph>
            The health score is derived from six ecological factors identified in marine biology literature:
            <strong> Live Coral, Bleached Coral, Dead Coral, Algae, Crown of Thorns,</strong> and <strong>Other Organisms</strong>.
          </Typography>
          <Typography variant="body2" paragraph>
            Each factor is assigned a configurable coefficient (weight). The weighted sum of pixel-coverage proportions produces the final score on a 0–100 scale.
          </Typography>
          <Alert severity="warning" sx={{ mt: 1 }}>
            <Typography variant="body2">
              <strong>Important:</strong> The AI engine is trained on images that do <strong>not</strong> use quadrats for data collection. Compositions are therefore calculated based on <strong>pixel proportions</strong>, not spatial area. Results should be interpreted accordingly and must not be treated as spatially representative measurements.
            </Typography>
          </Alert>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setInfoOpen(false)}>Close</Button>
        </DialogActions>
      </Dialog>

      {healthScore != null ? (
        <Box sx={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 1.5 }}>
          <HealthScoreBadge
            score={healthScore}
            grade={healthGrade as "good" | "moderate" | "poor"}
            size="large"
          />
          {scoreDist && (
            <Box sx={{ display: "flex", gap: 0.5, flexWrap: "wrap", justifyContent: "center" }}>
              {Object.entries(scoreDist).map(([g, count]) => (
                <Chip
                  key={g}
                  label={`${g}: ${count}`}
                  size="small"
                  sx={{ bgcolor: GRADE_COLORS[g] + "22", color: GRADE_COLORS[g], fontWeight: "bold", fontSize: "0.7rem" }}
                />
              ))}
            </Box>
          )}
          {healthFactors && (
            <Box sx={{ width: "100%", mt: 0.5 }}>
              {Object.entries(healthFactors)
                .filter(([, v]) => typeof v === "number")
                .map(([k, v]) => (
                  <Box key={k} sx={{ mb: 0.75 }}>
                    <Box sx={{ display: "flex", justifyContent: "space-between", mb: 0.25 }}>
                      <Typography variant="caption" sx={{ textTransform: "capitalize" }}>
                        {FACTOR_LABELS[k] ?? k.replace(/_/g, " ")}
                      </Typography>
                      <Typography variant="caption" fontWeight="bold">
                        {(v as number).toFixed(1)}%
                      </Typography>
                    </Box>
                    <LinearProgress
                      variant="determinate"
                      value={Math.min(v as number, 100)}
                      sx={{
                        height: 6,
                        borderRadius: 3,
                        bgcolor: "#e0e0e0",
                        "& .MuiLinearProgress-bar": { bgcolor: FACTOR_COLORS[k] ?? "#999" },
                      }}
                    />
                  </Box>
                ))}
            </Box>
          )}
        </Box>
      ) : (
        <Typography variant="body2" color="text.secondary">No score available.</Typography>
      )}
    </Box>
  );
}

function AlertsPanel({ alerts }: { alerts: { level: string; message: string }[] | undefined }) {
  const panelSx = {
    border: "1px solid",
    borderColor: "divider",
    borderRadius: 2,
    p: 2,
    bgcolor: "#fff",
    display: "flex",
    flexDirection: "column" as const,
  };

  return (
    <Box sx={panelSx}>
      <Typography sx={{ fontWeight: 700, color: figmaColors.navyText, fontSize: "0.9rem", mb: 1.5 }}>
        ⚠️ Alerts
      </Typography>
      {!alerts || alerts.length === 0 ? (
        <Typography variant="body2" color="text.secondary">No alerts detected.</Typography>
      ) : (
        <Box sx={{ display: "flex", flexDirection: "column", gap: 1, overflow: "auto", maxHeight: 300 }}>
          {alerts.map((a, i) => {
            const color = ALERT_COLORS[a.level] ?? ALERT_COLORS.info;
            return (
              <Box
                key={i}
                sx={{
                  p: 1.25,
                  borderRadius: 2,
                  bgcolor: color + "18",
                  border: "1px solid",
                  borderColor: color + "55",
                }}
              >
                <Typography variant="caption" sx={{ lineHeight: 1.5, display: "block" }}>
                  {a.message}
                </Typography>
              </Box>
            );
          })}
        </Box>
      )}
    </Box>
  );
}

function SectionRenderer({ section, projectId }: { section: ReportContentSection; projectId: string }) {
  const data = section.data as Record<string, unknown>;

  switch (section.section_type) {
    case "executive_summary":
      return <ExecutiveSummary data={data} />;
    case "methodology":
      return <MethodologySection data={data} />;
    case "coverage":
      return <CoverageSection data={data} />;
    case "health":
      return <HealthSection data={data} />;
    case "alerts":
      return <AlertsSection data={data} />;
    case "images":
      return <ImagesSection data={data} projectId={projectId} />;
    case "subproject_summaries":
      return <SubprojectSummariesSection data={data} />;
    case "videos":
      return <VideosSection data={section.data as unknown[]} />;
    default:
      return (
        <Typography variant="body2" color="text.secondary">
          {typeof section.data === "string"
            ? section.data
            : JSON.stringify(section.data, null, 2)}
        </Typography>
      );
  }
}

function ExecutiveSummary({ data }: { data: Record<string, unknown> }) {
  const score = (data.score ?? data.mean_score) as number;
  const grade = data.grade as "good" | "moderate" | "poor";
  const scoreDist = data.score_distribution as
    | Record<string, number>
    | undefined;

  return (
    <Box sx={{ display: "flex", alignItems: "center", gap: 3 }}>
      <HealthScoreBadge score={score} grade={grade} />
      <Box>
        <Typography variant="body1">{data.description as string}</Typography>
        {scoreDist && (
          <Box sx={{ display: "flex", gap: 1, mt: 1 }}>
            {Object.entries(scoreDist).map(([g, count]) => (
              <Chip
                key={g}
                label={`${g}: ${count}`}
                size="small"
                sx={{
                  bgcolor: GRADE_COLORS[g] + "22",
                  color: GRADE_COLORS[g],
                  fontWeight: "bold",
                }}
              />
            ))}
          </Box>
        )}
      </Box>
    </Box>
  );
}

function MethodologySection({ data }: { data: Record<string, unknown> }) {
  const sampling = data.sampling as Record<string, unknown> | undefined;
  return (
    <Box>
      <Typography variant="body2">{data.description as string}</Typography>
      {sampling && (
        <Box sx={{ mt: 1 }}>
          <Typography variant="body2" color="text.secondary">
            Total images: {sampling.total_images as number} | Sampled:{" "}
            {sampling.sampled_images as number} |{" "}
            {sampling.was_sampled ? "Random sampling applied" : "All included"}
          </Typography>
        </Box>
      )}
    </Box>
  );
}

function CoverageSection({ data }: { data: Record<string, unknown> }) {
  const rawCoverage = (data.coverage ?? {}) as Record<string, number>;
  const entries = Object.entries(rawCoverage)
    .filter(([, v]) => typeof v === "number" && v >= 0.5)
    .sort(([, a], [, b]) => b - a);

  if (entries.length === 0) {
    return <Typography variant="body2">No coverage data available.</Typography>;
  }

  return (
    <Box>
      <TableContainer>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>Class</TableCell>
              <TableCell align="right">Coverage (%)</TableCell>
              <TableCell>Bar</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {entries.map(([k, pct]) => {
              const cls = classById[parseInt(k, 10)];
              const color = cls ? rgbToHex(cls.color) : "#999";
              const label = cls?.name ?? `Class ${k}`;
              return (
                <TableRow key={k}>
                  <TableCell sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                    <Box sx={{ width: 10, height: 10, borderRadius: "50%", bgcolor: color, flexShrink: 0 }} />
                    <span style={{ textTransform: "capitalize" }}>{label}</span>
                  </TableCell>
                  <TableCell align="right">{pct.toFixed(1)}</TableCell>
                  <TableCell sx={{ width: "40%" }}>
                    <LinearProgress
                      variant="determinate"
                      value={Math.min(pct, 100)}
                      sx={{
                        height: 8,
                        borderRadius: 4,
                        bgcolor: "#e0e0e0",
                        "& .MuiLinearProgress-bar": { bgcolor: color },
                      }}
                    />
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </TableContainer>
    </Box>
  );
}

function HealthSection({ data }: { data: Record<string, unknown> }) {
  const [infoOpen, setInfoOpen] = useState(false);
  const dist = data.score_distribution as Record<string, number> | undefined;
  const perImage = data.per_image_scores as
    | { image_id: string; score: number; grade: string }[]
    | undefined;

  return (
    <Box>
      <Box sx={{ display: "flex", alignItems: "center", mb: 1 }}>
        <Typography variant="subtitle2" sx={{ flex: 1 }}>
          Health Score Summary
        </Typography>
        <IconButton size="small" onClick={() => setInfoOpen(true)} aria-label="Health score information">
          <InfoOutlinedIcon fontSize="small" />
        </IconButton>
      </Box>

      <Dialog open={infoOpen} onClose={() => setInfoOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>How Health Score is Calculated</DialogTitle>
        <DialogContent>
          <Typography variant="body2" paragraph>
            The health score is derived from six ecological factors identified in marine biology literature:
            <strong> Live Coral, Bleached Coral, Dead Coral, Algae, Crown of Thorns,</strong> and <strong>Other Organisms</strong>.
          </Typography>
          <Typography variant="body2" paragraph>
            Each factor is assigned a configurable coefficient (weight). The weighted sum of pixel-coverage proportions produces the final score on a 0–100 scale.
          </Typography>
          <Alert severity="warning" sx={{ mt: 1 }}>
            <Typography variant="body2">
              <strong>Important:</strong> The AI engine is trained on images that do <strong>not</strong> use quadrats for data collection. Compositions are therefore calculated based on <strong>pixel proportions</strong>, not spatial area. Results should be interpreted accordingly and must not be treated as spatially representative measurements.
            </Typography>
          </Alert>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setInfoOpen(false)}>Close</Button>
        </DialogActions>
      </Dialog>

      {dist && (
        <Box sx={{ display: "flex", gap: 1, mb: 2 }}>
          {Object.entries(dist).map(([g, count]) => (
            <Chip
              key={g}
              label={`${g}: ${count}`}
              size="small"
              sx={{
                bgcolor: GRADE_COLORS[g] + "22",
                color: GRADE_COLORS[g],
                fontWeight: "bold",
              }}
            />
          ))}
        </Box>
      )}

      {perImage && perImage.length > 0 && (
        <TableContainer sx={{ maxHeight: 300 }}>
          <Table size="small" stickyHeader>
            <TableHead>
              <TableRow>
                <TableCell>Image ID</TableCell>
                <TableCell align="right">Score</TableCell>
                <TableCell>Grade</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {perImage.map((item) => (
                <TableRow key={item.image_id}>
                  <TableCell
                    sx={{ fontFamily: "monospace", fontSize: "0.8rem" }}
                  >
                    {item.image_id.slice(0, 12)}...
                  </TableCell>
                  <TableCell align="right">{item.score}</TableCell>
                  <TableCell>
                    <Chip
                      label={item.grade}
                      size="small"
                      sx={{
                        bgcolor: GRADE_COLORS[item.grade] + "22",
                        color: GRADE_COLORS[item.grade],
                      }}
                    />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      )}
    </Box>
  );
}

function AlertsSection({ data }: { data: Record<string, unknown> }) {
  const alerts = data.alerts as
    | { level: string; type: string; message: string; value: number }[]
    | undefined;

  if (!alerts || alerts.length === 0) {
    return (
      <Typography variant="body2" color="text.secondary">
        No alerts detected.
      </Typography>
    );
  }

  // Group by level
  const critical = alerts.filter((a) => a.level === "critical");
  const warning = alerts.filter((a) => a.level === "warning");
  const info = alerts.filter((a) => a.level !== "critical" && a.level !== "warning");

  return (
    <Box
      sx={{
        display: "grid",
        gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
        gap: 2,
      }}
    >
      {critical.length > 0 && (
        <AlertCard
          title={`Red Alerts: ${critical.length}`}
          alerts={critical}
          color="#f44336"
        />
      )}
      {warning.length > 0 && (
        <AlertCard
          title={`Yellow Alerts: ${warning.length}`}
          alerts={warning}
          color="#ff9800"
        />
      )}
      {info.length > 0 && (
        <AlertCard
          title={`Green Alerts: ${info.length}`}
          alerts={info}
          color="#4caf50"
        />
      )}
    </Box>
  );
}

function AlertCard({
  title,
  alerts,
  color,
}: {
  title: string;
  alerts: { message: string }[];
  color: string;
}) {
  return (
    <Paper
      variant="outlined"
      sx={{
        p: 2,
        borderColor: color + "44",
        borderRadius: 2,
      }}
    >
      <Typography
        variant="subtitle2"
        sx={{ color, fontWeight: 600, mb: 1 }}
      >
        {title}
      </Typography>
      {alerts.map((a, i) => (
        <Box key={i} sx={{ display: "flex", alignItems: "center", gap: 0.5, mb: 0.5 }}>
          <Box
            sx={{
              width: 6,
              height: 6,
              borderRadius: "50%",
              bgcolor: color,
              flexShrink: 0,
            }}
          />
          <Typography variant="caption">{a.message}</Typography>
        </Box>
      ))}
    </Paper>
  );
}

function ImagesSection({ data, projectId }: { data: Record<string, unknown>; projectId: string }) {
  const dispatch = useDispatch<AppDispatch>();
  const best = data.best as
    | { image_id: string; score: number; grade: string }[]
    | undefined;
  const worst = data.worst as
    | { image_id: string; score: number; grade: string }[]
    | undefined;

  const renderGroup = (
    items: { image_id: string; score: number; grade: string }[],
    label: string,
    accent: "success" | "error"
  ) => (
    <Box
      sx={{
        flex: 1,
        border: "1px solid",
        borderColor: `${accent}.main`,
        borderRadius: 2,
        bgcolor: accent === "success"
          ? "rgba(76, 175, 80, 0.06)"
          : "rgba(244, 67, 54, 0.06)",
        p: 2,
      }}
    >
      <Typography
        variant="subtitle2"
        color={`${accent}.main`}
        sx={{ mb: 1.5, fontWeight: 600 }}
      >
        {label}
      </Typography>
      {items.map((img, idx) => (
        <Box
          key={img.image_id}
          sx={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            py: 0.75,
            borderTop: idx === 0 ? "none" : "1px solid",
            borderColor: accent === "success"
              ? "rgba(76, 175, 80, 0.15)"
              : "rgba(244, 67, 54, 0.15)",
          }}
        >
          <Typography
            variant="body2"
            sx={{ fontFamily: "monospace", fontSize: "0.8rem" }}
          >
            {img.image_id.slice(0, 12)}...
          </Typography>
          <Button
            size="small"
            variant="outlined"
            onClick={() => dispatch(fetchImageDetail(img.image_id))}
            sx={{
              fontSize: "0.7rem",
              minWidth: 0,
              px: 1.5,
              py: 0.25,
              borderColor: figmaColors.header,
              color: figmaColors.navyText,
            }}
          >
            View Details
          </Button>
        </Box>
      ))}
    </Box>
  );

  return (
    <Box sx={{ display: "flex", gap: 3 }}>
      {best  && best.length  > 0 && renderGroup(best,  "Best Scoring",  "success")}
      {worst && worst.length > 0 && renderGroup(worst, "Worst Scoring", "error")}
    </Box>
  );
}

function VideosSection({ data }: { data: unknown[] }) {
  type ClassStat = { name: string; mean_percentage: number };
  type VideoEntry = {
    id: string;
    filename: string;
    duration_seconds: number | null;
    sampled_frame_count: number | null;
    aggregate_class_stats: Record<string, ClassStat> | null;
  };
  const videos = data as VideoEntry[];

  if (!videos || videos.length === 0) {
    return (
      <Typography variant="body2" color="text.secondary">
        No analyzed videos available.
      </Typography>
    );
  }

  return (
    <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
      {videos.map((v) => (
        <Paper key={v.id} variant="outlined" sx={{ p: 2, borderRadius: 2 }}>
          <Typography variant="subtitle2" sx={{ fontWeight: 600, mb: 0.5 }}>
            {v.filename}
          </Typography>
          <Box sx={{ display: "flex", gap: 2, flexWrap: "wrap", mb: 1 }}>
            {v.duration_seconds != null && (
              <Typography variant="caption" color="text.secondary">
                Duration: <strong>{v.duration_seconds.toFixed(1)}s</strong>
              </Typography>
            )}
            {v.sampled_frame_count != null && (
              <Typography variant="caption" color="text.secondary">
                Frames analyzed: <strong>{v.sampled_frame_count}</strong>
              </Typography>
            )}
          </Box>
          {v.aggregate_class_stats && (
            <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap" }}>
              {Object.entries(v.aggregate_class_stats).map(([classId, stat]) => (
                <Chip
                  key={classId}
                  label={`${stat.name}: ${(stat.mean_percentage * 100).toFixed(1)}%`}
                  size="small"
                  variant="outlined"
                  sx={{ fontSize: "0.7rem" }}
                />
              ))}
            </Box>
          )}
        </Paper>
      ))}
    </Box>
  );
}

function SubprojectSummariesSection({
  data,
}: {
  data: Record<string, unknown>;
}) {
  const subprojects = data.subprojects as
    | {
        subproject_name: string;
        mean_score: number;
        grade: string;
        image_count: number;
        analyzed_count: number;
      }[]
    | undefined;

  if (!subprojects || subprojects.length === 0) {
    return (
      <Typography variant="body2" color="text.secondary">
        No subproject data available.
      </Typography>
    );
  }

  return (
    <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
      {subprojects.map((sub) => (
        <Paper
          key={sub.subproject_name}
          variant="outlined"
          sx={{ p: 2, borderRadius: 2 }}
        >
          <Box
            sx={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
            }}
          >
            <Box>
              <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>
                {sub.subproject_name}
              </Typography>
              <Typography variant="caption" color="text.secondary">
                Data Samples: {sub.image_count}
              </Typography>
              <Box sx={{ display: "flex", gap: 0.5, mt: 0.5 }}>
                <Chip
                  size="small"
                  label={`${sub.grade}: ${sub.mean_score}`}
                  sx={{
                    bgcolor: GRADE_COLORS[sub.grade] + "22",
                    color: GRADE_COLORS[sub.grade],
                    fontSize: "0.7rem",
                  }}
                />
              </Box>
            </Box>
            <Button
              size="small"
              variant="contained"
              sx={{
                bgcolor: figmaColors.header,
                color: figmaColors.navyText,
                fontSize: "0.75rem",
                "&:hover": { bgcolor: figmaColors.tealLight },
              }}
            >
              View Details
            </Button>
          </Box>
        </Paper>
      ))}
    </Box>
  );
}
