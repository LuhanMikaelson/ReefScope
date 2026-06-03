import { useState } from "react";
import {
    Dialog,
    DialogTitle,
    DialogContent,
    DialogActions,
    Button,
    TextField,
    IconButton,
    InputAdornment,
    Typography,
    Box,
    Alert,
    CircularProgress,
} from "@mui/material";
import { Visibility, VisibilityOff, Close as CloseIcon } from "@mui/icons-material";
import { useDispatch } from "react-redux";
import type { AppDispatch } from "../../store";
import { setHFTokenStatus } from "../../store/slices/settingsSlice";
import { saveHFToken } from "../../api/settingsApi";

interface Props {
    open: boolean;
    onClose: () => void;
    mode: "tutorial" | "input";
    onSwitchToInput?: () => void;
    onTokenSaved?: () => void;
}

const TUTORIAL_STEPS = [
    {
        title: "Go to HuggingFace",
        instruction: "Open your browser and navigate to huggingface.co. Make sure you are logged in to your account.",
        image: "/images/HfAccessTokenStep1.jpg",
    },
    {
        title: "Open Your Profile Menu",
        instruction: "Click on your profile picture or avatar in the top-right corner of the page to open the dropdown menu.",
        image: "/images/HfAccessTokenStep2.jpg",
    },
    {
        title: "Go to Settings",
        instruction: "From the dropdown menu, click on 'Settings' to open your account settings page.",
        image: "/images/HfAccessTokenStep3.jpg",
    },
    {
        title: "Navigate to Access Tokens",
        instruction: "In the left sidebar of the Settings page, click on 'Access Tokens' to manage your API tokens.",
        image: "/images/HfAccessTokenStep4.jpg",
    },
    {
        title: "Create or Copy Your Token",
        instruction: "Click 'New token' to create a token (select 'Read' role), or copy an existing token. Then paste it into our app using the 'Set Token' button below.",
        image: "../public/images/HfAccessTokenStep5.jpg", // Add here
    },
];

export function HFTokenDialog({
    open,
    onClose,
    mode,
    onSwitchToInput,
    onTokenSaved,
}: Props) {
    const dispatch = useDispatch<AppDispatch>();

    // Tutorial state
    const [currentStep, setCurrentStep] = useState(0);

    // Input mode state
    const [showToken, setShowToken] = useState(false);
    const [tokenInput, setTokenInput] = useState("");
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");

    const handleNextStep = () => {
        if (currentStep < TUTORIAL_STEPS.length - 1) {
        setCurrentStep(currentStep + 1);
        }
    };

    const handleBackStep = () => {
        if (currentStep > 0) {
        setCurrentStep(currentStep - 1);
        }
    };

    const handleClose = () => {
        setCurrentStep(0);
        onClose();
    };

    const handleSetTokenAndSwitch = () => {
        if (onSwitchToInput) {
            onSwitchToInput();
        } else {
            onClose();
        }
    };

    const handleSaveToken = async () => {
        setError("");
        if (!tokenInput.trim()) {
        setError("Token cannot be empty");
        return;
        }

        setSaving(true);
        try {
        await saveHFToken(tokenInput);
        const last4 = tokenInput.slice(-4);
        dispatch(
            setHFTokenStatus({
            isSet: true,
            maskedToken: `hf_****${last4}`,
            })
        );
        setTokenInput("");
        if (onTokenSaved) {
            onTokenSaved();
        } else {
            onClose();
        }
        } catch (err: any) {
        setError(err.response?.data?.detail || "Failed to save token.");
        } finally {
        setSaving(false);
        }
    };

    // Tutorial mode content
    if (mode === "tutorial") {
        const step = TUTORIAL_STEPS[currentStep];

        return (
        <Dialog open={open} onClose={handleClose} maxWidth="md" fullWidth>
            <DialogTitle sx={{ display: "flex", alignItems: "center" }}>
                <Box sx={{ flex: 1 }}>How to Get Your HuggingFace Token</Box>
                <IconButton onClick={handleClose} size="small" aria-label="close">
                    <CloseIcon fontSize="small" />
                </IconButton>
            </DialogTitle>
            <DialogContent>
            <Box sx={{ py: 2 }}>
                {/* Step badge and title */}
                <Box sx={{ display: "flex", alignItems: "center", mb: 2 }}>
                <Box
                    sx={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    width: 32,
                    height: 32,
                    borderRadius: "50%",
                    backgroundColor: "primary.main",
                    color: "white",
                    fontWeight: "bold",
                    mr: 2,
                    }}
                >
                    {currentStep + 1}
                </Box>
                <Typography variant="h6" sx={{ fontWeight: "bold" }}>
                    {step.title}
                </Typography>
                </Box>

                {/* Instruction text */}
                <Typography sx={{ mb: 3, color: "text.secondary" }}>
                {step.instruction}
                </Typography>

                {/* Placeholder image */}
                <Box
                component="img"
                src={step.image}
                alt={`Step ${currentStep + 1}: ${step.title}`}
                sx={{
                    width: "80%",
                    height:"370px",
                    borderRadius: 1,
                    border: "1px solid #ccc",
                    marginTop: 1,
                    marginX: "auto",
                    display: "block",
                }}
                />

                {/* Dot navigation */}
                <Box sx={{ display: "flex", justifyContent: "center", gap: 1, mt: 3 }}>
                {TUTORIAL_STEPS.map((_, idx) => (
                    <Box
                    key={idx}
                    onClick={() => setCurrentStep(idx)}
                    sx={{
                        width: 10,
                        height: 10,
                        borderRadius: "50%",
                        backgroundColor:
                        idx === currentStep ? "primary.main" : "#ddd",
                        cursor: "pointer",
                        transition: "all 0.2s",
                        "&:hover": {
                        opacity: 0.8,
                        },
                    }}
                    />
                ))}
                </Box>
            </Box>
            </DialogContent>
            <DialogActions>
            <Button onClick={handleClose}>Close</Button>
            <Button
                onClick={handleBackStep}
                disabled={currentStep === 0}
                variant="outlined"
            >
                Back
            </Button>
            {currentStep === TUTORIAL_STEPS.length - 1 ? (
                <Button
                onClick={handleSetTokenAndSwitch}
                variant="contained"
                color="primary"
                >
                Set Token →
                </Button>
            ) : (
                <Button
                onClick={handleNextStep}
                variant="contained"
                color="primary"
                >
                Next
                </Button>
            )}
            </DialogActions>
        </Dialog>
        );
    }

    // Input mode content
    return (
        <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
        <DialogTitle>Set HuggingFace Token</DialogTitle>
        <DialogContent>
            <Box sx={{ py: 2 }}>
            <Typography sx={{ mb: 3, color: "text.secondary" }}>
                Your token is stored securely on the server and used to access
                HuggingFace models.
            </Typography>

            {error && (
                <Alert severity="error" sx={{ mb: 2 }}>
                {error}
                </Alert>
            )}

            <TextField
                label="Access Token"
                type={showToken ? "text" : "password"}
                value={tokenInput}
                onChange={(e) => setTokenInput(e.target.value)}
                fullWidth
                placeholder="hf_..."
                InputProps={{
                endAdornment: (
                    <InputAdornment position="end">
                    <IconButton
                        onClick={() => setShowToken(!showToken)}
                        edge="end"
                        aria-label="toggle token visibility"
                    >
                        {showToken ? <VisibilityOff /> : <Visibility />}
                    </IconButton>
                    </InputAdornment>
                ),
                }}
            />
            </Box>
        </DialogContent>
        <DialogActions>
            <Button onClick={onClose}>Cancel</Button>
            <Button
            onClick={handleSaveToken}
            variant="contained"
            color="primary"
            fullWidth
            disabled={saving}
            sx={{ position: "relative" }}
            >
            {saving ? (
                <CircularProgress size={24} sx={{ color: "white" }} />
            ) : (
                "Save Token"
            )}
            </Button>
        </DialogActions>
        </Dialog>
    );
}
