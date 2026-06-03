import { describe, it, expect, vi } from "vitest";
import { screen, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithProviders } from "../../test/test-utils";
import ImageUploadArea from "./ImageUploadArea";

vi.mock("../../store/slices/projectSlice", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../store/slices/projectSlice")>();
  return {
    ...actual,
    uploadImages: vi.fn(() => ({ type: "projects/uploadImages/fulfilled", payload: [] })),
  };
});

describe("ImageUploadArea", () => {
  // FNT-0073: renders upload area with drag-and-drop text
  it("FNT-0073: renders upload area with drag-and-drop text", () => {
    renderWithProviders(<ImageUploadArea projectId="proj-1" />);
    expect(screen.getByText(/Drag & drop images here/i)).toBeInTheDocument();
    expect(screen.getByText(/JPEG and PNG, up to 50MB each/i)).toBeInTheDocument();
  });

  // FNT-0074: renders Select Files button
  it("FNT-0074: renders Select Files button", () => {
    renderWithProviders(<ImageUploadArea projectId="proj-1" />);
    expect(screen.getByText("Select Files")).toBeInTheDocument();
  });

  // FNT-0075: shows warning for unsupported file type
  it("FNT-0075: shows warning for unsupported file type", () => {
    renderWithProviders(<ImageUploadArea projectId="proj-1" />);
    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    const file = new File(["data"], "photo.gif", { type: "image/gif" });
    Object.defineProperty(input, "files", { value: [file], configurable: true });
    fireEvent.change(input);
    expect(screen.getByText(/Only JPEG and PNG are supported/i)).toBeInTheDocument();
  });

  // FNT-0076: shows warning for file exceeding 50MB
  it("FNT-0076: shows warning for file exceeding 50MB", async () => {
    const user = userEvent.setup();
    renderWithProviders(<ImageUploadArea projectId="proj-1" />);
    const largeFile = new File([new Uint8Array(51 * 1024 * 1024)], "big.jpg", { type: "image/jpeg" });
    await user.upload(
      document.querySelector('input[type="file"]') as HTMLInputElement,
      largeFile
    );
    expect(screen.getByText(/Exceeds 50MB limit/i)).toBeInTheDocument();
  });

  // FNT-0077: shows CircularProgress when uploading is true
  it("FNT-0077: shows CircularProgress when uploading is true", () => {
    renderWithProviders(
      <ImageUploadArea projectId="proj-1" />,
      {
        preloadedState: {
          projects: {
            projects: [],
            totalProjects: 0,
            listLoading: false,
            currentProject: null,
            children: [],
            ancestors: [],
            images: [],
            totalImages: 0,
            detailLoading: false,
            selectedImage: null,
            imageLoading: false,
            uploading: true,
            exporting: false,
            exportProgress: 0,
            exportError: null,
            importing: false,
            importError: null,
            error: null,
          },
        },
      }
    );
    expect(screen.getByRole("progressbar")).toBeInTheDocument();
  });
});
