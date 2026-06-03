// Handles all the authentication responses and state management

import { createAsyncThunk, createSlice } from "@reduxjs/toolkit";
import * as authApi from "../../api/authApi"; // This file uses those functions but doesn't care how they work internally.
import type {
  LoginRequest,
  PasswordChangeRequest,
  ProfileUpdateRequest,
  RegisterRequest,
  User,
} from "../../types/auth"; // ensuring data flowing through this file is always the correct shape.

const TOKEN_KEY = "reefscope_token";

//This is the memory blueprint
interface AuthState {
  user: User | null;
  token: string | null;
  isAuthenticated: boolean;
  loading: boolean;
  initialized: boolean;
  profileLoading: boolean;
  error: string | null;
}

const initialState: AuthState = {
  user: null,
  token: localStorage.getItem(TOKEN_KEY), //if the user was logged in during a previous session and their token is still saved in the browser, it's picked up right away
  isAuthenticated: false,
  loading: false,
  initialized: false,
  profileLoading: false,
  error: null,
};

//Is there a saved token in the browser?
export const initializeAuth = createAsyncThunk(
  "auth/initialize",
  async (_, { rejectWithValue }) => {
    const token = localStorage.getItem(TOKEN_KEY);
    if (!token) return null;
    try {
      const user = await authApi.getMe();
      return user;
    } catch {
      localStorage.removeItem(TOKEN_KEY);
      return rejectWithValue("Session expired");
    }
  }
);

//Calls the login API
export const loginUser = createAsyncThunk(
  "auth/login",
  async (body: LoginRequest, { rejectWithValue }) => {
    try {
      const response = await authApi.login(body);
      localStorage.setItem(TOKEN_KEY, response.token); // Immediately save the token in the browser for future sessions
      return response;
    } catch (err: any) {
      if (err.response?.status === 401) {
        return rejectWithValue(err.response?.data?.detail + ". Please try again.");
      }
      return rejectWithValue(
        err.response?.data?.message || "Login failed. Please try again."
      );
    }
  }
);

//first registers the new account, then immediately logs them in automatically
//registtration
export const registerUser = createAsyncThunk(
  "auth/register",
  async (body: RegisterRequest, { rejectWithValue }) => {
    try {
      // Register then auto-login
      await authApi.register(body);
      const response = await authApi.login({
        username: body.username,
        password: body.password,
      });
      localStorage.setItem(TOKEN_KEY, response.token);
      return response;
    } catch (err: any) {
      return rejectWithValue(
        err.response?.data?.detail || err.response?.data?.message || "Registration failed. Please try again."
      );
    }
  }
);

//just removes the token from the browser. No server call needed
export const logoutUser = createAsyncThunk("auth/logout", async () => {
  localStorage.removeItem(TOKEN_KEY);
});

export const updateUserProfile = createAsyncThunk(
  "auth/updateProfile",
  async (body: ProfileUpdateRequest) => {
    return await authApi.updateProfile(body);
  }
);

export const changeUserPassword = createAsyncThunk(
  "auth/changePassword",
  async (body: PasswordChangeRequest) => {
    await authApi.changePassword(body);
  }
);

export const deleteUserAccount = createAsyncThunk(
  "auth/deleteAccount",
  async () => {
    await authApi.deleteAccount();
    localStorage.removeItem(TOKEN_KEY);
  }
);

export const uploadUserAvatar = createAsyncThunk(
  "auth/uploadAvatar",
  async (file: File) => {
    return await authApi.uploadAvatar(file);
  }
);

export const deleteUserAvatar = createAsyncThunk(
  "auth/deleteAvatar",
  async () => {
    await authApi.deleteAvatar();
  }
);

//the brain of the file
const authSlice = createSlice({
  name: "auth",
  initialState,
  reducers: {
    clearError(state) {
      state.error = null;
    },
    forceLogout(state) {
      state.user = null;
      state.token = null;
      state.isAuthenticated = false;
      localStorage.removeItem(TOKEN_KEY);
    },
  },
  extraReducers: (builder) => {
    builder
      // Initialize
      .addCase(initializeAuth.pending, (state) => {
        state.loading = true;
      })
      .addCase(initializeAuth.fulfilled, (state, action) => {
        state.loading = false;
        state.initialized = true;
        if (action.payload) {
          state.user = action.payload;
          state.isAuthenticated = true;
        }
      })
      .addCase(initializeAuth.rejected, (state) => {
        state.loading = false;
        state.initialized = true;
        state.token = null;
        state.isAuthenticated = false;
      })
      // Login
      .addCase(loginUser.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(loginUser.fulfilled, (state, action) => {
        state.loading = false;
        state.token = action.payload.token;
        state.user = action.payload.user;
        state.isAuthenticated = true;
      })
      .addCase(loginUser.rejected, (state, action) => {
        state.loading = false;
        state.error = (action.payload as string) || "Login failed. Please try again.";
      })
      // Register
      .addCase(registerUser.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(registerUser.fulfilled, (state, action) => {
        state.loading = false;
        state.token = action.payload.token;
        state.user = action.payload.user;
        state.isAuthenticated = true;
      })
      .addCase(registerUser.rejected, (state, action) => {
        state.loading = false;
        state.error = (action.payload as string) || "Registration failed. Please try again.";
      })
      // Logout
      .addCase(logoutUser.fulfilled, (state) => {
        state.user = null;
        state.token = null;
        state.isAuthenticated = false;
      })
      // Update Profile
      .addCase(updateUserProfile.pending, (state) => {
        state.profileLoading = true;
        state.error = null;
      })
      .addCase(updateUserProfile.fulfilled, (state, action) => {
        state.profileLoading = false;
        state.user = action.payload;
      })
      .addCase(updateUserProfile.rejected, (state, action) => {
        state.profileLoading = false;
        state.error = action.error.message || "Profile update failed";
      })
      // Change Password
      .addCase(changeUserPassword.pending, (state) => {
        state.profileLoading = true;
        state.error = null;
      })
      .addCase(changeUserPassword.fulfilled, (state) => {
        state.profileLoading = false;
      })
      .addCase(changeUserPassword.rejected, (state, action) => {
        state.profileLoading = false;
        state.error = action.error.message || "Password change failed";
      })
      // Delete Account
      .addCase(deleteUserAccount.pending, (state) => {
        state.profileLoading = true;
        state.error = null;
      })
      .addCase(deleteUserAccount.fulfilled, (state) => {
        state.profileLoading = false;
        state.user = null;
        state.token = null;
        state.isAuthenticated = false;
      })
      .addCase(deleteUserAccount.rejected, (state, action) => {
        state.profileLoading = false;
        state.error = action.error.message || "Account deletion failed";
      })
      // Upload Avatar
      .addCase(uploadUserAvatar.pending, (state) => {
        state.profileLoading = true;
        state.error = null;
      })
      .addCase(uploadUserAvatar.fulfilled, (state, action) => {
        state.profileLoading = false;
        state.user = action.payload;
      })
      .addCase(uploadUserAvatar.rejected, (state, action) => {
        state.profileLoading = false;
        state.error = action.error.message || "Avatar upload failed";
      })
      // Delete Avatar
      .addCase(deleteUserAvatar.pending, (state) => {
        state.profileLoading = true;
        state.error = null;
      })
      .addCase(deleteUserAvatar.fulfilled, (state) => {
        state.profileLoading = false;
        if (state.user) state.user.avatar_base64 = null;
      })
      .addCase(deleteUserAvatar.rejected, (state, action) => {
        state.profileLoading = false;
        state.error = action.error.message || "Avatar deletion failed";
      });
  },
});

export const { clearError, forceLogout } = authSlice.actions;
export default authSlice.reducer;
