import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import Paper from "@mui/material/Paper";
import { classById, rgbToHex } from "../../utils/colorMap";
import type { ClassStat } from "../../types/inference";

interface Props {
  classStats: Record<number, ClassStat>;
  highlightedClass?: number | null;
  onClassClick?: (classId: number) => void;
}

// Group classes by category
const CATEGORY_LABELS: Record<string, string> = {
  coral: "Coral",
  substrate: "Substrate",
  organism: "Marine Life",
  equipment: "Equipment",
  other: "Other",
};

const CATEGORY_ORDER = ["coral", "substrate", "organism", "equipment", "other"];

export default function ClassLegend({
  classStats,
  highlightedClass,
  onClassClick,
}: Props) {
  // Sort entries by percentage descending
  const entries = Object.entries(classStats)
    .map(([id, stat]) => ({
      id: Number(id),
      ...stat,
      classInfo: classById[Number(id)],
    }))
    .filter((e) => e.classInfo && e.id !== 0) // Skip unlabeled
    .sort((a, b) => b.percentage - a.percentage);

  // Group by category
  const grouped: Record<string, typeof entries> = {};
  for (const entry of entries) {
    const cat = entry.classInfo.category;
    if (!grouped[cat]) grouped[cat] = [];
    grouped[cat].push(entry);
  }

  return (
    <Paper
      elevation={1}
      sx={{
        p: 2,
        maxHeight: 500,
        overflow: "auto",
      }}
    >
      <Typography variant="subtitle2" gutterBottom>
        Detected Classes
      </Typography>

      {CATEGORY_ORDER.map((cat) => {
        const items = grouped[cat];
        if (!items || items.length === 0) return null;

        return (
          <Box key={cat} sx={{ mb: 1.5 }}>
            <Typography
              variant="caption"
              color="text.secondary"
              sx={{ fontWeight: 600, textTransform: "uppercase", letterSpacing: 0.5 }}
            >
              {CATEGORY_LABELS[cat]}
            </Typography>
            {items.map((entry) => (
              <Box
                key={entry.id}
                onClick={() => onClassClick?.(entry.id)}
                sx={{
                  display: "flex",
                  alignItems: "center",
                  gap: 1,
                  py: 0.4,
                  px: 0.5,
                  borderRadius: 1,
                  cursor: onClassClick ? "pointer" : "default",
                  bgcolor:
                    highlightedClass === entry.id
                      ? "action.selected"
                      : "transparent",
                  "&:hover": onClassClick
                    ? { bgcolor: "action.hover" }
                    : {},
                }}
              >
                <Box
                  sx={{
                    width: 14,
                    height: 14,
                    borderRadius: 0.5,
                    bgcolor: rgbToHex(entry.classInfo.color),
                    flexShrink: 0,
                    border: "1px solid",
                    borderColor: "divider",
                  }}
                />
                <Typography
                  variant="body2"
                  sx={{
                    flexGrow: 1,
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                    fontSize: "0.8rem",
                  }}
                >
                  {entry.classInfo.name}
                </Typography>
                <Typography
                  variant="body2"
                  color="text.secondary"
                  sx={{ flexShrink: 0, fontSize: "0.75rem" }}
                >
                  {entry.percentage.toFixed(1)}%
                </Typography>
              </Box>
            ))}
          </Box>
        );
      })}

      {entries.length === 0 && (
        <Typography variant="body2" color="text.secondary">
          No classes detected
        </Typography>
      )}
    </Paper>
  );
}
