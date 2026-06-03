import { describe, it, expect, vi, beforeEach } from "vitest";
import { configureStore } from "@reduxjs/toolkit";
import reportReducer, {
  clearReportError,
  clearCurrentReport,
  fetchReports,
  fetchReport,
  generateReport,
  removeReport,
  checkExistingReport,
} from "./reportSlice";

vi.mock("../../api/reportApi", () => ({
  listReports: vi.fn(),
  getReport: vi.fn(),
  generateReport: vi.fn(),
  deleteReport: vi.fn(),
  checkExistingReport: vi.fn(),
  exportReport: vi.fn(),
}));

const defaultState = {
  reports: [],
  reportsLoaded: false,
  currentReport: null,
  reportLoading: false,
  generating: false,
  existingCheck: null,
  error: null,
};

function createStore(overrides: Record<string, unknown> = {}) {
  return configureStore({
    reducer: { reports: reportReducer },
    preloadedState: { reports: { ...defaultState, ...overrides } },
    middleware: (m) => m({ serializableCheck: false }),
  });
}

const mockListItem = {
  id: "rpt-1",
  report_type: "project" as const,
  generated_at: "2026-01-01T00:00:00Z",
  filters_summary: null,
};

const mockReport = {
  id: "rpt-1",
  project_id: "proj-1",
  user_id: "user-1",
  report_type: "project" as const,
  content: {
    report_type: "project" as const,
    project_name: "Reef A",
    project_id: "proj-1",
    generated_at: "2026-01-01T00:00:00Z",
    sections: [],
    summary: {},
    filters_applied: {},
  },
  format: "json",
  metadata_json: null,
  generated_at: "2026-01-01T00:00:00Z",
};

describe("reportSlice", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("initial state", () => {
    it("FNT-0061: initial state — reports=[], currentReport=null, generating=false, error=null, reportsLoaded=false, reportLoading=false", () => {
      // Note: source has reportsLoaded and reportLoading instead of a single loading boolean
      const store = createStore();
      const s = store.getState().reports;
      expect(s.reports).toEqual([]);
      expect(s.currentReport).toBeNull();
      expect(s.generating).toBe(false);
      expect(s.error).toBeNull();
      expect(s.reportsLoaded).toBe(false);
      expect(s.reportLoading).toBe(false);
    });
  });

  describe("clearReportError reducer", () => {
    it("FNT-0062: clearReportError reducer — error set to null", () => {
      const store = createStore({ error: "old error" });
      store.dispatch(clearReportError());
      expect(store.getState().reports.error).toBeNull();
    });
  });

  describe("clearCurrentReport reducer", () => {
    it("FNT-0063: clearCurrentReport reducer — currentReport set to null", () => {
      const store = createStore({ currentReport: mockReport });
      store.dispatch(clearCurrentReport());
      expect(store.getState().reports.currentReport).toBeNull();
    });
  });

  describe("fetchReports thunk", () => {
    it("FNT-0064: fetchReports thunk fulfilled — reports array populated; reportsLoaded=true", async () => {
      const { listReports } = await import("../../api/reportApi");
      (listReports as ReturnType<typeof vi.fn>).mockResolvedValueOnce([
        mockListItem,
        { ...mockListItem, id: "rpt-2" },
      ]);

      const store = createStore();
      await store.dispatch(fetchReports("proj-1"));

      const s = store.getState().reports;
      expect(s.reports).toHaveLength(2);
      expect(s.reports[0].id).toBe("rpt-1");
      expect(s.reportsLoaded).toBe(true);
    });

    it("FNT-0065: fetchReports thunk rejected — error set; reportsLoaded=true", async () => {
      const { listReports } = await import("../../api/reportApi");
      (listReports as ReturnType<typeof vi.fn>).mockRejectedValueOnce(
        new Error("Failed to load reports")
      );

      const store = createStore();
      await store.dispatch(fetchReports("proj-1"));

      const s = store.getState().reports;
      expect(s.error).toBe("Failed to load reports");
      expect(s.reportsLoaded).toBe(true);
    });
  });

  describe("fetchReport thunk", () => {
    it("FNT-0066: fetchReport thunk fulfilled — currentReport set to payload", async () => {
      const { getReport } = await import("../../api/reportApi");
      (getReport as ReturnType<typeof vi.fn>).mockResolvedValueOnce(mockReport);

      const store = createStore();
      await store.dispatch(fetchReport("rpt-1"));

      expect(store.getState().reports.currentReport).toEqual(mockReport);
      expect(store.getState().reports.reportLoading).toBe(false);
    });

    it("FNT-0067: fetchReport thunk rejected — error set", async () => {
      const { getReport } = await import("../../api/reportApi");
      (getReport as ReturnType<typeof vi.fn>).mockRejectedValueOnce(
        new Error("Report not found")
      );

      const store = createStore();
      await store.dispatch(fetchReport("rpt-99"));

      expect(store.getState().reports.error).toBe("Report not found");
    });
  });

  describe("generateReport thunk", () => {
    it("FNT-0068: generateReport thunk pending — generating=true (dispatch without await, check synchronously)", async () => {
      const { generateReport: apiGenerate } = await import("../../api/reportApi");
      (apiGenerate as ReturnType<typeof vi.fn>).mockResolvedValueOnce(mockReport);

      const store = createStore();
      const promise = store.dispatch(
        generateReport({ projectId: "proj-1", request: { report_type: "project" } })
      );
      expect(store.getState().reports.generating).toBe(true);
      await promise;
    });

    it("FNT-0069: generateReport thunk fulfilled — generating=false; currentReport set to null (note: source does NOT append to reports list)", async () => {
      // The actual slice sets currentReport=null on fulfilled, not append to list
      const { generateReport: apiGenerate } = await import("../../api/reportApi");
      (apiGenerate as ReturnType<typeof vi.fn>).mockResolvedValueOnce(mockReport);

      const store = createStore({
        reports: [mockListItem],
        currentReport: mockReport,
      });
      await store.dispatch(
        generateReport({ projectId: "proj-1", request: { report_type: "project" } })
      );

      const s = store.getState().reports;
      expect(s.generating).toBe(false);
      expect(s.currentReport).toBeNull();
    });

    it("FNT-0070: generateReport thunk rejected — error set; generating=false", async () => {
      const { generateReport: apiGenerate } = await import("../../api/reportApi");
      (apiGenerate as ReturnType<typeof vi.fn>).mockRejectedValueOnce(
        new Error("Generation failed")
      );

      const store = createStore();
      await store.dispatch(
        generateReport({ projectId: "proj-1", request: { report_type: "project" } })
      );

      const s = store.getState().reports;
      expect(s.error).toBe("Generation failed");
      expect(s.generating).toBe(false);
    });
  });

  describe("removeReport thunk (deleteReport)", () => {
    // Source thunk name is removeReport, not deleteReport

    it("FNT-0071: deleteReport (removeReport) thunk fulfilled — report removed from list by ID; others preserved", async () => {
      const { deleteReport } = await import("../../api/reportApi");
      (deleteReport as ReturnType<typeof vi.fn>).mockResolvedValueOnce(undefined);

      const store = createStore({
        reports: [
          mockListItem,
          { ...mockListItem, id: "rpt-2" },
          { ...mockListItem, id: "rpt-3" },
        ],
      });
      await store.dispatch(removeReport({ reportId: "rpt-1", projectId: "proj-1" }));

      const s = store.getState().reports;
      expect(s.reports).toHaveLength(2);
      expect(s.reports.find((r) => r.id === "rpt-1")).toBeUndefined();
      expect(s.reports.find((r) => r.id === "rpt-2")).toBeDefined();
    });

    it("FNT-0072: deleteReport (removeReport) thunk rejected — error set", async () => {
      const { deleteReport } = await import("../../api/reportApi");
      (deleteReport as ReturnType<typeof vi.fn>).mockRejectedValueOnce(
        new Error("Delete failed")
      );

      const store = createStore();
      await store.dispatch(removeReport({ reportId: "rpt-1", projectId: "proj-1" }));

      expect(store.getState().reports.error).toBe("Delete failed");
    });
  });

  describe("exportReport / checkExistingReport thunk", () => {
    it("FNT-0073: checkExistingReport thunk fulfilled — reports list length unchanged (exportReport is an API function only, not a slice thunk)", async () => {
      // Note: exportReport is not a Redux thunk in the slice (it is only in reportApi).
      // Testing checkExistingReport.fulfilled which also leaves reports list unchanged.
      const { checkExistingReport: apiCheck } = await import("../../api/reportApi");
      (apiCheck as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
        exists: true, report_id: "rpt-1", generated_at: "2026-01-01T00:00:00Z",
      });

      const store = createStore({ reports: [mockListItem] });
      await store.dispatch(checkExistingReport({ projectId: "proj-1", reportType: "project" }));

      expect(store.getState().reports.reports).toHaveLength(1);
      expect(store.getState().reports.existingCheck?.exists).toBe(true);
    });
  });
});
