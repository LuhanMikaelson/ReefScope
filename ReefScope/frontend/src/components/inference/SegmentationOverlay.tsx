import { useEffect, useRef, useState } from "react";
import Box from "@mui/material/Box";
import Slider from "@mui/material/Slider";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Typography from "@mui/material/Typography";
import Tooltip from "@mui/material/Tooltip";
import { classById, rgbToCss } from "../../utils/colorMap";

type ViewMode = "blend" | "original" | "overlay" | "side-by-side";

interface Props {
  originalUrl: string;
  overlayBase64: string;
  onHoverClass?: (classId: number | null) => void;
}

export default function SegmentationOverlay({
  originalUrl,
  overlayBase64,
  onHoverClass,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [opacity, setOpacity] = useState(0.5);
  const [viewMode, setViewMode] = useState<ViewMode>("blend");
  const [hoveredClass, setHoveredClass] = useState<number | null>(null);
  const [_mousePos, setMousePos] = useState({ x: 0, y: 0 });

  // Store loaded images
  const origImgRef = useRef<HTMLImageElement | null>(null);
  const overlayImgRef = useRef<HTMLImageElement | null>(null);

  // Load images
  useEffect(() => {
    const origImg = new Image();
    origImg.src = originalUrl;
    origImg.onload = () => {
      origImgRef.current = origImg;
      render();
    };

    const overlayImg = new Image();
    overlayImg.src = `data:image/png;base64,${overlayBase64}`;
    overlayImg.onload = () => {
      overlayImgRef.current = overlayImg;
      render();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [originalUrl, overlayBase64]);

  // Re-render on opacity or view mode change
  useEffect(() => {
    render();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [opacity, viewMode]);

  function render() {
    const canvas = canvasRef.current;
    const orig = origImgRef.current;
    const overlay = overlayImgRef.current;
    if (!canvas || !orig || !overlay) return;

    const ctx = canvas.getContext("2d")!;

    if (viewMode === "side-by-side") {
      canvas.width = orig.width * 2 + 4;
      canvas.height = orig.height;
      ctx.drawImage(orig, 0, 0);
      ctx.fillStyle = "#333";
      ctx.fillRect(orig.width, 0, 4, orig.height);
      ctx.drawImage(overlay, orig.width + 4, 0, orig.width, orig.height);
    } else {
      canvas.width = orig.width;
      canvas.height = orig.height;

      if (viewMode === "original") {
        ctx.drawImage(orig, 0, 0);
      } else if (viewMode === "overlay") {
        ctx.drawImage(overlay, 0, 0, orig.width, orig.height);
      } else {
        // blend
        ctx.drawImage(orig, 0, 0);
        ctx.globalAlpha = opacity;
        ctx.drawImage(overlay, 0, 0, orig.width, orig.height);
        ctx.globalAlpha = 1.0;
      }
    }
  }

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const x = Math.floor((e.clientX - rect.left) * scaleX);
    const y = Math.floor((e.clientY - rect.top) * scaleY);

    setMousePos({ x: e.clientX - rect.left, y: e.clientY - rect.top });

    // Read pixel from overlay to identify class
    const overlayImg = overlayImgRef.current;
    if (!overlayImg) return;

    // Create temp canvas to read overlay pixel
    const tmpCanvas = document.createElement("canvas");
    tmpCanvas.width = canvas.width;
    tmpCanvas.height = canvas.height;
    const tmpCtx = tmpCanvas.getContext("2d")!;
    tmpCtx.drawImage(overlayImg, 0, 0, canvas.width, canvas.height);

    const pixel = tmpCtx.getImageData(x, y, 1, 1).data;
    const r = pixel[0],
      g = pixel[1],
      b = pixel[2];

    // Find matching class by color
    const match = Object.values(classById).find(
      (c) => c.color[0] === r && c.color[1] === g && c.color[2] === b
    );

    const classId = match ? match.id : null;
    setHoveredClass(classId);
    onHoverClass?.(classId);
  };

  const tooltipContent = hoveredClass !== null ? classById[hoveredClass]?.name : "";

  return (
    <Box>
      <Box sx={{ display: "flex", alignItems: "center", gap: 2, mb: 1, flexWrap: "wrap" }}>
        <ToggleButtonGroup
          value={viewMode}
          exclusive
          onChange={(_, v) => v && setViewMode(v)}
          size="small"
        >
          <ToggleButton value="blend">Blend</ToggleButton>
          <ToggleButton value="original">Original</ToggleButton>
          <ToggleButton value="overlay">Overlay</ToggleButton>
          <ToggleButton value="side-by-side">Side by Side</ToggleButton>
        </ToggleButtonGroup>

        {viewMode === "blend" && (
          <Box sx={{ display: "flex", alignItems: "center", gap: 1, minWidth: 200 }}>
            <Typography variant="body2" color="text.secondary">
              Opacity
            </Typography>
            <Slider
              value={opacity}
              onChange={(_, v) => setOpacity(v as number)}
              min={0}
              max={1}
              step={0.05}
              size="small"
              sx={{ width: 120 }}
            />
            <Typography variant="body2" color="text.secondary">
              {Math.round(opacity * 100)}%
            </Typography>
          </Box>
        )}
      </Box>

      <Tooltip
        title={tooltipContent}
        followCursor
        open={!!tooltipContent}
        slotProps={{
          tooltip: {
            sx: {
              bgcolor: hoveredClass !== null
                ? rgbToCss(classById[hoveredClass]?.color || [0, 0, 0])
                : "grey.800",
              color: "#fff",
              fontWeight: "bold",
              textShadow: "0 1px 2px rgba(0,0,0,0.5)",
            },
          },
        }}
      >
        <canvas
          ref={canvasRef}
          onMouseMove={handleMouseMove}
          onMouseLeave={() => {
            setHoveredClass(null);
            onHoverClass?.(null);
          }}
          style={{
            width: "100%",
            height: "auto",
            borderRadius: 8,
            cursor: "crosshair",
            display: "block",
          }}
        />
      </Tooltip>
    </Box>
  );
}
