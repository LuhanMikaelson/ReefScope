import { useState } from "react";
import Box from "@mui/material/Box";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import TextField from "@mui/material/TextField";
import Button from "@mui/material/Button";
import Typography from "@mui/material/Typography";
import Alert from "@mui/material/Alert";
import CircularProgress from "@mui/material/CircularProgress";
import Link from "@mui/material/Link";
import MenuItem from "@mui/material/MenuItem";
// import WaterIcon from "@mui/icons-material/Water";
import { useDispatch, useSelector } from "react-redux";
import { useNavigate, Link as RouterLink } from "react-router-dom";
import type { AppDispatch, RootState } from "../store";
import { registerUser, clearError } from "../store/slices/authSlice";

const SECURITY_QUESTIONS = [
  "What is the name of your first pet?",
  "What city were you born in?",
  "What is your mother's maiden name?",
  "What was the name of your first school?",
  "What is your favorite movie?",
  "What is the name of your best childhood friend?",
];

export default function RegisterPage() {
  const dispatch = useDispatch<AppDispatch>();
  const navigate = useNavigate();
  const { loading, error } = useSelector((state: RootState) => state.auth);

  const [form, setForm] = useState({
    username: "",
    email: "",
    password: "",
    confirmPassword: "",
    security_question: "",
    security_answer: "",
  });
  const [localError, setLocalError] = useState("");

  const update = (field: string) => (e: React.ChangeEvent<HTMLInputElement>) => {
    setForm((prev) => ({ ...prev, [field]: e.target.value }));
    setLocalError("");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    dispatch(clearError());

    if (form.password !== form.confirmPassword) {
      setLocalError("Passwords do not match");
      return;
    }
    if (form.password.length < 6) {
      setLocalError("Password must be at least 6 characters");
      return; 
    }

    const result = await dispatch(
      registerUser({
        username: form.username,
        email: form.email,
        password: form.password,
        security_question: form.security_question,
        security_answer: form.security_answer,
      })
    );

    if (registerUser.fulfilled.match(result)) {
      navigate("/");
    }
  };

  const displayError = localError || error;

  return (
    <Box
      sx={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "right",
        bgcolor: "background.default",
        backgroundImage: "url('/images/LoginPageBG.jpg')",
        backgroundSize: "cover",
        backgroundPosition: "center",
      }}
    >
      <Card sx={{ width: 450, maxWidth: "90vw", marginRight: { xs: 2, md: 20 }, borderRadius: 3,}}>
        <CardContent sx={{ p: 4 }}>
          <Box sx={{ textAlign: "center", mb: 3 }}>
            {/* <WaterIcon sx={{ fontSize: 48, color: "primary.main", mb: 1 }} /> */}
            <Typography variant="h5" fontWeight={600}>
              Create Account
            </Typography>
          </Box>

          {displayError && (
            <Alert severity="error" sx={{ mb: 2 }}>
              {displayError}
            </Alert>
          )}

          <Box component="form" onSubmit={handleSubmit}>
            <TextField
              label="Username"
              fullWidth
              margin="dense"
              value={form.username}
              onChange={update("username")}
              autoFocus
              required
              inputProps={{ minLength: 3 }}
            />
            <TextField
              label="Email"
              type="email"
              fullWidth
              margin="dense"
              value={form.email}
              onChange={update("email")}
              required
            />
            <TextField
              label="Password"
              type="password"
              fullWidth
              margin="dense"
              value={form.password}
              onChange={update("password")}
              required
              inputProps={{ minLength: 6 }}
            />
            <TextField
              label="Confirm Password"
              type="password"
              fullWidth
              margin="dense"
              value={form.confirmPassword}
              onChange={update("confirmPassword")}
              required
              error={
                !!form.confirmPassword &&
                form.password !== form.confirmPassword
              }
              helperText={
                form.confirmPassword && form.password !== form.confirmPassword
                  ? "Passwords don't match"
                  : ""
              }
            />
            <TextField
              label="Security Question"
              select
              fullWidth
              margin="dense"
              value={form.security_question}
              onChange={update("security_question")}
              required
            >
              {SECURITY_QUESTIONS.map((q) => (
                <MenuItem key={q} value={q}>
                  {q}
                </MenuItem>
              ))}
            </TextField>
            <TextField
              label="Security Answer"
              fullWidth
              margin="dense"
              value={form.security_answer}
              onChange={update("security_answer")}
              required
              helperText="Used for account recovery if you forget your password"
            />
            <Button
              type="submit"
              variant="contained"
              fullWidth
              size="large"
              disabled={loading}
              sx={{ mt: 2, mb: 2 }}
            >
              {loading ? (
                <CircularProgress size={24} color="inherit" />
              ) : (
                "Create Account"
              )}
            </Button>
          </Box>

          <Box sx={{ textAlign: "center" }}>
            <Typography variant="body2">
              Already have an account?{" "}
              <Link component={RouterLink} to="/login">
                Sign in
              </Link>
            </Typography>
          </Box>
        </CardContent>
      </Card>
    </Box>
  );
}
