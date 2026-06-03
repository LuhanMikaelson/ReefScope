import { BrowserRouter, Routes, Route } from "react-router-dom"; //to sync the URL with the UI.
import AppShell from "./components/layout/AppShell"; // wrapper for authenticated pages
import ProtectedRoute from "./components/auth/ProtectedRoute"; // to check if the user is authenticated before allowing access to the routes nested inside it
import ProjectsPage from "./pages/ProjectsPage";
import ProjectDetailPage from "./pages/ProjectDetailPage";
import ProfilePage from "./pages/ProfilePage";
import FAQPage from "./pages/FAQPage";
import LoginPage from "./pages/LoginPage"; // from phase 3
import RegisterPage from "./pages/RegisterPage"; // from phase 3
import RecoverPage from "./pages/RecoverPage"; // from phase 3

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        {/* Public auth routes */}
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/recover" element={<RecoverPage />} />

        {/* Protected routes */}
        <Route element={<ProtectedRoute />}>
          <Route element={<AppShell />}>
            <Route path="/" element={<ProjectsPage />} />
            <Route path="/projects" element={<ProjectsPage />} />
            <Route path="/projects/:projectId" element={<ProjectDetailPage />} />
            <Route path="/profile" element={<ProfilePage />} />
            <Route path="/faq" element={<FAQPage />} />
          </Route>
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
