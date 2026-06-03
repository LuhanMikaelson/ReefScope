import { useMemo, type ReactNode } from "react";
import { ThemeProvider as MuiThemeProvider, createTheme } from "@mui/material/styles";
import CssBaseline from "@mui/material/CssBaseline";
import { figmaColors } from "../../theme";

interface Props {
  children: ReactNode;
}

export default function ThemeProvider({ children }: Props) {
  const theme = useMemo(
    () =>
      createTheme({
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
          h4: { fontWeight: 600, color: figmaColors.navyText },
          h5: { fontWeight: 600, color: figmaColors.navyText },
          h6: { fontWeight: 600, color: figmaColors.navyText },
        },
        shape: { borderRadius: 8 },
        components: {
          MuiButton: {
            styleOverrides: {
              root: { textTransform: "none", fontWeight: 500 },
              contained: {
                backgroundColor: figmaColors.primaryButton,
                "&:hover": { backgroundColor: "#0e2440" },
              },
            },
          },
          MuiPaper: {
            styleOverrides: {
              root: { backgroundImage: "none" },
            },
          },
          MuiAppBar: {
            styleOverrides: {
              root: {
                backgroundColor: figmaColors.header,
                color: figmaColors.navyText,
              },
            },
          },
        },
      }),
    []
  );

  return (
    <MuiThemeProvider theme={theme}>
      <CssBaseline />
      {children}
    </MuiThemeProvider>
  );
}
