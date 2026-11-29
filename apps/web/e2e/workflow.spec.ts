/**
 * Full business workflow: customer & pharmacy registration → admin approval → pharmacy adds stock →
 * customer finds & reserves → pharmacist confirms → collection → inventory decreases.
 */
import { expect, test } from "@playwright/test";
import { API, PASSWORD, activate, apiToken, login, uid } from "./helpers";

const ADMIN_EMAIL = process.env.E2E_ADMIN_EMAIL!;
const ADMIN_PASSWORD = process.env.E2E_ADMIN_PASSWORD!;
const PDF = Buffer.from("%PDF-1.4\n% e2e test document\n");

test.skip(!ADMIN_EMAIL || !ADMIN_PASSWORD, "Set E2E_ADMIN_EMAIL and E2E_ADMIN_PASSWORD");
test.describe.configure({ mode: "serial" });

const id = uid();
const customer = `cust-${id}@e2e.local`;
const owner = `owner-${id}@e2e.local`;
let pharmacyId = 0;
let inventoryId = 0;

test("customer registers through the UI", async ({ page }) => {
  await page.goto("/register");
  await page.getByLabel("Full name").fill("E2E Customer");
  await page.getByLabel("Email").fill(customer);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByLabel("Confirm password").fill(PASSWORD);
  await page.getByText("I agree to the").click();
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/check-email/);
});

test("pharmacy registers through the UI", async ({ page }) => {
  await page.goto("/register/pharmacy");
  await page.getByLabel("Full name").fill("E2E Owner");
  await page.getByLabel("Email").fill(owner);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByLabel("Pharmacy name").fill(`E2E Pharmacy ${id}`);
  await page.getByLabel("Drug sale licence no.").fill(`E2E-${id}`);
  await page.getByLabel("Pharmacist in charge").fill("E2E Owner");
  await page.getByLabel("Pharmacy Council registration no.").fill(`PCP-${id}`);
  await page.getByLabel("Pharmacy phone").fill("+92 300 1234567");
  await page.getByLabel("Street address").fill("1 Test Road, Gulberg");
  await page.getByLabel("City").selectOption("Lahore");
  await page.getByLabel("Province").selectOption("Punjab");
  await page.locator(".leaflet-container").first().click(); // drop the exact-location pin
  await page.getByText("I confirm the information").click();
  await page.getByRole("button", { name: "Submit registration" }).click();
  await expect(page).toHaveURL(/\/check-email/);
});

test("admin verifies documents and approves the pharmacy", async ({ request }) => {
  const admin = await apiToken(request, ADMIN_EMAIL, ADMIN_PASSWORD);
  const H = { Authorization: `Bearer ${admin}` };
  await activate(request, admin, customer);
  await activate(request, admin, owner);
  const ownerTok = await apiToken(request, owner);
  for (const t of ["drug_sale_license", "pharmacist_registration"]) {
    const r = await request.post(`${API}/pharmacies/me/documents`, { headers: { Authorization: `Bearer ${ownerTok}` }, multipart: { doc_type: t, file: { name: "doc.pdf", mimeType: "application/pdf", buffer: PDF } } });
    expect(r.status()).toBe(201);
  }
  const list = await (await request.get(`${API}/admin/pharmacies`, { headers: H, params: { q: `E2E-${id}` } })).json();
  pharmacyId = list.items[0].id;
  const detail = await (await request.get(`${API}/admin/pharmacies/${pharmacyId}`, { headers: H })).json();
  for (const d of detail.documents) await request.post(`${API}/admin/documents/${d.id}/review`, { headers: H, params: { review_status: "accepted" } });
  const ok = await request.post(`${API}/admin/pharmacies/${pharmacyId}/decision`, { headers: H, data: { decision: "approve" } });
  expect((await ok.json()).status).toBe("approved");
});

test("pharmacist adds a medicine with a batch through the UI", async ({ page }) => {
  await login(page, owner);
  await page.goto("/pharmacy/inventory/new");
  await page.getByLabel("Search catalog").fill("Panadol");
  await page.getByRole("button", { name: /Panadol 500mg/ }).first().click();
  await page.getByLabel("Selling price per unit (Rs)").fill("45");
  await page.getByLabel("Batch number").fill(`E2E${id}`);
  await page.getByLabel("Quantity (units)").fill("20");
  const exp = new Date(Date.now() + 300 * 864e5).toISOString().slice(0, 10);
  await page.getByLabel("Expiry date").fill(exp);
  await page.getByRole("button", { name: "Add to inventory" }).click();
  await expect(page).toHaveURL(/\/pharmacy\/inventory\/\d+/);
  inventoryId = Number(page.url().split("/").pop());
  await expect(page.getByText("20").first()).toBeVisible();
});

test("customer finds the medicine and reserves it", async ({ page }) => {
  await login(page, customer);
  await page.goto(`/customer/search/results?q=panadol%20500mg`);
  await expect(page.getByText(`E2E Pharmacy ${id}`)).toBeVisible();
  await page.goto(`/customer/reserve?inventory=${inventoryId}&pharmacy=${pharmacyId}`);
  await page.getByLabel("Quantity").fill("3");
  await page.getByRole("button", { name: "Submit reservation" }).click();
  await expect(page).toHaveURL(/\/customer\/reservations\/\d+/);
  await expect(page.getByText("Pending")).toBeVisible();
});

test("pharmacist confirms, readies and hands over; inventory updates", async ({ page, request }) => {
  const tok = await apiToken(request, owner);
  const q = await (await request.get(`${API}/reservations/pharmacy`, { headers: { Authorization: `Bearer ${tok}` }, params: { status: "pending" } })).json();
  expect(q.items.length).toBeGreaterThan(0);
  const rid = q.items[0].id;
  await login(page, owner);
  for (const [btn, confirm] of [["Accept & hold", "Confirm & hold stock"], ["Mark ready", "Mark ready"], ["Mark collected", "Mark collected"]]) {
    await page.goto(`/pharmacy/reservations/${rid}/process`);
    await page.getByRole("button", { name: btn }).click();
    await page.getByRole("dialog").getByRole("button", { name: confirm }).click();
    await expect(page.getByRole("dialog")).toBeHidden();
  }
  const inv = await (await request.get(`${API}/inventory/${inventoryId}`, { headers: { Authorization: `Bearer ${tok}` } })).json();
  expect(inv.quantity_on_hand).toBe(17);
  expect(inv.reserved_quantity).toBe(0);
});

test("admin pages are forbidden to customers", async ({ page }) => {
  await login(page, customer);
  await page.goto("/admin/users");
  await expect(page).toHaveURL(/\/customer/);
});
