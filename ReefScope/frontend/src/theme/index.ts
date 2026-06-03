import { createTheme } from "@mui/material/styles";

// Figma design color constants
// Instead of hardcoding hex values scattered throughout the app, every color is named and sourced from here 
export const figmaColors = {
  header: "#4EDCD0",
  pageBackground: "#E8FAF8",
  cardBackground: "#FFFFFF",
  primaryButton: "#1B3A5C",
  navyText: "#1B3A5C",
  statusCompleted: "#4CAF50",
  statusProcessing: "#FF9800",
  statusNotProcessed: "#F44336",
  tealLight: "#4ebaaa",
  tealDark: "#005b4f",
};

const theme = createTheme({
  palette: {
    mode: "light",
    primary: {
      main: figmaColors.primaryButton,
      light: "#3d6a8e",
      dark: "#0e2440",
    },
    secondary: {
      main: figmaColors.header,
      light: figmaColors.tealLight,
      dark: figmaColors.tealDark,
    },
    background: {
      default: figmaColors.pageBackground,
      paper: figmaColors.cardBackground,
    },
  },
  typography: {
    fontFamily: '"Inter", "Roboto", "Helvetica", "Arial", sans-serif',
    h4: {
      fontWeight: 600,
      color: figmaColors.navyText,
    },
    h5: {
      fontWeight: 600,
      color: figmaColors.navyText,
    },
    h6: {
      fontWeight: 600,
      color: figmaColors.navyText,
    },
  },
  shape: {
    borderRadius: 8,
  },
  components: {
    MuiButton: {
      styleOverrides: {
        root: {
          textTransform: "none",
          fontWeight: 500,
        },
        contained: {
          backgroundColor: figmaColors.primaryButton,
          "&:hover": {
            backgroundColor: "#0e2440",
          },
        },
      },
    },
    MuiPaper: { 
      styleOverrides: {
        root: {
          backgroundImage: "none",
        },
      },
    }, //removes the subtle gradient MUI adds by default
    MuiAppBar: {
      styleOverrides: {
        root: {
          backgroundColor: figmaColors.header,
          color: figmaColors.navyText,
        },
      },
    }, //forces the top navigation bar to use the teal header color with navy text
  },
});

export default theme;
