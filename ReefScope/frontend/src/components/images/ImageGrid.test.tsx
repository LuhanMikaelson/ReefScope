import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ThemeProvider, createTheme } from "@mui/material/styles";
import ImageGrid from "./ImageGrid";
import type { ImageListItem } from "../../types/project";

const theme = createTheme();
function renderGrid(props: Parameters<typeof ImageGrid>[0]) {
  return render(<ThemeProvider theme={theme}><ImageGrid {...props} /></ThemeProvider>);
}

const makeImage = (id: string, filename: string): ImageListItem => ({
  id,
  filename,
  size: 1024000,
  thumbnail_base64: "",
  uploaded_at: "2024-01-01T00:00:00Z",
  dimensions: { width: 800, height: 600 },
  ph: null,
  temperature: null,
});

describe("ImageGrid", () => {
  // FNT-0078: renders empty state when images array is empty
  it("FNT-0078: renders empty state when images array is empty", () => {
    renderGrid({ images: [], onImageClick: vi.fn() });
    expect(screen.getByText(/No images yet/i)).toBeInTheDocument();
  });

  // FNT-0079: renders filename for each image
  it("FNT-0079: renders filename for each image", () => {
    renderGrid({
      images: [makeImage("img-1", "reef.jpg"), makeImage("img-2", "sample.png")],
      onImageClick: vi.fn(),
    });
    expect(screen.getByText("reef.jpg")).toBeInTheDocument();
    expect(screen.getByText("sample.png")).toBeInTheDocument();
  });

  // FNT-0080: calls onImageClick with correct id when thumbnail clicked
  it("FNT-0080: calls onImageClick with correct id when thumbnail clicked", async () => {
    const onImageClick = vi.fn();
    const user = userEvent.setup();
    renderGrid({
      images: [makeImage("img-1", "reef.jpg")],
      onImageClick,
    });
    await user.click(screen.getByAltText("reef.jpg"));
    expect(onImageClick).toHaveBeenCalledWith("img-1");
  });

  // FNT-0081: renders CheckCircle badge for analyzed images
  it("FNT-0081: renders CheckCircle badge for analyzed images", () => {
    renderGrid({
      images: [makeImage("img-1", "reef.jpg")],
      onImageClick: vi.fn(),
      analyzedImageIds: new Set(["img-1"]),
    });
    expect(document.querySelector('[data-testid="CheckCircleIcon"]')).toBeInTheDocument();
  });
});
