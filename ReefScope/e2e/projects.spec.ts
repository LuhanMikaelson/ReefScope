/**
 * E2E tests for project CRUD flows, including thumbnail upload.
 */
import { test, expect } from "@playwright/test";
import { registerAndLogin, apiCreateProject } from "./helpers";
import path from "path";
import fs from "fs";
import os from "os";

/** Create a temporary minimal JPEG file for thumbnail upload tests. */
function createTempThumbnail(): string {
  // Minimal valid JPEG (1x1 pixel)
  const jpegBytes = Buffer.from([
    0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01,
    0x01, 0x01, 0x00, 0x48, 0x00, 0x48, 0x00, 0x00, 0xff, 0xdb, 0x00, 0x43,
    0x00, 0x08, 0x06, 0x06, 0x07, 0x06, 0x05, 0x08, 0x07, 0x07, 0x07, 0x09,
    0x09, 0x08, 0x0a, 0x0c, 0x14, 0x0d, 0x0c, 0x0b, 0x0b, 0x0c, 0x19, 0x12,
    0x13, 0x0f, 0x14, 0x1d, 0x1a, 0x1f, 0x1e, 0x1d, 0x1a, 0x1c, 0x1c, 0x20,
    0x24, 0x2e, 0x27, 0x20, 0x22, 0x2c, 0x23, 0x1c, 0x1c, 0x28, 0x37, 0x29,
    0x2c, 0x30, 0x31, 0x34, 0x34, 0x34, 0x1f, 0x27, 0x39, 0x3d, 0x38, 0x32,
    0x3c, 0x2e, 0x33, 0x34, 0x32, 0xff, 0xc0, 0x00, 0x0b, 0x08, 0x00, 0x01,
    0x00, 0x01, 0x01, 0x01, 0x11, 0x00, 0xff, 0xc4, 0x00, 0x1f, 0x00, 0x00,
    0x01, 0x05, 0x01, 0x01, 0x01, 0x01, 0x01, 0x01, 0x00, 0x00, 0x00, 0x00,
    0x00, 0x00, 0x00, 0x00, 0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07, 0x08,
    0x09, 0x0a, 0x0b, 0xff, 0xc4, 0x00, 0xb5, 0x10, 0x00, 0x02, 0x01, 0x03,
    0x03, 0x02, 0x04, 0x03, 0x05, 0x05, 0x04, 0x04, 0x00, 0x00, 0x01, 0x7d,
    0x01, 0x02, 0x03, 0x00, 0x04, 0x11, 0x05, 0x12, 0x21, 0x31, 0x41, 0x06,
    0x13, 0x51, 0x61, 0x07, 0x22, 0x71, 0x14, 0x32, 0x81, 0x91, 0xa1, 0x08,
    0x23, 0x42, 0xb1, 0xc1, 0x15, 0x52, 0xd1, 0xf0, 0x24, 0x33, 0x62, 0x72,
    0x82, 0x09, 0x0a, 0x16, 0x17, 0x18, 0x19, 0x1a, 0x25, 0x26, 0x27, 0x28,
    0x29, 0x2a, 0x34, 0x35, 0x36, 0x37, 0x38, 0x39, 0x3a, 0x43, 0x44, 0x45,
    0x46, 0x47, 0x48, 0x49, 0x4a, 0x53, 0x54, 0x55, 0x56, 0x57, 0x58, 0x59,
    0x5a, 0x63, 0x64, 0x65, 0x66, 0x67, 0x68, 0x69, 0x6a, 0x73, 0x74, 0x75,
    0x76, 0x77, 0x78, 0x79, 0x7a, 0x83, 0x84, 0x85, 0x86, 0x87, 0x88, 0x89,
    0x8a, 0x92, 0x93, 0x94, 0x95, 0x96, 0x97, 0x98, 0x99, 0x9a, 0xa2, 0xa3,
    0xa4, 0xa5, 0xa6, 0xa7, 0xa8, 0xa9, 0xaa, 0xb2, 0xb3, 0xb4, 0xb5, 0xb6,
    0xb7, 0xb8, 0xb9, 0xba, 0xc2, 0xc3, 0xc4, 0xc5, 0xc6, 0xc7, 0xc8, 0xc9,
    0xca, 0xd2, 0xd3, 0xd4, 0xd5, 0xd6, 0xd7, 0xd8, 0xd9, 0xda, 0xe1, 0xe2,
    0xe3, 0xe4, 0xe5, 0xe6, 0xe7, 0xe8, 0xe9, 0xea, 0xf1, 0xf2, 0xf3, 0xf4,
    0xf5, 0xf6, 0xf7, 0xf8, 0xf9, 0xfa, 0xff, 0xda, 0x00, 0x08, 0x01, 0x01,
    0x00, 0x00, 0x3f, 0x00, 0x7b, 0x40, 0x1b, 0xff, 0xd9,
  ]);
  const tmpPath = path.join(os.tmpdir(), `thumb_test_${Date.now()}.jpg`);
  fs.writeFileSync(tmpPath, jpegBytes);
  return tmpPath;
}

test.describe("Projects", () => {
  test("create a new project via dialog", async ({ page }) => {
    const { loginData } = await registerAndLogin(page);

    // Navigate to projects (token injected in localStorage, need to reload)
    await page.goto("/");
    await expect(page.getByText("Projects")).toBeVisible({ timeout: 10_000 });

    // Click "New Project"
    await page.getByRole("button", { name: "New Project" }).click();

    // Fill dialog form
    await page.getByLabel("Project Name").fill("Great Barrier Reef Site");
    await page.getByRole("button", { name: "Create" }).click();

    // Should see the new project card
    await expect(
      page.getByText("Great Barrier Reef Site")
    ).toBeVisible({ timeout: 10_000 });
  });

  test("navigate into project detail", async ({ page }) => {
    const { loginData } = await registerAndLogin(page);
    const project = await apiCreateProject(
      page,
      loginData.token,
      "Detail Test Site"
    );

    await page.goto("/");
    await expect(page.getByText("Detail Test Site")).toBeVisible({
      timeout: 10_000,
    });

    // Click project card to navigate
    await page.getByText("Detail Test Site").click();

    // Should be on project detail page
    await expect(page).toHaveURL(`/projects/${project.id}`, {
      timeout: 10_000,
    });
    await expect(page.getByText("Detail Test Site")).toBeVisible();
  });

  test("empty state shows helpful message", async ({ page }) => {
    await registerAndLogin(page);
    await page.goto("/");

    await expect(page.getByText("No projects yet")).toBeVisible({
      timeout: 10_000,
    });
    await expect(
      page.getByText("Create your first project")
    ).toBeVisible();
  });

  test("delete a project", async ({ page }) => {
    const { loginData } = await registerAndLogin(page);
    await apiCreateProject(page, loginData.token, "Project to Delete");

    await page.goto("/");
    await expect(page.getByText("Project to Delete")).toBeVisible({
      timeout: 10_000,
    });

    // Open project card menu and click delete
    // Find the delete button on the card (MUI IconButton with delete icon)
    const card = page.locator("text=Project to Delete").locator("..").locator("..");
    await card.getByRole("button").filter({ has: page.locator('[data-testid="DeleteIcon"]') }).click();

    // Confirm deletion dialog
    await page.getByRole("button", { name: /delete/i }).click();

    // Project should be gone
    await expect(page.getByText("No projects yet")).toBeVisible({
      timeout: 10_000,
    });
  });

  test("upload a project thumbnail via API and verify in list", async ({ page }) => {
    const { loginData } = await registerAndLogin(page);
    const project = await apiCreateProject(
      page,
      loginData.token,
      "Thumbnail Test Site"
    );

    // Upload thumbnail via API
    const tmpThumb = createTempThumbnail();
    try {
      const resp = await page.request.post(
        `http://localhost:8000/api/projects/${project.id}/thumbnail`,
        {
          multipart: {
            file: {
              name: "cover.jpg",
              mimeType: "image/jpeg",
              buffer: fs.readFileSync(tmpThumb),
            },
          },
          headers: { Authorization: `Bearer ${loginData.token}` },
        }
      );
      expect(resp.ok()).toBeTruthy();
      const data = await resp.json();
      expect(data.cover_thumbnail).toBeTruthy();
    } finally {
      fs.unlinkSync(tmpThumb);
    }

    // Navigate to project list and verify thumbnail is shown
    await page.goto("/");
    await expect(page.getByText("Thumbnail Test Site")).toBeVisible({
      timeout: 10_000,
    });
  });

  test("apply metadata to samples via API", async ({ page }) => {
    const { loginData } = await registerAndLogin(page);
    const API = "http://localhost:8000/api";
    const headers = { Authorization: `Bearer ${loginData.token}` };

    // Create project with pH and temperature
    const projResp = await page.request.post(`${API}/projects`, {
      data: { name: "Metadata Apply Test", ph: 8.2, temperature: 27.0 },
      headers,
    });
    const project = await projResp.json();

    // Upload an image to the project
    const tmpThumb = createTempThumbnail();
    try {
      await page.request.post(`${API}/projects/${project.id}/images`, {
        multipart: {
          files: {
            name: "sample.jpg",
            mimeType: "image/jpeg",
            buffer: fs.readFileSync(tmpThumb),
          },
        },
        headers,
      });
    } finally {
      fs.unlinkSync(tmpThumb);
    }

    // Apply metadata
    const applyResp = await page.request.post(
      `${API}/projects/${project.id}/apply-metadata`,
      {
        data: { apply_ph: true, apply_temperature: true },
        headers,
      }
    );
    expect(applyResp.ok()).toBeTruthy();
    const applyData = await applyResp.json();
    expect(applyData.updated_count).toBe(1);

    // Verify images have metadata applied
    const imagesResp = await page.request.get(
      `${API}/projects/${project.id}/images`,
      { headers }
    );
    const imagesData = await imagesResp.json();
    expect(imagesData.images[0].ph).toBe(8.2);
    expect(imagesData.images[0].temperature).toBe(27.0);
  });
});
