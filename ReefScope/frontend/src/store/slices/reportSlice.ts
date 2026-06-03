import { createAsyncThunk, createSlice } from "@reduxjs/toolkit";
import * as reportApi from "../../api/reportApi";
import type {
  ReportExistingCheck,
  ReportGenerateRequest,
  ReportListItem,
  ReportResponse,
} from "../../types/report";

interface ReportState {
  reports: ReportListItem[];
  reportsLoaded: boolean;
  currentReport: ReportResponse | null;
  reportLoading: boolean;
  generating: boolean;
  existingCheck: ReportExistingCheck | null;
  error: string | null;
}

const initialState: ReportState = {
  reports: [],
  reportsLoaded: false,
  currentReport: null,
  reportLoading: false,
  generating: false,
  existingCheck: null,
  error: null,
};

export const fetchReports = createAsyncThunk(
  "reports/fetchReports",
  async (projectId: string) => {
    return await reportApi.listReports(projectId);
  }
);

export const fetchReport = createAsyncThunk(
  "reports/fetchReport",
  async (reportId: string) => {
    return await reportApi.getReport(reportId);
  }
);

export const generateReport = createAsyncThunk(
  "reports/generateReport",
  async ({
    projectId,
    request,
  }: {
    projectId: string;
    request: ReportGenerateRequest;
  }) => {
    return await reportApi.generateReport(projectId, request);
  }
);

export const checkExistingReport = createAsyncThunk(
  "reports/checkExisting",
  async ({
    projectId,
    reportType,
  }: {
    projectId: string;
    reportType: string;
  }) => {
    return await reportApi.checkExistingReport(projectId, reportType);
  }
);

export const removeReport = createAsyncThunk(
  "reports/removeReport",
  async ({
    reportId,
    projectId,
  }: {
    reportId: string;
    projectId: string;
  }) => {
    await reportApi.deleteReport(reportId);
    return { reportId, projectId };
  }
);

const reportSlice = createSlice({
  name: "reports",
  initialState,
  reducers: {
    clearReportError(state) {
      state.error = null;
    },
    clearCurrentReport(state) {
      state.currentReport = null;
    },
    clearExistingCheck(state) {
      state.existingCheck = null;
    },
    clearReports() {
      return { ...initialState };
    },
  },
  extraReducers: (builder) => {
    // fetchReports
    builder
      .addCase(fetchReports.pending, (state) => {
        state.reportsLoaded = false;
      })
      .addCase(fetchReports.fulfilled, (state, action) => {
        state.reportsLoaded = true;
        state.reports = action.payload;
      })
      .addCase(fetchReports.rejected, (state, action) => {
        state.reportsLoaded = true;
        state.error = action.error.message ?? "Failed to load reports";
      });

    // fetchReport
    builder
      .addCase(fetchReport.pending, (state) => {
        state.reportLoading = true;
        state.error = null;
      })
      .addCase(fetchReport.fulfilled, (state, action) => {
        state.reportLoading = false;
        state.currentReport = action.payload;
      })
      .addCase(fetchReport.rejected, (state, action) => {
        state.reportLoading = false;
        state.error = action.error.message ?? "Failed to load report";
      });

    // generateReport
    builder
      .addCase(generateReport.pending, (state) => {
        state.generating = true;
        state.error = null;
      })
      .addCase(generateReport.fulfilled, (state) => {
        state.generating = false;
        state.currentReport = null;
      })
      .addCase(generateReport.rejected, (state, action) => {
        state.generating = false;
        state.error = action.error.message ?? "Failed to generate report";
      });

    // checkExistingReport
    builder
      .addCase(checkExistingReport.fulfilled, (state, action) => {
        state.existingCheck = action.payload;
      })
      .addCase(checkExistingReport.rejected, (state) => {
        state.existingCheck = null;
      });

    // removeReport
    builder
      .addCase(removeReport.fulfilled, (state, action) => {
        state.reports = state.reports.filter(
          (r) => r.id !== action.payload.reportId
        );
        if (state.currentReport?.id === action.payload.reportId) {
          state.currentReport = null;
        }
      })
      .addCase(removeReport.rejected, (state, action) => {
        state.error = action.error.message ?? "Failed to delete report";
      });
  },
});

export const {
  clearReportError,
  clearCurrentReport,
  clearExistingCheck,
  clearReports,
} = reportSlice.actions;

export default reportSlice.reducer;
