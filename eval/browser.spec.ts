import { test, expect } from "@playwright/test";
test.use({ channel: "chrome" });
const fictionalResume =
  "Fictional Backend Engineer. 2 years of experience. B.Tech. Python, SQL, FastAPI, Docker.";
test("successive PDF previews leave chat available and reject invalid PDFs", async ({
  page,
  request,
}) => {
  await page.setContent("<p>" + fictionalResume + "</p>");
  const buffer = await page.pdf();
  for (let i = 0; i < 3; i++) {
    const response = await request.post("/api/preview", {
      multipart: {
        file: { name: "example.pdf", mimeType: "application/pdf", buffer },
      },
    });
    expect(response.status()).toBe(200);
    expect((await response.json()).skills).toContain("Python");
    expect((await request.get("/api/threads")).ok()).toBe(true);
  }
  const invalid = await request.post("/api/preview", {
    multipart: {
      file: {
        name: "example.pdf",
        mimeType: "application/pdf",
        buffer: Buffer.from("not a PDF"),
      },
    },
  });
  expect(invalid.status()).toBe(422);
  expect((await request.get("/api/threads")).ok()).toBe(true);
});

test("compact layouts, keyboard search and manual profile", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Shuffle" }).click();
  await expect(
    page.getByRole("button", { name: "When is the next cohort?" }),
  ).toBeVisible();
  await page.keyboard.press("Control+k");
  await expect(
    page.getByPlaceholder("Search your conversations"),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  for (const width of [1280, 900, 320]) {
    await page.setViewportSize({ width, height: width === 320 ? 690 : 720 });
    await page.screenshot({ path: "tmp/narrow-" + width + ".png" });
    expect(
      await page
        .locator("header")
        .evaluate((el) => el.scrollWidth <= el.clientWidth),
    ).toBe(true);
    expect(
      await page
        .locator(".welcome")
        .evaluate((el) => el.scrollWidth <= el.clientWidth),
    ).toBe(true);
  }
  await page.getByRole("button", { name: /Review my resume/ }).click();
  await page.getByText("Enter skills manually").click();
  await expect(page.getByLabel(/Skills,/)).toBeEditable();
});
for (const width of [1440, 390]) {
  test("chat " + width, async ({ page, browser }) => {
    await page.setViewportSize({ width, height: width > 800 ? 900 : 844 });
    await page.goto("/");
    const explore = page.getByRole("button", { name: /Explore programs/ });
    await expect(explore).toBeEnabled();
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: "tmp/home-" + width + ".png" });
    expect(
      await page.evaluate(() => document.body.scrollWidth <= innerWidth),
    ).toBe(true);
    await explore.click();
    await expect(page.getByText(/six-week live program/)).toBeVisible();
    await page.locator("summary").first().click();
    await expect(page.getByText("Open Alumnx knowledge base")).toBeVisible();
    await page.locator("summary").first().click();
    const input = page.getByLabel("Message Compass");
    await input.fill("Does the cheaper one include mock interviews?");
    await input.press("Enter");
    await expect(page.getByText(/₹4,940/)).toBeVisible();
    await page
      .getByRole("button", { name: "Happy", exact: true })
      .last()
      .click();
    await expect(page.getByText("Happy", { exact: true })).toBeVisible();
    await page.reload();
    await expect(page.getByText("Happy", { exact: true })).toBeVisible();
    await page.screenshot({ path: "tmp/chat-" + width + ".png" });
    const second = await browser.newPage();
    await second.goto(page.url());
    await expect(
      second.getByRole("button", { name: /Explore programs/ }),
    ).toBeEnabled();
    expect(
      await second.evaluate(
        async () => (await (await fetch("/api/threads")).json()).threads.length,
      ),
    ).toEqual(0);
    await second.close();
    if (width < 800) await page.getByLabel("Toggle sidebar").click();
    await page.getByRole("button", { name: "Analytics" }).click();
    await expect(page.getByText("Human feedback")).toBeVisible();
    await page.screenshot({ path: "tmp/metrics-" + width + ".png" });
    const download = page.waitForEvent("download");
    await page.getByText("Export CSV").click();
    expect((await download).suggestedFilename()).toBe("compass-activity.csv");
    await page.getByLabel("Close dialog").click();
    await page.getByLabel("Chat options").click();
    await page.getByText("Delete this chat").click();
    await page.getByText("Delete chat", { exact: true }).click();
    await expect(explore).toBeEnabled();
  });
}
test("live jobs and fictional resume", async ({ page }) => {
  test.skip(
    process.env.LIVE_JOBS !== "1",
    "Requires opt-in to send a fictional profile",
  );
  test.setTimeout(65000);
  await page.setContent("<p>" + fictionalResume + "</p>");
  const buffer = await page.pdf();
  await page.goto("/");
  await page.getByRole("button", { name: /Find jobs/ }).click();
  await page.getByLabel("Role or skill").fill("Python");
  await page.getByText("Search jobs", { exact: true }).click();
  await expect(page.locator("article a").first()).toHaveAttribute(
    "href",
    /^https:\/\//,
    { timeout: 25000 },
  );
  await page.locator("input[type=file]").setInputFiles({
    name: "example.pdf",
    mimeType: "application/pdf",
    buffer,
  });
  await expect(page.getByLabel(/Skills,/)).toHaveValue(/Python/, {
    timeout: 12000,
  });
  await page.getByText("Confirm and search jobs").click();
  await expect(page.getByText(/ranked the listings/)).toBeVisible({
    timeout: 25000,
  });
  await expect(
    page.locator(".joblist").last().locator("article a").first(),
  ).toHaveAttribute("href", /^https:\/\//);
  await page.screenshot({ path: "tmp/jobs.png" });
  const list = page.locator(".joblist").last();
  await list.locator("button[aria-label^='Save ']").first().click();
  await page.getByRole("button", { name: /Saved jobs 1/ }).click();
  await expect(page.getByRole("dialog").locator("article")).toHaveCount(1);
  await page.getByLabel("Close dialog").click();
  await page.reload();
  await expect(
    page.getByRole("button", { name: /Saved jobs 1/ }),
  ).toBeVisible();
  await list.getByLabel("Filter results").fill("no matching role zz");
  await list.getByText("Clear filters").click();
  await page.getByLabel("Message Compass").fill("remote only");
  await page.getByLabel("Send message").click();
  await expect(
    page.getByText(/Showing only remote|No listings in this shortlist/),
  ).toBeVisible();
  await page.getByLabel("Chat options").click();
  await page.getByText("Delete this chat").click();
  await page.getByText("Delete chat", { exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Saved jobs", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: /Explore programs/ }),
  ).toBeEnabled();
});
