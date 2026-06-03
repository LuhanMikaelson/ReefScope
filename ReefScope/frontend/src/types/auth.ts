// This file is about who the user is, how they log in, register, and manage their account.

export interface User {
  id: string;
  username: string;
  email: string;
  full_name: string | null;
  professional_title: string | null;
  country: string | null;
  language: string;
  avatar_base64: string | null;
  created_at: string;
}

// When user logs in, they provide username and password. this request is sent to the backend. the response is LoginResponse, which includes a token and the user info.
export interface LoginRequest {
  username: string;
  password: string;
}

// When user registers, they provide the following info. this request is sent to the backend. the response is LoginResponse, which includes a token and the user info.
export interface RegisterRequest {
  username: string;
  email: string;
  password: string;
  security_question: string; //crucial
  security_answer: string; //crucial
}

// When user logs in successfully, the backend responds with a token and the user info. this is the LoginResponse interface.
export interface LoginResponse {
  token: string;
  user: User;
}

// Comes after SecurityQuestionResponse, when user wants to recover password. they provide username, security answer, and new password.
// no email verification step, just security question and answer. this is the RecoverRequest interface.
export interface RecoverRequest {
  username: string;
  security_answer: string;
  new_password: string;
}

export interface SecurityQuestionResponse {
  security_question: string;
}

//When user wamts to update their profile. any of the fields can be optionally updated.
export interface ProfileUpdateRequest {
  username?: string;
  email?: string;
  full_name?: string | null;
  professional_title?: string | null;
  country?: string | null;
  language?: string | null;
}

// to update the password, user needs to provide current password and new password.
export interface PasswordChangeRequest {
  current_password: string;
  new_password: string;
}
