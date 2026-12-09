import { expect, test } from "@playwright/test";

const mock = `http://127.0.0.1:${Number(process.env.RAG_TEST_PORT ?? 3180) + 1}`;
test.beforeEach(async ({ request }) => {
  expect((await request.delete("/api/knowledge")).ok()).toBeTruthy();
  await request.post(`${mock}/__test/online`);
  await request.delete(`${mock}/__test/calls`);
});

test("builds a real app index, compares streamed responses, inspects evidence, and survives restart", async ({ page, request }) => {
  const failures: string[] = [];
  page.on("pageerror", (error) => failures.push(error.message));
  await page.goto("/studio");
  await expect(page.getByText("Ollama connected")).toBeVisible();
  await page.getByRole("button", { name: "Load sample library" }).click();
  await expect(page.getByRole("button", { name: /Leave policy\.md.*chunks/ })).toBeVisible();
  await page.getByRole("slider", { name: "Chunk size" }).fill("96");
  await expect(page.getByText("Build to search the current chunks.")).toBeVisible();
  await page.getByRole("button", { name: "Build index", exact: true }).click();
  await expect(page.getByRole("button", { name: "Rebuild index" })).toBeVisible();
  await expect(page.getByLabel("Choose a plotted chunk")).toBeVisible();
  await page.getByRole("button", { name: "Zoom in" }).click();
  await page.getByRole("button", { name: "Reset view" }).click();
  await expect(page.getByRole("button", { name: "Reset view" })).toBeDisabled();

  await page.getByRole("textbox", { name: "Question" }).fill("How many paid leave days do employees receive?");
  await page.getByRole("button", { name: "Ask question" }).click();
  await expect(page.getByText("The policy grants 23 days")).toBeVisible();
  await expect(page.getByText("The question needs company-specific information.")).toBeVisible();
  await expect(page.locator(".source-item").first()).toContainText("Rank 1");
  await page.getByRole("button", { name: "Highlight in explorer" }).first().click();
  await expect(page.getByLabel("Choose a plotted chunk")).not.toHaveValue("");
  await page.getByRole("button", { name: "Inspect", exact: true }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.getByRole("tab", { name: "Chunk preview" })).toHaveAttribute("aria-selected", "true");
  await page.getByRole("button", { name: "Close dialog" }).click();

  await page.getByRole("tab", { name: "Prompt" }).click();
  const payload = page.getByLabel("Exact model request");
  await expect(payload).toContainText("Reference passages");
  const submitted = await (await request.get(`${mock}/__test/calls`)).json();
  expect(JSON.parse(await payload.innerText())).toEqual(submitted[0]);
  await page.getByLabel("Prompt variant").selectOption("baseline");
  await expect(payload).not.toContainText("Reference passages");
  expect(JSON.parse(await payload.innerText())).toEqual(submitted[1]);
  expect(submitted[0].options).toEqual(submitted[1].options);

  await page.getByRole("tab", { name: "Metrics" }).click();
  await expect(page.getByText("Prompt tokens").first()).toBeVisible();
  await expect(page.getByText("113").first()).toBeVisible();
  await page.getByLabel("Color theme").selectOption("light");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");

  expect((await request.post(`${mock}/__test/restart`)).ok()).toBeTruthy();
  await page.reload();
  await expect(page.getByRole("button", { name: "Rebuild index" })).toBeVisible();
  await expect(page.getByRole("slider", { name: "Chunk size" })).toHaveValue("96");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");

  await page.getByRole("slider", { name: "Top K" }).fill("5");
  await expect(page.getByRole("button", { name: "Rebuild index" })).toBeVisible();
  await page.getByRole("slider", { name: "Chunk overlap" }).fill("24");
  await expect(page.getByText("Build to search the current chunks.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Ask question" })).toBeDisabled();
  expect(failures).toEqual([]);
});

test("can upload and inspect a document when Ollama is unavailable", async ({ page, request }) => {
  await request.post(`${mock}/__test/offline`);
  await page.goto("/studio");
  await expect(page.getByText("Ollama is offline.")).toBeVisible();
  await page.locator('input[type="file"]').setInputFiles({
    name: "Offline note.txt", mimeType: "text/plain", buffer: Buffer.from("The team reviews incident logs on Monday."),
  });
  await page.getByRole("button", { name: /^Offline note\.txt/ }).click();
  await expect(page.getByRole("dialog")).toContainText("The team reviews incident logs on Monday.");
  await page.getByRole("tab", { name: "Chunk preview" }).click();
  await expect(page.getByRole("dialog").getByText(/estimated tokens/).last()).toBeVisible();
  await page.getByRole("button", { name: "Close dialog" }).click();
  await expect(page.getByRole("button", { name: "Build index" })).toBeDisabled();
  await request.post(`${mock}/__test/online`);
  await page.getByRole("button", { name: "Check again" }).click();
  await expect(page.getByText("Ollama connected")).toBeVisible();
  await page.getByRole("switch", { name: "RAG" }).uncheck();
  await page.getByRole("textbox", { name: "Question" }).fill("When does the team review logs?");
  await page.getByRole("button", { name: "Ask question" }).click();
  await expect(page.getByText("The question needs company-specific information.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "With RAG", exact: true })).toHaveCount(0);
});

test("stops active generation, keeps the partial answer, and skips the second model request", async ({ page, request }) => {
  await page.goto("/studio");
  await page.getByRole("button", { name: "Load sample library" }).click();
  await page.getByRole("button", { name: "Build index", exact: true }).click();
  await expect(page.getByRole("button", { name: "Rebuild index" })).toBeVisible();
  await page.getByRole("textbox", { name: "Question" }).fill("Please stream slowly: how much leave?");
  await page.getByRole("button", { name: "Ask question" }).click();
  await expect(page.getByText("The policy grants")).toBeVisible();
  await page.getByRole("button", { name: "Stop generation" }).click();
  await expect(page.getByText(/Generation stopped/)).toBeVisible();
  await expect(page.getByText("The policy grants")).toBeVisible();
  await expect.poll(async () => (await request.get(`${mock}/__test/cancelled`)).json()).toBe(1);
  expect(await (await request.get(`${mock}/__test/calls`)).json()).toHaveLength(1);
  await page.getByRole("button", { name: "Clear results" }).click();
  await expect(page.getByText("The policy grants")).toHaveCount(0);
});

test("opens a guided experiment on mobile and applies sample documents and settings", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/learn#experiments");
  await page.getByRole("article").filter({ has: page.getByRole("heading", { name: "Chunk size" }) })
    .getByRole("link", { name: "Open in Studio" }).click();
  await page.getByRole("button", { name: "Apply experiment" }).click();
  await expect(page.getByRole("textbox", { name: "Question" })).toHaveValue("What happens when an API request fails?");
  await page.getByRole("button", { name: "Documents", exact: true }).click();
  await expect(page.getByRole("slider", { name: "Chunk size" })).toHaveValue("64");
  await expect(page.getByRole("button", { name: /^Engineering architecture\.md/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Product documentation\.md/ })).toBeVisible();
  await page.getByRole("button", { name: "Inspector", exact: true }).click();
  await expect(page.getByRole("tab", { name: "Sources" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});
