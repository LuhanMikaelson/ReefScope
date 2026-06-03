import { useMemo } from "react";
import { Doughnut } from "react-chartjs-2";
import {
  Chart as ChartJS,
  ArcElement,
  Tooltip,
  Legend,
} from "chart.js";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import { classById, rgbToHex } from "../../utils/colorMap";

ChartJS.register(ArcElement, Tooltip, Legend);

interface CoverageChartProps {
  coverage: Record<string, number>;
  height?: number;
}

export default function CoverageChart({
  coverage,
  height = 260,
}: CoverageChartProps) {
  const chartData = useMemo(() => {
    // Sort entries by percentage descending, filter out tiny values
    const entries = Object.entries(coverage)
      .map(([id, pct]) => ({
        classId: parseInt(id, 10),
        percentage: pct,
      }))
      .filter((e) => e.percentage >= 0.5)
      .sort((a, b) => b.percentage - a.percentage);

    const labels = entries.map(
      (e) => classById[e.classId]?.name ?? `Class ${e.classId}`
    );
    const data = entries.map((e) => Math.round(e.percentage * 10) / 10);
    const colors = entries.map((e) =>
      classById[e.classId]
        ? rgbToHex(classById[e.classId].color)
        : "#888888"
    );

    return {
      labels,
      datasets: [
        {
          data,
          backgroundColor: colors,
          borderWidth: 1,
          borderColor: "#fff",
        },
      ],
    };
  }, [coverage]);

  if (Object.keys(coverage).length === 0) {
    return (
      <Typography variant="body2" color="text.secondary" align="center">
        No coverage data
      </Typography>
    );
  }

  return (
    <Box sx={{ height, display: "flex", justifyContent: "center" }}>
      <Doughnut
        data={chartData}
        options={{
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: {
              position: "right",
              labels: {
                boxWidth: 12,
                font: { size: 11 },
              },
            },
            tooltip: {
              callbacks: {
                label: (ctx) => `${ctx.label}: ${ctx.parsed}%`,
              },
            },
          },
        }}
      />
    </Box>
  );
}
