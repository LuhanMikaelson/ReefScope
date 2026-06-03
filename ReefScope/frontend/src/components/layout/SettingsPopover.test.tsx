import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { screen } from "@testing-library/react";
import { renderWithProviders } from "../../test/test-utils";
import SettingsPopover from "./SettingsPopover";

vi.mock("react-router-dom", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react-router-dom")>();
  return { ...actual, useNavigate: () => vi.fn() };
});

vi.mock("../../api/settingsApi", () => ({
  getHFToken: vi.fn().mockResolvedValue({ is_set: false, masked_token: null }),
  saveHFToken: vi.fn(),
  deleteHFToken: vi.fn(),
  revealHFToken: vi.fn(),
}));

const defaultSettingsState = {
  settings: {
    defaultInferenceMode: "offline",
    notificationsEnabled: true,
    hfToken: {
      isSet: false,
      maskedToken: null,
      loading: false,
      error: null,
    },
  },
};

describe("SettingsPopover", () => {
  let anchor: HTMLButtonElement;

  beforeEach(() => {
    anchor = document.createElement("button");
    document.body.appendChild(anchor);
  });

  afterEach(() => {
    document.body.removeChild(anchor);
  });

  // FNT-0068: renders Settings title when open
  it("FNT-0068: renders Settings title when open", () => {
    renderWithProviders(
      <SettingsPopover anchorEl={anchor} onClose={vi.fn()} />,
      { preloadedState: defaultSettingsState }
    );
    expect(screen.getByText("Settings")).toBeInTheDocument();
  });

  // FNT-0070: renders Notifications toggle
  it("FNT-0070: renders Notifications toggle", () => {
    renderWithProviders(
      <SettingsPopover anchorEl={anchor} onClose={vi.fn()} />,
      { preloadedState: defaultSettingsState }
    );
    expect(screen.getByText("Notifications")).toBeInTheDocument();
    expect(document.querySelector('input[type="checkbox"]')).toBeInTheDocument();
  });

  // FNT-0071: renders Logout button
  it("FNT-0071: renders Logout button", () => {
    renderWithProviders(
      <SettingsPopover anchorEl={anchor} onClose={vi.fn()} />,
      { preloadedState: defaultSettingsState }
    );
    expect(screen.getByText("Logout")).toBeInTheDocument();
  });

  // FNT-0072: does not render when anchorEl is null
  it("FNT-0072: does not render when anchorEl is null", () => {
    renderWithProviders(
      <SettingsPopover anchorEl={null} onClose={vi.fn()} />,
      { preloadedState: defaultSettingsState }
    );
    expect(screen.queryByText("Settings")).not.toBeInTheDocument();
  });
});
