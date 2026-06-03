/**
 * Component tests for WeightConfigPanel.
 */
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ThemeProvider, createTheme } from "@mui/material/styles";
import WeightConfigPanel from "./WeightConfigPanel";
import type { EcologicalFactors } from "../../types/analysis";

const theme = createTheme();

function renderPanel(props: Partial<Parameters<typeof WeightConfigPanel>[0]> = {}) {
  const defaultProps = {
    projectId: "proj-1",
    currentWeights: null,
    factors: null as EcologicalFactors | null,
    onSave: vi.fn(),
    saving: false,
    ...props,
  };
  return render(
    <ThemeProvider theme={theme}>
      <WeightConfigPanel {...defaultProps} />
    </ThemeProvider>
  );
}

describe("WeightConfigPanel", () => {
  it("renders accordion with title", () => {
    renderPanel();
    expect(screen.getByText("Weight Configuration")).toBeInTheDocument();
  });

  it("renders all 6 factor labels when expanded", async () => {
    const user = userEvent.setup();
    renderPanel();

    // Click accordion to expand
    await user.click(screen.getByText("Weight Configuration"));

    expect(screen.getByText("Live Coral")).toBeInTheDocument();
    expect(screen.getByText("Bleached Coral")).toBeInTheDocument();
    expect(screen.getByText("Dead Coral")).toBeInTheDocument();
    expect(screen.getByText("Algae")).toBeInTheDocument();
    expect(screen.getByText("Crown of Thorns")).toBeInTheDocument();
    expect(screen.getByText("Other Organisms")).toBeInTheDocument();
  });

  it("renders Reset to Defaults and Save Weights buttons", async () => {
    const user = userEvent.setup();
    renderPanel();
    await user.click(screen.getByText("Weight Configuration"));

    expect(screen.getByText("Reset to Defaults")).toBeInTheDocument();
    expect(screen.getByText("Save Weights")).toBeInTheDocument();
  });

  it("disables Save button when no changes", async () => {
    const user = userEvent.setup();
    renderPanel();
    await user.click(screen.getByText("Weight Configuration"));

    const saveBtn = screen.getByText("Save Weights").closest("button");
    expect(saveBtn).toBeDisabled();
  });

  it("shows Saving... text when saving prop is true", async () => {
    const user = userEvent.setup();
    renderPanel({ saving: true });
    await user.click(screen.getByText("Weight Configuration"));

    expect(screen.getByText("Saving...")).toBeInTheDocument();
  });

  it("shows Score Preview when factors are provided", async () => {
    const user = userEvent.setup();
    const factors: EcologicalFactors = {
      live_coral: 40.0,
      bleached_coral: 5.0,
      dead_coral: 3.0,
      algae: 2.0,
      cot: 0.0,
      other_organisms: 5.0,
    };
    renderPanel({ factors });
    await user.click(screen.getByText("Weight Configuration"));

    expect(screen.getByText("Score Preview")).toBeInTheDocument();
  });

  it("does not show Score Preview when factors are null", async () => {
    const user = userEvent.setup();
    renderPanel({ factors: null });
    await user.click(screen.getByText("Weight Configuration"));

    expect(screen.queryByText("Score Preview")).not.toBeInTheDocument();
  });

  it("uses currentWeights when provided instead of defaults", async () => {
    const user = userEvent.setup();
    const customWeights = {
      live_coral: 1.5,
      bleached_coral: -0.5,
      dead_coral: -0.3,
      algae: -0.2,
      cot: -0.8,
      other_organisms: 0.1,
    };
    renderPanel({ currentWeights: customWeights });
    await user.click(screen.getByText("Weight Configuration"));

    // Should show +1.5 for live_coral
    expect(screen.getByText("+1.5")).toBeInTheDocument();
  });
});
