// this file's purpose is to wrap around the pages that require user to login first 

import { Navigate, Outlet } from "react-router-dom";
import { useSelector } from "react-redux";
import Box from "@mui/material/Box";
import CircularProgress from "@mui/material/CircularProgress";
import type { RootState } from "../../store";

// function below checks if the user has alreade loged in, whether an auth action is already in progress,
// and whether the app has done it's initial auth check.
export default function ProtectedRoute() {
  const { isAuthenticated, loading, initialized } = useSelector(
    (state: RootState) => state.auth
  );
  // Logic: If the app hasn't finished its initial auth check yet, 
  // OR if an auth operation is currently running 
  // — show a full-screen centered spinner and nothing else.
  if (!initialized || loading) {
    return (
      <Box
        sx={{
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <CircularProgress />
      </Box>
    );
  }

  // Logic: If auth is fully initialized and the user is definitively not logged in, 
  // redirect them to the login page.
  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  // the user gets to be directed to whatever page they want
  return <Outlet />;
}
