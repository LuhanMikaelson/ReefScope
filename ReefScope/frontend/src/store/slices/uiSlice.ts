import { createSlice, type PayloadAction } from "@reduxjs/toolkit"; // generates a slice , type: erased at runtime, 

interface SnackbarState {
  open: boolean; //visibility of the snackbar
  message: string; //the text displayed inside the snackbar
  severity: "success" | "error" | "warning" | "info"; //controls the color and icon of the snackbar.
}

//a container for all UI-related global state. 
// only the snackbar is here
interface UiState {
  snackbar: SnackbarState;
}


//what the UI state looks like when the app first loads
const initialState: UiState = {
  snackbar: {
    open: false, //snackbar starts hidden
    message: "", //no message yet
    severity: "info", //neutral default color
  },
};

const uiSlice = createSlice({
  name: "ui", //Every action this slice creates will be prefixed with "ui/"
  initialState, //Passes the initial state object
  reducers: { 
    showSnackbar(
      state,
      action: PayloadAction<{ message: string; severity?: SnackbarState["severity"] }>
    ) {
      state.snackbar = {
        open: true,
        message: action.payload.message,
        severity: action.payload.severity || "info",
      };
    },
    hideSnackbar(state) {
      state.snackbar.open = false; //hides the snackbar. 
    }, 
  }, //An object where each key becomes both a reducer function and an action creator.
});

export const { showSnackbar, hideSnackbar } = uiSlice.actions;
export default uiSlice.reducer;
