// axios library for making HTTP requests to the backend API.
// It's used instead of the native fetch API 
// because it offers interceptors, automatic JSON parsing, timeout support, and better error handling.
import axios from "axios";
import { API_BASE_URL } from "../utils/constants";

const TOKEN_KEY = "reefscope_token"; // auth token from localStorage.

// Creating the Axios Instance
const client = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000,
});


// Request interceptor: attach auth token
// runs before every single request is sent
client.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY); // reads the auth token from localStorage
  if (token) {
    config.headers.Authorization = `Bearer ${token}`; // if token exists, adds it to the request header
  }
  return config; //  interceptor passes the request config
});


// Response interceptor: handle 401 (expired/invalid token)
client.interceptors.response.use(
  (response) => response, // handles successful responses, pass without modification
  (error) => {
    if (error.response?.status === 401) { // Checks if the error is specifically an HTTP 401 Unauthorized.
      // Don't redirect if already on auth routes
      const path = window.location.pathname;
      if (!path.startsWith("/login") && !path.startsWith("/register")) { // if user is on login or register pages, we don't redirect them again.
        localStorage.removeItem(TOKEN_KEY);
        window.location.href = "/login";
      }
    }
    return Promise.reject(error); // the original try/catch or .catch() in the calling code still receives the error and can handle it locally.
  }
);

export default client;
