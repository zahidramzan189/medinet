import { expect, type APIRequestContext, type Page } from "@playwright/test";

export const API = (process.env.E2E_API_URL || "http://localhost:8000") + "/api/v1";
export const PASSWORD = "E2e-Password-123";
export const uid = () => Math.random().toString(36).slice(2, 8);

export async function login(page: Page, email: string, password = PASSWORD, path = "/login") {
  await page.goto(path);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

export async function apiToken(request: APIRequestContext, email: string, password = PASSWORD) {
  const r = await request.post(`${API}/auth/login`, { data: { email, password } });
  expect(r.ok()).toBeTruthy();
  return (await r.json()).access_token as string;
}

/** E2E can't read an inbox, so it uses the audited admin "manual verify" support action. */
export async function activate(request: APIRequestContext, adminToken: string, email: string) {
  const users = await (await request.get(`${API}/admin/users`, { params: { q: email }, headers: { Authorization: `Bearer ${adminToken}` } })).json();
  const id = users.items[0].id;
  const r = await request.post(`${API}/admin/users/${id}/verify-email`, { headers: { Authorization: `Bearer ${adminToken}` } });
  expect(r.ok()).toBeTruthy();
  return id as number;
}
