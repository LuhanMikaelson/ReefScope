export const API_BASE_URL =
  import.meta.env.VITE_API_URL || "http://localhost:8000/api"; //Vite's way of accessing environment variables defined in .env files.

export const NUM_CLASSES = 40; //the number of classification categories the ML model recognizes. 
// if the model is retrained with more classes, update this number.

export const ACCEPTED_IMAGE_TYPES = [
  "image/jpeg",
  "image/png",
  "image/tiff", // TIFF is a lossless scientific/research format common in underwater imaging and remote sensing
  "image/webp",
];

export const ACCEPTED_IMAGE_EXTENSIONS = ".jpg,.jpeg,.png,.tif,.tiff,.webp"; //same allowed formats, but expressed as file extension strings for the HTML

export const MAX_IMAGE_SIZE_MB = 50; // file size limit - human readable - if change's needed modify this one.
export const MAX_IMAGE_SIZE_BYTES = MAX_IMAGE_SIZE_MB * 1024 * 1024; //Converts the MB limit to bytes for actual validation logic

export const POLL_INTERVAL_MS = 1000; // ask backend "is it done yet?" every second.
