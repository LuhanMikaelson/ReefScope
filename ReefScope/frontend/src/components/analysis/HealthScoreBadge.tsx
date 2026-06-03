import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import { GRADE_COLORS } from "../../utils/healthScoring";

interface HealthScoreBadgeProps {
  score: number;
  grade: "good" | "moderate" | "poor";
  size?: "small" | "large" | "xlarge";
}

export default function HealthScoreBadge({
  score,
  grade,
  size = "large",
}: HealthScoreBadgeProps) {
  const color = GRADE_COLORS[grade];
  const isSmall = size === "small";
  const dim = size === "small" ? 48 : size === "xlarge" ? 150 : 100;
  const strokeWidth = size === "small" ? 3 : size === "xlarge" ? 8 : 5;
  const radius = (dim - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - score / 100);

  return (
    <Box
      sx={{
        display: "inline-flex",
        flexDirection: "column",
        alignItems: "center",
        gap: 0.5,
      }}
    >
      <Box sx={{ position: "relative", width: dim, height: dim }}>
        <svg width={dim} height={dim}>
          {/* Background circle */}
          <circle
            cx={dim / 2}
            cy={dim / 2}
            r={radius}
            fill="none"
            stroke="#e0e0e0"
            strokeWidth={strokeWidth}
          />
          {/* Progress arc */}
          <circle
            cx={dim / 2}
            cy={dim / 2}
            r={radius}
            fill="none"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            transform={`rotate(-90 ${dim / 2} ${dim / 2})`}
            style={{ filter: `drop-shadow(0 0 8px ${color}99)` }}
          />
        </svg>
        <Box
          sx={{
            position: "absolute",
            inset: 0,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Typography
            variant={isSmall ? "body2" : size === "xlarge" ? "h4" : "h5"}
            fontWeight="bold"
            sx={{ color }}
          >
            {Math.round(score)}
          </Typography>
        </Box>
      </Box>
      {!isSmall && (
        <Typography
          variant="body2"
          fontWeight="medium"
          sx={{ color, textTransform: "capitalize" }}
        >
          {grade}
        </Typography>
      )}
    </Box>
  );
}
