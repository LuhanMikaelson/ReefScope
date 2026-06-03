/**
 * Custom render that wraps components with Redux Provider + MUI theme
 * for integration-level component tests.
 * Testing components that need the full Redux store and MUI theme context to render correctly
 */
import { type ReactElement } from "react";
import { render, type RenderOptions } from "@testing-library/react";
import { Provider } from "react-redux";
import { configureStore } from "@reduxjs/toolkit";
import { ThemeProvider, createTheme } from "@mui/material/styles";
import authReducer from "../store/slices/authSlice";
import projectReducer from "../store/slices/projectSlice";
import analysisReducer from "../store/slices/analysisSlice";
import reportReducer from "../store/slices/reportSlice";
import settingsReducer from "../store/slices/settingsSlice";
import uiReducer from "../store/slices/uiSlice";
import inferenceReducer from "../store/slices/inferenceSlice";


const theme = createTheme();

interface ExtendedRenderOptions extends Omit<RenderOptions, "wrapper"> {
  preloadedState?: Record<string, unknown>;
}

export function renderWithProviders(
  ui: ReactElement,
  { preloadedState = {}, ...renderOptions }: ExtendedRenderOptions = {}
) {
  const store = configureStore({
    reducer: {
      analysis: analysisReducer,
      auth: authReducer,
      inference: inferenceReducer,
      projects: projectReducer,
      reports: reportReducer,
      settings: settingsReducer,
      ui: uiReducer,
    }, // Creates a brand new store for every single test call.
    preloadedState,
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware({ serializableCheck: false }),
  });

  function Wrapper({ children }: { children: React.ReactNode }) {
    return (
      <Provider store={store}>
        <ThemeProvider theme={theme}>{children}</ThemeProvider>
      </Provider>
    );
  }

  return { store, ...render(ui, { wrapper: Wrapper, ...renderOptions }) };
}
