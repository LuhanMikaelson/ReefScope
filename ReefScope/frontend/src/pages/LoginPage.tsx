import { useState } from "react";
import Box from "@mui/material/Box";
import TextField from "@mui/material/TextField";
import Button from "@mui/material/Button";
import Typography from "@mui/material/Typography";
import Alert from "@mui/material/Alert";
import CircularProgress from "@mui/material/CircularProgress";
import Link from "@mui/material/Link";
import Divider from "@mui/material/Divider";
import InputAdornment from "@mui/material/InputAdornment";
import IconButton from "@mui/material/IconButton";
import Visibility from "@mui/icons-material/Visibility";
import VisibilityOff from "@mui/icons-material/VisibilityOff";
import GoogleIcon from "@mui/icons-material/Google";
import AppleIcon from "@mui/icons-material/Apple";
import Snackbar from "@mui/material/Snackbar";
import { useDispatch, useSelector } from "react-redux";
import { useNavigate, Link as RouterLink } from "react-router-dom";
import type { AppDispatch, RootState } from "../store";
import { loginUser, clearError } from "../store/slices/authSlice";

export default function LoginPage() {
  const dispatch = useDispatch<AppDispatch>();
  const navigate = useNavigate();
  const { loading, error } = useSelector((state: RootState) => state.auth);

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [socialSnackbar, setSocialSnackbar] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    dispatch(clearError());
    const result = await dispatch(loginUser({ username, password }));
    if (loginUser.fulfilled.match(result)) {
      navigate("/");
    }
  };

  return (
    <Box sx={{ display: "flex", minHeight: "100vh" }}>
      {/* Left: Ocean background -- (I'm keeping this in case we want to bring it back. Taniya)
      <Box
        sx={{
          flex: 1,
          display: { xs: "none", md: "block" },
          backgroundImage: "url('/images/reef-bg.jpg')",
          backgroundSize: "cover",
          backgroundPosition: "center",
        }}
      /> */}

      {/* Right: Login form */}
      <Box
        sx={{
          flex: 1,
          display: "flex",
          alignItems: "center",
          justifyContent: "right",
          background:
            "linear-gradient(180deg, #0a1628 0%, #0d2b4e 50%, #1a3a5c 100%)",
          position: "relative",
          backgroundImage: "url('/images/LoginPageBG.jpg')",
          backgroundSize: "cover",
          backgroundPosition: "center",
        }}
      >
        
        <Box
          sx={{
            width: 420,
            marginRight: { xs: 2, md: 20 },
            maxWidth: "90vw",
            p: 4,
            borderRadius: 3,
            background: "rgba(255, 255, 255, 0.1)",
            backdropFilter: "blur(20px)",
            border: "1px solid rgba(255, 255, 255, 0.2)",
          }}
        >
          {/* Header */}
          <Typography
            variant="h4"
            sx={{
              textAlign: "center",
              fontStyle: "italic",
              fontWeight: 700,
              color: "#FFFFFF",
              mb: 2,
            }}
          >
            ReefScope
          </Typography>
          <Typography
            variant="h5"
            sx={{ textAlign: "center", fontWeight: 600, color: "#fff", mb: 3 }}
          >
            Login
          </Typography>

          <Box component="form" onSubmit={handleSubmit}>
            {/* Username field */}
            <Typography variant="body2" sx={{ color: "#fff", fontWeight: 600, mb: 0.5 }}>
              Username
            </Typography>
            <TextField
              placeholder="Username"
              fullWidth
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoFocus
              required
              size="small"
              sx={{
                mb: 2,
                "& .MuiOutlinedInput-root": {
                  bgcolor: "rgba(255,255,255,0.9)",
                  borderRadius: 1,
                },
              }}
            />

            {/* Password field */}
            <Typography variant="body2" sx={{ color: "#fff", fontWeight: 600, mb: 0.5 }}>
              Password
            </Typography>
            <TextField
              placeholder="Password"
              type={showPassword ? "text" : "password"}
              fullWidth
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              size="small"
              slotProps={{
                input: {
                  endAdornment: (
                    <InputAdornment position="end">
                      <IconButton
                        size="small"
                        onClick={() => setShowPassword(!showPassword)}
                        edge="end"
                        aria-label="toggle password"
                      >
                        {showPassword ? <VisibilityOff /> : <Visibility />}
                      </IconButton>
                    </InputAdornment>
                  ),
                },
              }}
              sx={{
                mb: 3,
                "& .MuiOutlinedInput-root": {
                  bgcolor: "rgba(255,255,255,0.9)",
                  borderRadius: 1,
                },
              }}
            />

            {error && (
            <Alert severity="error" sx={{ mb: 2 }}>
              {error}
            </Alert>
          )}

            {/* Sign in button */}
            <Button
              type="submit"
              variant="contained"
              fullWidth
              size="large"
              disabled={loading || !username || !password}
              sx={{
                mb: 2,
                py: 1.2,
                borderRadius: 5,
                bgcolor: "#1B3A5C",
                "&:hover": { bgcolor: "#4e5392" },
              }}
            >
              {loading ? <CircularProgress size={24} color="inherit" /> : "Sign in"}
            </Button>
          </Box>

          {/* Register link */}
          <Typography variant="body2" sx={{ textAlign: "center", color: "#fff", mb: 2 }}>
            Don't have an account yet?{" "}
            <Link
              component={RouterLink}
              to="/register"
              sx={{ color: "#4EDCD0", fontWeight: 600 }}
            >
              Register for free
            </Link>
          </Typography>

          {/* Divider */}
          <Divider sx={{ color: "rgba(255,255,255,0.5)", mb: 2, "&::before, &::after": { borderColor: "rgba(255,255,255,0.3)" } }}>
            <Typography variant="body2" sx={{ color: "rgba(255,255,255,0.6)" }}>
              or continue with
            </Typography>
          </Divider>

          {/* Social login buttons */}
          <Box sx={{ display: "flex", gap: 2, mb: 2 }}>
            <Button
              variant="outlined"
              fullWidth
              onClick={() => setSocialSnackbar(true)}
              sx={{
                bgcolor: "#fff",
                color: "#333",
                borderColor: "#ddd",
                "&:hover": { bgcolor: "#f5f5f5", borderColor: "#ccc" },
                py: 1,
              }}
            >
              <GoogleIcon sx={{ color: "#4285F4" }} />
            </Button>
            <Button
              variant="outlined"
              fullWidth
              onClick={() => setSocialSnackbar(true)}
              sx={{
                bgcolor: "#fff",
                color: "#333",
                borderColor: "#ddd",
                "&:hover": { bgcolor: "#f5f5f5", borderColor: "#ccc" },
                py: 1,
              }}
            >
              <AppleIcon />
            </Button>
          </Box>

          {/* Forgot password */}
          <Typography variant="body2" sx={{ textAlign: "center" }}>
            <Link
              component={RouterLink}
              to="/recover"
              sx={{ color: "#4EDCD0", fontWeight: 600 }}
            >
              Forgot Password?
            </Link>
          </Typography>
        </Box>
      </Box>

      <Snackbar
        open={socialSnackbar}
        autoHideDuration={3000}
        onClose={() => setSocialSnackbar(false)}
        message="Coming Soon"
        anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
      />
    </Box>
  );
}
