import { createAsyncThunk, createSlice } from "@reduxjs/toolkit";
import type { RootState } from "..";
import * as notificationsApi from "../../api/notificationsApi";
import type { NotificationItem } from "../../api/notificationsApi";

interface NotificationsState {
  items: NotificationItem[];
  loading: boolean;
}

const initialState: NotificationsState = {
  items: [],
  loading: false,
};

export const fetchNotifications = createAsyncThunk(
  "notifications/fetch",
  async () => notificationsApi.fetchNotifications()
);

export const markRead = createAsyncThunk(
  "notifications/markRead",
  async (id: string) => notificationsApi.markNotificationRead(id)
);

export const markAllRead = createAsyncThunk(
  "notifications/markAllRead",
  async () => {
    await notificationsApi.markAllNotificationsRead();
  }
);

export const clearAll = createAsyncThunk(
  "notifications/clearAll",
  async () => {
    await notificationsApi.clearAllNotifications();
  }
);

const notificationsSlice = createSlice({
  name: "notifications",
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchNotifications.pending, (state) => {
        state.loading = true;
      })
      .addCase(fetchNotifications.fulfilled, (state, action) => {
        state.loading = false;
        state.items = action.payload;
      })
      .addCase(fetchNotifications.rejected, (state) => {
        state.loading = false;
      })
      .addCase(markRead.fulfilled, (state, action) => {
        const idx = state.items.findIndex((n) => n.id === action.payload.id);
        if (idx !== -1) state.items[idx] = action.payload;
      })
      .addCase(markAllRead.fulfilled, (state) => {
        state.items = state.items.map((n) => ({ ...n, is_read: true }));
      })
      .addCase(clearAll.fulfilled, (state) => {
        state.items = [];
      });
  },
});

export const selectUnreadCount = (state: RootState) =>
  state.notifications.items.filter((n) => !n.is_read).length;

export default notificationsSlice.reducer;
