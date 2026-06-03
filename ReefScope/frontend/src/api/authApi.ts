import client from "./client";
import type {
  LoginRequest,
  LoginResponse,
  PasswordChangeRequest,
  ProfileUpdateRequest,
  RecoverRequest,
  RegisterRequest,
  SecurityQuestionResponse,
  User,
} from "../types/auth";

// Register a new user
export async function register(body: RegisterRequest): Promise<User> {
  const { data } = await client.post("/auth/register", body);
  return data;
}

// Log in an existing user
export async function login(body: LoginRequest): Promise<LoginResponse> {
  const { data } = await client.post("/auth/login", body);
  return data;
}

// Fetches the currently logged-in user's profile
export async function getMe(): Promise<User> {
  const { data } = await client.get("/auth/me");
  return data;
}

// Fetch the security question for a given username
export async function getSecurityQuestion(
  username: string
): Promise<SecurityQuestionResponse> {
  const { data } = await client.get("/auth/security-question", {
    params: { username },
  });
  return data;
}

// Trigger a password recovery flow
export async function recoverPassword(body: RecoverRequest): Promise<void> {
  await client.post("/auth/recover", body);
}

// Update the user's profile
export async function updateProfile(body: ProfileUpdateRequest): Promise<User> {
  const { data } = await client.put("/auth/profile", body);
  return data;
}

// Change the user's password
export async function changePassword(
  body: PasswordChangeRequest
): Promise<void> {
  await client.post("/auth/change-password", body);
}

// Permanently delete the user's account
export async function deleteAccount(): Promise<void> {
  await client.delete("/auth/account");
}

// Upload a profile picture
export async function uploadAvatar(file: File): Promise<User> {
  const formData = new FormData();
  formData.append("file", file);
  const { data } = await client.post("/auth/avatar", formData, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  return data;
}

// Remove the user's profile picture
export async function deleteAvatar(): Promise<void> {
  await client.delete("/auth/avatar");
}
