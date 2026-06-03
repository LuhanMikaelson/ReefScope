import { configureStore } from "@reduxjs/toolkit";
import analysisReducer from "./slices/analysisSlice";
import authReducer from "./slices/authSlice";
import inferenceReducer from "./slices/inferenceSlice";
import notificationsReducer from "./slices/notificationsSlice";
import projectReducer from "./slices/projectSlice";
import reportReducer from "./slices/reportSlice";
import settingsReducer from "./slices/settingsSlice";
import uiReducer from "./slices/uiSlice";

//Creates and exports the single Redux store for the entire app
export const store = configureStore({
  reducer: {
    analysis: analysisReducer,
    auth: authReducer,
    inference: inferenceReducer,
    notifications: notificationsReducer,
    projects: projectReducer,
    reports: reportReducer,
    settings: settingsReducer,
    ui: uiReducer,
    //the root reducer map. Each key here becomes a named "branch" of global state, and each value is the reducer that manages that branch.
  },
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware({
      serializableCheck: false, //disables the warning that fires when non-serializable values (like Date objects, class instances, or File objects) are stored in state.
    }),
});

export type RootState = ReturnType<typeof store.getState>; //Derives and exports the TypeScript type of the entire state tree automatically.
export type AppDispatch = typeof store.dispatch;
