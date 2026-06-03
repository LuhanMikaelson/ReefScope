/**
 * Shared E2E helpers — registration, login, project creation.
 */
import { type Page, expect } from "@playwright/test";

const API = "http://localhost:8000/api";

/** Unique user for this test run to avoid collisions. */
export function uniqueUser(prefix = "e2e") {
  const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  return {
    username: `${prefix}_${id}`,
    email: `${prefix}_${id}@test.com`,
    password: "TestPass123",
    security_question: "What is your pet name?",
    security_answer: "fluffy",
  };
}

/** Register a user via the API (bypasses the UI for speed). */
export async function apiRegister(
  page: Page,
  user: ReturnType<typeof uniqueUser>
) {
  const resp = await page.request.post(`${API}/auth/register`, {
    data: user,
  });
  expect(resp.ok()).toBeTruthy();
  return resp.json();
}

/** Login via the API and store the token in localStorage. */
export async function apiLogin(
  page: Page,
  username: string,
  password: string
) {
  const resp = await page.request.post(`${API}/auth/login`, {
    data: { username, password },
  });
  expect(resp.ok()).toBeTruthy();
  const data = await resp.json();

  // Inject token into localStorage so the frontend picks it up
  await page.evaluate((token: string) => {
    localStorage.setItem("reefscope_token", token);
  }, data.token);

  return data;
}

/** Register + login in one call (common setup for most tests). */
export async function registerAndLogin(page: Page) {
  const user = uniqueUser();
  await apiRegister(page, user);
  const loginData = await apiLogin(page, user.username, user.password);
  return { user, loginData };
}

/** Create a project via the API. */
export async function apiCreateProject(page: Page, token: string, name: string) {
  const resp = await page.request.post(`${API}/projects`, {
    data: { name },
    headers: { Authorization: `Bearer ${token}` },
  });
  expect(resp.ok()).toBeTruthy();
  return resp.json();
}
