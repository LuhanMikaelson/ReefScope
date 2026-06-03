import { useState, useEffect } from "react";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import Paper from "@mui/material/Paper";
import IconButton from "@mui/material/IconButton";
import TextField from "@mui/material/TextField";
import InputAdornment from "@mui/material/InputAdornment";
import KeyboardArrowDownIcon from "@mui/icons-material/KeyboardArrowDown";
import KeyboardArrowUpIcon from "@mui/icons-material/KeyboardArrowUp";
import SearchIcon from "@mui/icons-material/Search";
import CloseIcon from "@mui/icons-material/Close";

type FaqItem = {
  id: string;
  question: string;
  answer: string | string[];
};

type FaqSection = {
  id: string;
  title: string;
  items: FaqItem[];
};

const FAQ_SECTIONS: FaqSection[] = [
  {
    id: "getting-started",
    title: "Getting Started",
    items: [
      {
        id: "gs-1",
        question: "What is ReefScope?",
        answer:
          "ReefScope is a reef survey data management platform designed for marine researchers and conservationists. It allows you to organize reef survey projects, upload and manage underwater images and videos, run AI-powered analysis to identify coral health indicators, generate health reports, and track reef conditions over time.",
      },
      {
        id: "gs-2",
        question: "How do I create my first project?",
        answer: [
          "Log in to your ReefScope account.",
          "From the Projects page, click the + button in the top right.",
          "Fill in the project name, location (you can pin it on the map), date range, average pH, and average temperature.",
          "Click Create. Your new project will appear on the Projects page.",
          "You can now upload images, create subprojects, and start analyzing.",
        ],
      },
      {
        id: "gs-3",
        question: "What is the difference between a project and a subproject?",
        answer:
          "A project is a top-level survey container, typically representing a reef site or survey campaign. A subproject is a child of a project and represents a more specific survey area or time period within that site. Subprojects inherit location context from their parent and allow you to organize large surveys into smaller, manageable units.",
      },
      {
        id: "gs-4",
        question: "What devices and browsers are supported?",
        answer:
          "ReefScope works on any modern desktop browser including Chrome, Firefox, Edge, and Safari. We recommend Chrome for the best experience. Mobile browsers are supported for viewing data but image upload and analysis features work best on desktop.",
      },
    ],
  },
  {
    id: "managing-projects",
    title: "Managing Projects",
    items: [
      {
        id: "mp-1",
        question: "How do I edit a project's details?",
        answer: [
          "Open the project by clicking on it from the Projects page.",
          "In the Project Specification card, click the Edit button.",
          "Update the name, location, date range, pH, temperature, or health scoring settings.",
          "Click Save to apply your changes.",
        ],
      },
      {
        id: "mp-2",
        question: "How do I add a cover thumbnail to a project?",
        answer: [
          "Open the project detail page.",
          "In the Overview section, click the camera icon next to the Overview heading, or click the dashed placeholder image area.",
          "Select a JPEG or PNG image from your device.",
          "The thumbnail will update immediately.",
        ],
      },
      {
        id: "mp-3",
        question: "How do I delete a project?",
        answer:
          "Scroll to the Danger Zone section at the bottom of the project detail page and click Delete Project. You will be asked to confirm. Warning: deleting a project permanently removes all its subprojects, images, analysis results, and reports. This action cannot be undone.",
      },
      {
        id: "mp-4",
        question: "What does 'Apply to Samples' do?",
        answer:
          "If your project has a pH or temperature value set, the Apply to Samples button propagates those values to all individual sample images within the project. This is useful when all images in a survey share the same environmental conditions. You can optionally include subproject samples as well.",
      },
      {
        id: "mp-5",
        question: "What is health scoring and how do I enable it?",
        answer: [
          "Open the project and click the Edit button in the Project Specification section.",
          "Toggle the Health Scoring option on.",
          "Click Save.",
          "Once enabled, a Health tab will become available and analyzed images will receive a health score based on the detected ecological factors.",
        ],
      },
    ],
  },
  {
    id: "images",
    title: "Uploading & Managing Images",
    items: [
      {
        id: "img-1",
        question: "What image formats are supported?",
        answer:
          "ReefScope supports JPEG and PNG images. GIF, WebP, TIFF, and other formats are not currently supported. Each image must be under 50MB.",
      },
      {
        id: "img-2",
        question: "How do I upload images to a project?",
        answer: [
          "Open the project detail page and go to the Images tab.",
          "Click the + (Add) icon in the Samples section toolbar.",
          "An upload area will appear. Drag and drop your images into it, or click Select Files to browse.",
          "Supported files will be queued and uploaded automatically.",
          "A progress indicator will show while uploading. The panel closes automatically when all uploads complete.",
        ],
      },
      {
        id: "img-3",
        question: "How do I delete images?",
        answer: [
          "In the Samples table, check the checkbox next to each image you want to delete.",
          "A Delete button (trash icon) will appear in the toolbar.",
          "Click it and confirm the deletion.",
          "Deleted images and their analysis results are permanently removed.",
        ],
      },
      {
        id: "img-4",
        question: "What does the 'Processed' status mean?",
        answer:
          "Processed means the image has been through AI segmentation analysis and coral coverage data has been extracted. 'Not Processed' means the image has been uploaded but not yet analyzed. You can analyze images at any time using the Analyze button.",
      },
      {
        id: "img-5",
        question: "Can I view individual image details?",
        answer:
          "Yes. Click on any image row in the Samples table to open the Image Detail modal. This shows the full image, its metadata (filename, size, dimensions, upload date, pH, temperature), and its segmentation overlay if it has been analyzed.",
      },
    ],
  },
  {
    id: "analysis",
    title: "Analysis & Inference Modes",
    items: [
      {
        id: "ai-1",
        question: "What are inference modes?",
        answer:
          "ReefScope supports two inference modes for AI analysis: Offline mode runs the segmentation model locally on the server — no internet connection to external services is required and your data never leaves the system. Online mode uses the HuggingFace Inference API to run the model in the cloud, which requires a valid HuggingFace access token. Online mode does not require the model to be downloaded to the server.",
      },
      {
        id: "ai-2",
        question: "Which inference mode should I use?",
        answer:
          "Use Offline mode if your deployment environment has the model downloaded, if you are working with sensitive data that should not leave the server, or if you do not have a HuggingFace account. Use Online mode if the model has not been loaded on the server yet, or if you prefer cloud-based processing and have a HuggingFace access token available.",
      },
      {
        id: "ai-3",
        question: "Why can video analysis only be done in Offline mode?",
        answer:
          "Video analysis requires frame-by-frame processing, which involves large data volumes and sequential computation that are not well-suited to the stateless request model of cloud inference APIs. For this reason, video analysis is only available in Offline mode where the model runs directly on the server with full control over the processing pipeline.",
      },
      {
        id: "ai-4",
        question: "How do I switch between Online and Offline mode?",
        answer: [
          "Go to any project detail page.",
          "In the Samples section toolbar, find the Offline/Online toggle (computer and cloud icons).",
          "Click the cloud icon to switch to Online mode. If you have not set a HuggingFace token yet, the tutorial will open automatically.",
          "Click the computer icon to switch back to Offline mode at any time.",
        ],
      },
      {
        id: "ai-5",
        question: "How do I run analysis on my images?",
        answer: [
          "Go to the project detail page and open the Images tab.",
          "To analyze all images: click the microscope (Analyze All) icon in the Samples toolbar.",
          "To analyze specific images: check the checkboxes next to those images, then click Analyze Selected.",
          "The Batch Analysis dialog will open. Click Start Analysis.",
          "Progress is shown in real time. When complete, analyzed images will show as Processed.",
        ],
      },
      {
        id: "ai-6",
        question: "What does the AI model detect?",
        answer:
          "The segmentation model detects and classifies the following ecological factors in each image: Live Coral, Bleached Coral, Dead Coral, Algae, Crown of Thorns starfish (CoT), and Other Organisms. Each factor is reported as a percentage of the image area, which is then used to calculate the reef health score.",
      },
    ],
  },
  {
    id: "hf-token",
    title: "HuggingFace Token",
    items: [
      {
        id: "hf-1",
        question: "What is a HuggingFace token and why do I need it?",
        answer:
          "HuggingFace is an AI platform that hosts machine learning models. ReefScope uses a model hosted on HuggingFace for Online inference mode. To use Online mode, you need a HuggingFace account and a personal access token, which authorizes ReefScope to call the model on your behalf. The token is stored securely on the server and is never exposed in the browser.",
      },
      {
        id: "hf-2",
        question: "How do I create a HuggingFace access token?",
        answer: [
          "Go to huggingface.co and log in to your account (or create a free account).",
          "Click your profile picture in the top-right corner and select Settings.",
          "In the left sidebar, click Access Tokens.",
          "Click New token.",
          "Give it a name (e.g. ReefScope), select the Read role, and click Create token.",
          "Copy the token — it starts with hf_ and will only be shown once.",
          "Paste it into ReefScope using the Set Token option in Settings or when prompted by the Online mode toggle.",
        ],
      },
      {
        id: "hf-3",
        question: "How do I add or update my HuggingFace token in ReefScope?",
        answer: [
          "Click the Settings (gear) icon in the top navigation bar.",
          "Find the HuggingFace Token row.",
          "If no token is set, click Set Token. The tutorial will guide you through getting a token, then prompt you to paste it in.",
          "If a token is already set, click Update to replace it.",
          "Enter your token in the input field and click Save Token.",
          "The token status will update to show the last 4 characters of your token.",
        ],
      },
      {
        id: "hf-4",
        question: "What happens if my HuggingFace token is invalid or expired?",
        answer:
          "If your token is invalid or has been revoked, Online mode analysis will fail with an authentication error. You will need to return to Settings, update your token with a valid one, and retry the analysis. You can create a new token at any time from your HuggingFace account settings.",
      },
    ],
  },
  {
    id: "health-scoring",
    title: "Health Scoring",
    items: [
      {
        id: "hs-1",
        question: "How is the reef health score calculated?",
        answer:
          "The health score is calculated from the ecological factors detected in each analyzed image. Each factor (Live Coral, Bleached Coral, Dead Coral, Algae, Crown of Thorns, Other Organisms) is multiplied by a configurable weight. Positive weights (e.g. Live Coral) increase the score; negative weights (e.g. Dead Coral, Algae) decrease it. The final score is a weighted sum clamped between 0 and 100.",
      },
      {
        id: "hs-2",
        question: "What do Good, Moderate, and Poor grades mean?",
        answer:
          "Images are graded based on their health score: Good (score ≥ 70) indicates a healthy reef with high live coral coverage and low stressors. Moderate (score 40–69) indicates a reef under some stress. Poor (score < 40) indicates significant degradation. The project overview shows a distribution of Good, Moderate, and Poor images as a donut chart.",
      },
      {
        id: "hs-3",
        question: "Can I customize the health scoring weights?",
        answer: [
          "Open the project detail page and go to the Health tab.",
          "Scroll to the Weight Configuration section and click to expand it.",
          "Adjust the sliders for each ecological factor.",
          "Click Save Weights to apply. The Score Preview updates in real time as you adjust.",
          "Click Reset to Defaults to restore the original weights.",
        ],
      },
    ],
  },
  {
    id: "reports",
    title: "Reports",
    items: [
      {
        id: "rp-1",
        question: "How do I generate a report?",
        answer: [
          "Open the project detail page.",
          "Click View Report in the Project Specification section, or go to the Reports tab.",
          "Click Generate Report.",
          "Select which images or subprojects to include.",
          "Click Generate. The report is created and saved to the project.",
        ],
      },
      {
        id: "rp-2",
        question: "What does a report contain?",
        answer:
          "A report includes a summary of the project metadata (location, date range, environmental conditions), the overall reef health grade and mean score, a breakdown of ecological factor coverage across all analyzed images, individual image health scores, and any notes or observations. Reports are associated with the project and can be viewed at any time.",
      },
      {
        id: "rp-3",
        question: "How do I export a report?",
        answer: [
          "Open the Reports tab on the project detail page.",
          "Find the report you want to export.",
          "Click the Export menu on the report.",
          "Choose your preferred format (PDF or CSV).",
          "The file will download to your device.",
        ],
      },
    ],
  },
  {
    id: "import-export",
    title: "Import & Export",
    items: [
      {
        id: "ie-1",
        question: "How do I export a project?",
        answer: [
          "Open the project detail page.",
          "Click the Export button (found in the project toolbar or via the export icon).",
          "Choose what to include: images, analysis results, reports.",
          "Click Export. A ZIP file will be generated and downloaded to your device.",
          "The ZIP contains all project data in a structured format that can be re-imported later.",
        ],
      },
      {
        id: "ie-2",
        question: "What is included in a project export?",
        answer:
          "A project export ZIP contains: the project metadata (name, location, settings), all uploaded images, segmentation results for analyzed images, generated reports, and subproject data if applicable. The format is designed to be re-imported into ReefScope without data loss.",
      },
      {
        id: "ie-3",
        question: "How do I import a project?",
        answer: [
          "From the Projects page, click the Import button.",
          "Select the ReefScope ZIP file you previously exported.",
          "ReefScope will validate the file and show a preview of what will be imported.",
          "Click Confirm Import to proceed.",
          "The project and all its data will be restored and appear in your Projects list.",
        ],
      },
      {
        id: "ie-4",
        question: "Will importing overwrite my existing data?",
        answer:
          "No. Importing a project always creates a new project entry — it does not overwrite or merge with any existing project. If you import the same export twice, you will have two separate copies of the project.",
      },
    ],
  },
  {
    id: "account",
    title: "Account & Settings",
    items: [
      {
        id: "ac-1",
        question: "How do I change my password?",
        answer: [
          "Click the Settings (gear) icon in the top bar.",
          "Click Change Password.",
          "You will be taken to your Profile page.",
          "Enter your current password, then your new password twice.",
          "Click Save to update.",
        ],
      },
      {
        id: "ac-2",
        question: "How do I change the application language?",
        answer: [
          "Click the Settings (gear) icon in the top bar.",
          "Find the Language selector.",
          "Choose your preferred language from the dropdown (English, Spanish, French).",
          "The setting is saved automatically.",
        ],
      },
      {
        id: "ac-3",
        question: "What do the notification settings control?",
        answer:
          "The notifications toggle in Settings controls whether you receive in-app notifications for events such as analysis completion, batch job results, and system messages. Turning notifications off means these alerts will not appear during your session.",
      },
    ],
  },
];

export default function FAQPage() {
  const [openId, setOpenId] = useState<string | null>(null);
  const [activeSection, setActiveSection] = useState<string>(FAQ_SECTIONS[0].id);
  const [searchQuery, setSearchQuery] = useState("");

  const handleToggle = (id: string) => {
    setOpenId((prev) => (prev === id ? null : id));
  };

  const scrollToSection = (sectionId: string) => {
    const element = document.getElementById(sectionId);
    if (!element) return;
    const TOP_OFFSET = 88;
    const elementTop = element.getBoundingClientRect().top + window.scrollY;
    window.scrollTo({ top: elementTop - TOP_OFFSET, behavior: "smooth" });
  };

  // Collapse all questions when search is cleared
  useEffect(() => {
    if (searchQuery.trim() === "") {
      setOpenId(null);
    }
  }, [searchQuery]);

  useEffect(() => {
    const sectionIds = FAQ_SECTIONS.map((s) => s.id);

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .map((entry) => entry.target.id);

        if (visible.length > 0) {
          const firstVisible = sectionIds.find((id) => visible.includes(id));
          if (firstVisible) {
            setActiveSection(firstVisible);
          }
        }
      },
      {
        rootMargin: "-88px 0px -40% 0px",
        threshold: 0,
      }
    );

    const timeoutId = setTimeout(() => {
      sectionIds.forEach((id) => {
        const el = document.getElementById(id);
        if (el) observer.observe(el);
      });
    }, 100);

    return () => {
      clearTimeout(timeoutId);
      observer.disconnect();
    };
  }, []);

  // Computed filtered data
  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredSections =
    normalizedQuery === ""
      ? FAQ_SECTIONS
      : FAQ_SECTIONS.map((section) => ({
          ...section,
          items: section.items.filter((item) => {
            const questionMatch = item.question
              .toLowerCase()
              .includes(normalizedQuery);
            const answerText = Array.isArray(item.answer)
              ? item.answer.join(" ")
              : typeof item.answer === "string"
              ? item.answer
              : "";
            const answerMatch = answerText.toLowerCase().includes(normalizedQuery);
            return questionMatch || answerMatch;
          }),
        })).filter((section) => section.items.length > 0);

  const totalResults = filteredSections.reduce(
    (acc, s) => acc + s.items.length,
    0
  );

  // In search mode all matching items are expanded; otherwise use openId toggle
  const isOpen = (id: string) =>
    normalizedQuery !== "" ? true : openId === id;

  return (
    <Box
      sx={{
        backgroundColor: "background.default",
        minHeight: "100vh",
        py: 4,
      }}
    >
      <Box sx={{ display: "flex", alignItems: "flex-start" }}>
        {/* Left sidebar — pinned to left edge of page */}
        <Box
          sx={{
            width: 220,
            flexShrink: 0,
            position: "sticky",
            top: 88,
            alignSelf: "flex-start",
            pl: 3,
            pt: 1,
          }}
        >
          <Typography
            variant="caption"
            sx={{
              fontWeight: 700,
              color: "#1B3A5C",
              mb: 1.5,
              display: "block",
              fontSize: "0.85rem",
            }}
          >
            Sections
          </Typography>
          {filteredSections.map((section) => {
            const isActive = activeSection === section.id && normalizedQuery === "";
            return (
              <Box
                key={section.id}
                onClick={() => {
                  setActiveSection(section.id);
                  scrollToSection(section.id);
                }}
                sx={{
                  py: 1,
                  px: 1.5,
                  borderRadius: 1,
                  cursor: "pointer",
                  fontSize: 14,
                  color: "#1B3A5C",
                  fontWeight: isActive ? 700 : 400,
                  backgroundColor: isActive ? "#e0f7f5" : "transparent",
                  borderLeft: isActive
                    ? "3px solid #4EDCD0"
                    : "3px solid transparent",
                  transition: "all 0.2s",
                  "&:hover": { backgroundColor: "#e0f7f5" },
                }}
              >
                {section.title}
              </Box>
            );
          })}
        </Box>

        {/* Main content — centered in remaining space */}
        <Box sx={{ flex: 1, display: "flex", justifyContent: "center" }}>
          <Box sx={{ maxWidth: 860, width: "100%", px: 2 }}>
            {/* Page heading */}
            <Typography
              variant="h4"
              sx={{
                textAlign: "center",
                color: "#1B3A5C",
                fontWeight: 700,
                mb: 4,
              }}
            >
              Frequently Asked Questions
            </Typography>

            {/* Search bar */}
            <Box sx={{ mb: 4, display: "flex", gap: 1 }}>
              <TextField
                fullWidth
                placeholder="Enter a word or phrase to search for..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                size="small"
                InputProps={{
                  startAdornment: (
                    <InputAdornment position="start">
                      <SearchIcon sx={{ color: "text.secondary" }} />
                    </InputAdornment>
                  ),
                  endAdornment:
                    searchQuery.length > 0 ? (
                      <InputAdornment position="end">
                        <IconButton
                          size="small"
                          onClick={() => setSearchQuery("")}
                          aria-label="Clear search"
                          edge="end"
                        >
                          <CloseIcon fontSize="small" />
                        </IconButton>
                      </InputAdornment>
                    ) : null,
                }}
                sx={{
                  backgroundColor: "white",
                  borderRadius: 1,
                  "& .MuiOutlinedInput-root": {
                    borderRadius: 1,
                  },
                }}
              />
            </Box>

            {/* Results summary */}
            {normalizedQuery !== "" && (
              <Box sx={{ mb: 3 }}>
                {filteredSections.length === 0 ? (
                  <Typography variant="body2" color="text.secondary">
                    No results found for{" "}
                    <strong>"{searchQuery.trim()}"</strong>. Try a different
                    keyword.
                  </Typography>
                ) : (
                  <Typography variant="body2" color="text.secondary">
                    {totalResults} result{totalResults !== 1 ? "s" : ""} found
                    for <strong>"{searchQuery.trim()}"</strong>
                  </Typography>
                )}
              </Box>
            )}

            {/* Sections */}
            {filteredSections.map((section) => (
              <Box key={section.id} id={section.id}>
                <Typography
                  variant="h6"
                  sx={{ color: "#1B3A5C", mb: 2, mt: 4 }}
                >
                  {section.title}
                </Typography>

                {section.items.map((item) => (
                  <Paper
                    key={item.id}
                    sx={{
                      borderRadius: 2,
                      mb: 1.5,
                      overflow: "hidden",
                      backgroundColor: "white",
                      borderLeft: "4px solid #4EDCD0",
                    }}
                    elevation={0}
                  >
                    {/* Question row */}
                    <Box
                      onClick={() => handleToggle(item.id)}
                      sx={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        px: 3,
                        py: 2,
                        cursor: "pointer",
                        "&:hover": { backgroundColor: "#f5fffe" },
                      }}
                    >
                      <Typography
                        variant="body1"
                        sx={{ fontWeight: 600, color: "#1B3A5C" }}
                      >
                        {item.question}
                      </Typography>
                      <IconButton
                        size="small"
                        sx={{
                          backgroundColor: "#1B3A5C",
                          color: "white",
                          "&:hover": { backgroundColor: "#0e2440" },
                          flexShrink: 0,
                          ml: 2,
                        }}
                      >
                        {isOpen(item.id) ? (
                          <KeyboardArrowUpIcon fontSize="small" />
                        ) : (
                          <KeyboardArrowDownIcon fontSize="small" />
                        )}
                      </IconButton>
                    </Box>

                    {/* Answer area */}
                    {isOpen(item.id) && (
                      <Box
                        sx={{
                          px: 3,
                          pb: 2.5,
                          pt: 0,
                          backgroundColor: "#f8fdfd",
                        }}
                      >
                        {Array.isArray(item.answer) ? (
                          <ol style={{ paddingLeft: 20, margin: 0 }}>
                            {item.answer.map((step, idx) => (
                              <li key={idx}>
                                <Typography
                                  variant="body2"
                                  sx={{
                                    color: "text.secondary",
                                    lineHeight: 1.8,
                                  }}
                                >
                                  {step}
                                </Typography>
                              </li>
                            ))}
                          </ol>
                        ) : (
                          <Typography
                            variant="body2"
                            sx={{ color: "text.secondary", lineHeight: 1.8 }}
                          >
                            {item.answer}
                          </Typography>
                        )}
                      </Box>
                    )}
                  </Paper>
                ))}
              </Box>
            ))}
          </Box>
        </Box>
      </Box>
    </Box>
  );
}
