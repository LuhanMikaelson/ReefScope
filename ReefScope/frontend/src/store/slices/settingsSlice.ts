import { createAsyncThunk, createSlice, type PayloadAction } from "@reduxjs/toolkit";
import * as settingsApi from "../../api/settingsApi";

const STORAGE_KEY = "reefscope_settings";

interface SettingsState {
  defaultInferenceMode: "offline" | "online";
  inferenceModePicked: boolean;
  language: string;
  notificationsEnabled: boolean;
  hfToken: {
    isSet: boolean;
    maskedToken: string | null;
    loading: boolean;
    error: string | null;
  };
}

function loadSettings(): SettingsState {
  const defaults: SettingsState = {
    defaultInferenceMode: "offline",
    inferenceModePicked: false,
    language: "en",
    notificationsEnabled: true,
    hfToken: {
      isSet: false,
      maskedToken: null,
      loading: false,
      error: null,
    },
  };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return { ...defaults, ...parsed };
    }
  } catch {
    // ignore corrupted data
  }
  return defaults;
}

function persistSettings(state: SettingsState) {
  // Exclude hfToken from localStorage persistence (server-side only)
  const { hfToken, ...persistedState } = state;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(persistedState));
}

export const fetchHFTokenStatus = createAsyncThunk(
  "settings/fetchHFTokenStatus",
  async (_, { rejectWithValue }) => {
    try {
      return await settingsApi.getHFToken();
    } catch {
      return rejectWithValue("Failed to fetch token status");
    }
  }
);

export const deleteHFToken = createAsyncThunk(
  "settings/deleteHFToken",
  async (_, { rejectWithValue }) => {
    try {
      await settingsApi.deleteHFToken();
    } catch {
      return rejectWithValue("Failed to delete token");
    }
  }
);

const initialState: SettingsState = loadSettings();

const settingsSlice = createSlice({
  name: "settings",
  initialState,
  reducers: {
    setDefaultInferenceMode(state, action: PayloadAction<"offline" | "online">) {
      state.defaultInferenceMode = action.payload;
      persistSettings(state);
    },
    setInferenceModePicked(state, action: PayloadAction<boolean>) {
      state.inferenceModePicked = action.payload;
      persistSettings(state);
    },
    setLanguage(state, action: PayloadAction<string>) {
      state.language = action.payload;
      persistSettings(state);
    },
    setNotificationsEnabled(state, action: PayloadAction<boolean>) {
      state.notificationsEnabled = action.payload;
      persistSettings(state);
    },
    setHFTokenStatus(
      state,
      action: PayloadAction<{ isSet: boolean; maskedToken: string | null }>
    ) {
      state.hfToken.isSet = action.payload.isSet;
      state.hfToken.maskedToken = action.payload.maskedToken;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchHFTokenStatus.pending, (state) => {
        state.hfToken.loading = true;
        state.hfToken.error = null;
      })
      .addCase(fetchHFTokenStatus.fulfilled, (state, action) => {
        state.hfToken.loading = false;
        state.hfToken.isSet = action.payload.is_set;
        state.hfToken.maskedToken = action.payload.masked_token;
      })
      .addCase(fetchHFTokenStatus.rejected, (state, action) => {
        state.hfToken.loading = false;
        state.hfToken.error = action.payload as string;
      })
      .addCase(deleteHFToken.pending, (state) => {
        state.hfToken.loading = true;
      })
      .addCase(deleteHFToken.fulfilled, (state) => {
        state.hfToken.loading = false;
        state.hfToken.isSet = false;
        state.hfToken.maskedToken = null;
      })
      .addCase(deleteHFToken.rejected, (state, action) => {
        state.hfToken.loading = false;
        state.hfToken.error = action.payload as string;
      });
  },
});

export const {
  setDefaultInferenceMode,
  setInferenceModePicked,
  setLanguage,
  setNotificationsEnabled,
  setHFTokenStatus,
} = settingsSlice.actions;
export default settingsSlice.reducer;
