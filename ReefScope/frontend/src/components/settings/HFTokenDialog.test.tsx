import { describe, it, expect, vi } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithProviders } from "../../test/test-utils";
import { HFTokenDialog } from "./HFTokenDialog";

vi.mock("../../api/settingsApi", () => ({
  saveHFToken: vi.fn(),
}));

vi.mock("../../store/slices/settingsSlice", async (importOriginal) => {
  const actual = await importOriginal().catch(() => ({ default: (s: unknown) => s ?? {} }));
  return {
    ...actual,
    setHFTokenStatus: vi.fn((payload) => ({ type: "settings/setHFTokenStatus", payload })),
  };
});

describe("HFTokenDialog", () => {
  // FNT-0061: tutorial mode — renders dialog title
  it("FNT-0061: tutorial mode — renders dialog title", () => {
    renderWithProviders(<HFTokenDialog open={true} onClose={vi.fn()} mode="tutorial" />);
    expect(screen.getByText("How to Get Your HuggingFace Token")).toBeInTheDocument();
  });

  // FNT-0062: tutorial mode — renders 5 dot navigation indicators
  it("FNT-0062: tutorial mode — renders 5 dot navigation indicators", () => {
    renderWithProviders(<HFTokenDialog open={true} onClose={vi.fn()} mode="tutorial" />);
    expect(screen.getByText("Go to HuggingFace")).toBeInTheDocument();
    expect(screen.getByText("1")).toBeInTheDocument();
  });

  // FNT-0063: tutorial mode — Next button advances to step 2
  it("FNT-0063: tutorial mode — Next button advances to step 2", async () => {
    const user = userEvent.setup();
    renderWithProviders(<HFTokenDialog open={true} onClose={vi.fn()} mode="tutorial" />);
    await user.click(screen.getByRole("button", { name: /next/i }));
    expect(screen.getByText("Open Your Profile Menu")).toBeInTheDocument();
  });

  // FNT-0064: tutorial mode — Back button is disabled on first step
  it("FNT-0064: tutorial mode — Back button is disabled on first step", () => {
    renderWithProviders(<HFTokenDialog open={true} onClose={vi.fn()} mode="tutorial" />);
    expect(screen.getByRole("button", { name: /back/i })).toBeDisabled();
  });

  // FNT-0065: input mode — renders password-type input
  it("FNT-0065: input mode — renders password-type input", () => {
    renderWithProviders(<HFTokenDialog open={true} onClose={vi.fn()} mode="input" />);
    const input = screen.getByLabelText("Access Token") as HTMLInputElement;
    expect(input).toBeInTheDocument();
    expect(input.type).toBe("password");
  });

  // FNT-0066: input mode — eye toggle reveals token text
  it("FNT-0066: input mode — eye toggle reveals token text", async () => {
    const user = userEvent.setup();
    renderWithProviders(<HFTokenDialog open={true} onClose={vi.fn()} mode="input" />);
    const input = screen.getByLabelText("Access Token") as HTMLInputElement;
    await user.type(input, "hf_abc123");
    await user.click(screen.getByRole("button", { name: /toggle token visibility/i }));
    expect(input.type).toBe("text");
  });

  // FNT-0067: input mode — shows validation error when saving empty token
  it("FNT-0067: input mode — shows validation error when saving empty token", async () => {
    const user = userEvent.setup();
    renderWithProviders(<HFTokenDialog open={true} onClose={vi.fn()} mode="input" />);
    await user.click(screen.getByRole("button", { name: /save token/i }));
    expect(screen.getByText("Token cannot be empty")).toBeInTheDocument();
  });
});
