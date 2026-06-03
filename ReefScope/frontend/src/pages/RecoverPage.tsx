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
import WaterIcon from "@mui/icons-material/Water";
import { Link as RouterLink, useNavigate } from "react-router-dom";
import * as authApi from "../api/authApi";

export default function RecoverPage() {
  const navigate = useNavigate();
  const [step, setStep] = useState<1 | 2>(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);

  const [username, setUsername] = useState("");
  const [securityQuestion, setSecurityQuestion] = useState("");
  const [securityAnswer, setSecurityAnswer] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const handleFetchQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await authApi.getSecurityQuestion(username);
      setSecurityQuestion(res.security_question);
      setStep(2);
    } catch {
      setError("User not found");
    } finally {
      setLoading(false);
    }
  };

  const handleRecover = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (newPassword !== confirmPassword) {
      setError("Passwords do not match");
      return;
    }
    if (newPassword.length < 6) {
      setError("Password must be at least 6 characters");
      return;
    }

    setLoading(true);
    try {
      await authApi.recoverPassword({
        username,
        security_answer: securityAnswer,
        new_password: newPassword,
      });
      setSuccess(true);
      setTimeout(() => navigate("/login"), 2000);
    } catch {
      setError("Incorrect security answer");
    } finally {
      setLoading(false);
    }
  };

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
      <Card sx={{ width: 420, maxWidth: "90vw", borderRadius: 3, marginRight: { xs: 2, md: 20 }}}>
        <CardContent sx={{ p: 4 }}>
          <Box sx={{ textAlign: "center", mb: 3 }}>
            {/* <WaterIcon sx={{ fontSize: 48, color: "primary.main", mb: 1 }} /> */}
            <Typography variant="h5" fontWeight={600}>
              Recover Password
            </Typography>
          </Box>

          {error && (
            <Alert severity="error" sx={{ mb: 2 }}>
              {error}
            </Alert>
          )}
          {success && (
            <Alert severity="success" sx={{ mb: 2 }}>
              Password updated! Redirecting to login...
            </Alert>
          )}

          {step === 1 && (
            <Box component="form" onSubmit={handleFetchQuestion}>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                Enter your username to retrieve your security question.
              </Typography>
              <TextField
                label="Username"
                fullWidth
                margin="normal"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                autoFocus
                required
              />
              <Button
                type="submit"
                variant="contained"
                fullWidth
                size="large"
                disabled={loading || !username}
                sx={{ mt: 2, mb: 2 }}
              >
                {loading ? <CircularProgress size={24} color="inherit" /> : "Continue"}
              </Button>
            </Box>
          )}

          {step === 2 && !success && (
            <Box component="form" onSubmit={handleRecover}>
              <Alert severity="info" sx={{ mb: 2 }}>
                {securityQuestion}
              </Alert>
              <TextField
                label="Security Answer"
                fullWidth
                margin="dense"
                value={securityAnswer}
                onChange={(e) => setSecurityAnswer(e.target.value)}
                autoFocus
                required
              />
              <TextField
                label="New Password"
                type="password"
                fullWidth
                margin="dense"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
                inputProps={{ minLength: 6 }}
              />
              <TextField
                label="Confirm New Password"
                type="password"
                fullWidth
                margin="dense"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
                error={!!confirmPassword && newPassword !== confirmPassword}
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
                  "Reset Password"
                )}
              </Button>
            </Box>
          )}

          <Box sx={{ textAlign: "center" }}>
            <Link component={RouterLink} to="/login">
              Back to Sign In
            </Link>
          </Box>
        </CardContent>
      </Card>
    </Box>
  );
}
