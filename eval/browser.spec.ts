import { test, expect } from "@playwright/test";
import { rank } from "../src/domain/ranking.mts";
import { answerListing } from "../src/domain/listing.mts";
import type { Turn, Job } from "../src/shared.mts";
test.use({ channel: "chrome" });
test("unsent drafts survive chat changes, answer search and keyboard dialogs", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1366, height: 820 });
  await page.goto("/");
  const input = page.getByLabel("Message Compass");
  const upload = page.getByRole("button", { name: "Attach resume" });
  await upload.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(upload).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(input).toBeFocused();
  await input.fill("Which week covers embeddings?");
  await input.press("Enter");
  await expect(page.locator(".answer")).toContainText("RAG chatbot");
  await input.fill("unsent week question");
  await page.getByRole("button", { name: "New chat" }).click();
  await expect(input).toHaveValue("");
  await input.fill("unsent new question");
  await page.keyboard.press("Control+k");
  await page.getByPlaceholder("Search your conversations").fill("RAG chatbot");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: /RAG chatbot/ })
    .click();
  await expect(page.locator(".reply")).toBeFocused();
  await expect(input).toHaveValue("unsent week question");
  await page.getByRole("button", { name: "New chat" }).click();
  await expect(input).toHaveValue("unsent new question");
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain(
    "unsent",
  );
  await page.reload();
  await expect(input).toHaveValue("");
});
test("career planner keeps skills local, exports progress and opens a cited chat", async ({
  page,
}) => {
  const posts: string[] = [];
  page.on("request", (r) => {
    if (r.method() === "POST") posts.push(r.postData() ?? "");
  });
  await page.goto("/");
  await page.getByRole("button", { name: /Build my learning path/ }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Learning goal").selectOption("1");
  await dialog.getByLabel("Skills you already use").fill("RAG, private skill");
  await expect(dialog).toContainText("1 of 5 target skills");
  await dialog.getByLabel("Complete week 4").click();
  await expect(dialog).toContainText("1 of 3 done");
  const download = page.waitForEvent("download");
  await dialog.getByRole("button", { name: "Download learning path" }).click();
  let text = "";
  for await (const chunk of await (await download).createReadStream())
    text += chunk;
  expect(text).toContain("[x] Week 4");
  expect(text).not.toContain("private skill");
  await page.screenshot({ path: "tmp/path.png" });
  await dialog.getByText("Compare plans", { exact: true }).click();
  await dialog.getByLabel(/Maximum fee/).fill("22000");
  await dialog.getByLabel("I need mock interviews").check();
  await expect(dialog).toContainText("Neither plan meets both needs");
  await expect(dialog).toContainText("₹4,940");
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 820 });
    expect(
      await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth),
    ).toBe(true);
    await page.screenshot({ path: "tmp/plans-" + width + ".png" });
  }
  await dialog.getByText("Learning path", { exact: true }).click();
  expect(posts).toEqual([]);
  await dialog.getByText("Ask about week 4").click();
  await expect(page.locator(".answer")).toContainText("RAG chatbot");
  expect(posts.join("")).not.toContain("private skill");
});

test("scoped outcomes, listing feedback and reply traces reconcile with a redacted CSV", async ({
  page,
}) => {
  const created = new Date().toISOString();
  const base = {
    created,
    question: "Private message",
    answer: "Private reply",
    duration: 250,
    topic: "Other",
  };
  const jobs = rank({ skills: ["Python"] }, [
    {
      title: "Internal job",
      url: "https://example.org/private",
      requiredSkills: ["Python"],
    },
  ]);
  const turns: Turn[] = [
    { ...base, id: "hello", question: "Thanks", sources: [] },
    {
      ...base,
      id: "policy",
      missing: true,
      rating: "Not happy",
      lookup: { duration: 1, candidates: 3 },
    },
    {
      ...base,
      id: "empty",
      topic: "Jobs",
      jobAction: "Filter",
      workMode: "remote",
      jobs: [],
      missing: true,
      shortlistSize: 2,
    },
    {
      ...base,
      id: "results",
      topic: "Jobs",
      jobAction: "Profile search",
      jobDuration: 222,
      jobs,
      shortlistSize: 1,
    },
  ];
  const thread = {
    id: "current",
    title: "Private chat",
    turns,
    updated: created,
  };
  await page.addInitScript(() => localStorage.setItem("thread", "current"));
  await page.route("**/api/threads", (route) =>
    route.fulfill({
      json: {
        threads: [
          thread,
          {
            ...thread,
            id: "second",
            title: "Second",
            turns: [
              { ...turns[1], id: "yesterday", created: "2020-01-01T00:00:00Z" },
            ],
          },
        ],
        saved: [],
        jobs: true,
      },
    }),
  );
  await page.route("**/api/feedback", (route) => {
    const payload = route.request().postDataJSON();
    expect(payload).toMatchObject({
      threadId: "current",
      id: "results",
      index: 0,
      helpful: true,
    });
    turns[3].jobs![0].helpful = true;
    return route.fulfill({ json: thread });
  });
  await page.setViewportSize({ width: 1366, height: 900 });
  await page.goto("/");
  const vote = page.getByRole("button", {
    name: "Helpful listing",
    exact: true,
  });
  await vote.click();
  await expect(vote).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Analytics" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("Of 2 knowledge questions")).toBeVisible();
  await dialog.getByLabel("Time period").selectOption("1");
  await expect(dialog.locator(".metrics").nth(0)).toContainText("3 requests");
  await dialog
    .getByLabel("Conversation", { exact: true })
    .selectOption("current");
  await expect(dialog.getByText("Of 1 knowledge question")).toBeVisible();
  const rate = (label: string) =>
    dialog.locator(".rate").filter({ hasText: label });
  await expect(rate("Helpful listings")).toContainText("1 of 1");
  await expect(rate("Empty filters")).toContainText("1 of 1");
  await expect(rate("Replies rated")).toContainText("1 of 3");
  await page.screenshot({ path: "tmp/outcomes.png" });
  await dialog.getByRole("button", { name: /Reply traces/ }).click();
  await dialog.getByRole("button", { name: "Needs review (2)" }).click();
  await expect(dialog.locator(".traceItem")).toHaveCount(2);
  await dialog.getByText("Unanswered", { exact: true }).click();
  await expect(dialog).toContainText("3 sections");
  for (const width of [1366, 390, 320]) {
    await page.setViewportSize({ width, height: 820 });
    expect(
      await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth),
    ).toBe(true);
    if (width === 390) await page.screenshot({ path: "tmp/traces.png" });
  }
  const download = page.waitForEvent("download");
  await dialog.getByText("Export CSV").click();
  let report = "";
  for await (const chunk of await (await download).createReadStream())
    report += chunk;
  expect(report).not.toMatch(
    /private|example\.org|Internal job|2020-01-01|Python/i,
  );
  const lines = report
    .split("\r\n")
    .map((line) => line.slice(1, -1).split('","'));
  const column = (key: string) =>
    lines.slice(1).map((row) => row[lines[0].indexOf(key)]);
  expect(column("unanswered")).toEqual(["no", "yes", "no", "no"]);
  expect(column("outcome")).toEqual([
    "Greeting",
    "Unanswered",
    "Empty filter",
    "Jobs found",
  ]);
  expect(column("helpful_votes")).toEqual(["0", "0", "0", "1"]);
  await dialog.getByRole("button", { name: "Overview" }).click();
  expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
    true,
  );
  await dialog.getByRole("button", { name: /Reply traces/ }).click();
  await dialog.getByText("Unanswered", { exact: true }).click();
  await dialog.getByRole("button", { name: "Open reply in chat" }).click();
  await expect(page.locator("#reply-policy")).toBeFocused();
  await expect(page.locator("#reply-policy")).toBeInViewport();
});

test("compares two bookmarks from separate searches locally and follows the visible job", async ({
  page,
}) => {
  const profile = {
    targetRole: "Backend Engineer",
    years: 2,
    skills: ["Python", "SQL", "Docker"],
  };
  const created = "2026-12-31T02:00:00Z";
  const raw: Job[] = [
    {
      title: "Backend Engineer",
      company: "Juniper",
      location: "Hyderabad",
      workMode: "remote",
      experienceText: "2 years",
      minYears: 2,
      requiredSkills: ["Python", "SQL", "RAG"],
      url: "https://example.org/first",
    },
    {
      title: "API Developer",
      company: "Coral",
      location: "Pune",
      workMode: "hybrid",
      experienceText: "3 years",
      minYears: 3,
      requiredSkills: ["Python", "Docker", "MCP", "Redis"],
      url: "https://example.org/second",
    },
    ...Array.from({ length: 5 }, (_, i) => ({
      title: "Support Engineer " + i,
      company: "Delta",
      location: "Pune",
      requiredSkills: ["Python"],
      url: "https://example.org/test" + i,
    })),
  ];
  const seed: Turn = {
    created,
    id: crypto.randomUUID(),
    question: "Backend jobs",
    answer: "My shortlist",
    topic: "Jobs",
    jobs: rank(profile, raw),
    shortlistSize: 7,
    profile,
  };
  const previous: Turn = {
    ...seed,
    created: "2026-12-30T01:00:00Z",
    id: "past",
    profile: undefined,
    jobs: [
      {
        job: raw[1],
        experience: "unknown",
        group: "search",
        matched: [],
        unverified: [],
      },
    ],
  };
  // The earlier search is the only source for the second bookmark.
  seed.jobs = seed.jobs!.filter((x) => x.job.url !== raw[1].url);
  seed.shortlistSize = 6;
  const history = [seed];
  const posts: unknown[] = [];
  await page.addInitScript(() => localStorage.setItem("thread", "current"));
  await page.route("**/api/threads", (route) =>
    route.fulfill({
      json: {
        threads: [
          { id: "current", title: "Current", turns: history, updated: created },
          {
            id: "prior",
            title: "Earlier",
            turns: [previous],
            updated: previous.created,
          },
        ],
        saved: raw.slice(0, 3).map((j) => j.url),
        jobs: true,
        gemini: true,
        staff: false,
      },
    }),
  );
  await page.route("**/api/turns", (route) => {
    const body = route.request().postDataJSON();
    posts.push(body);
    if (!body.jobView || body.allowModel) return route.abort();
    const answer = answerListing(body.question, history, body.jobView);
    history.push({ ...answer, id: body.id, question: body.question, created });
    return route.fulfill({
      json: {
        id: "current",
        title: "Current",
        turns: history,
        updated: created,
      },
    });
  });
  await page.setViewportSize({ width: 1366, height: 890 });
  await page.goto("/");
  await page.getByRole("button", { name: "Career planner" }).click();
  await page
    .getByLabel("Learning goal")
    .selectOption({ label: "API Developer · Coral" });
  await expect(page.getByRole("dialog")).toContainText(
    "2 of 4 target skills confirmed",
  );
  await expect(page.getByRole("dialog")).toContainText(
    "No verified curriculum activity for Redis",
  );
  await expect(
    page.getByRole("link", { name: "Original listing" }),
  ).toHaveAttribute("href", raw[1].url);
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Saved jobs 3" }).click();
  const dialog = page.getByRole("dialog");
  const traffic: string[] = [];
  page.on("request", (r) => traffic.push(r.url()));
  const compare = dialog.getByRole("button", { name: "Compare", exact: true });
  await expect(compare).toBeDisabled();
  await dialog
    .getByRole("button", { name: /Compare Backend Engineer/ })
    .click();
  await dialog.getByRole("button", { name: /Compare API Developer/ }).click();
  await expect(
    dialog.getByRole("button", { name: /Compare Support Engineer/ }),
  ).toBeDisabled();
  await compare.click();
  await expect(dialog.getByLabel(/Skills,/)).toHaveValue("Python, SQL, Docker");
  await dialog.getByRole("button", { name: "Compare these jobs" }).click();
  await expect(
    dialog.getByText(/Review Backend Engineer at Juniper first/),
  ).toBeVisible();
  await expect(dialog.getByRole("table")).toContainText("1 year below");
  await expect(dialog.getByRole("table")).toContainText("MCP, Redis");
  await expect(
    dialog.getByRole("link", { name: /API Developer/ }),
  ).toHaveAttribute("href", raw[1].url);
  await expect(dialog).toContainText("Week 4");
  await expect(dialog).toContainText("MCP Toolbox");
  await expect(dialog).toContainText(
    "No verified curriculum activity for Redis",
  );
  await expect(dialog.getByRole("link", { name: /p\. 6/ })).toBeVisible();
  for (const width of [1366, 390, 320]) {
    await page.setViewportSize({ width, height: width === 320 ? 690 : 900 });
    expect(
      await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth),
    ).toBe(true);
    await page.screenshot({ path: "tmp/compare-" + width + ".png" });
  }
  await dialog.getByRole("button", { name: "Edit profile" }).click();
  await dialog.getByLabel(/Skills,/).fill("Docker, MCP, Redis");
  await dialog.getByLabel(/Years of experience/).fill("3");
  await dialog.getByRole("button", { name: "Compare these jobs" }).click();
  await expect(dialog).toContainText("Review API Developer at Coral first");
  await page.keyboard.press("Escape");
  await page.setViewportSize({ width: 1366, height: 890 });
  const ask = async (text: string) => {
    const input = page.getByLabel("Message Compass");
    await input.fill(text);
    await input.press("Enter");
  };
  const cards = page.locator(".joblist article");
  await expect(cards).toHaveCount(3);
  await ask("Show more");
  await expect(cards).toHaveCount(6);
  expect(traffic.filter((url) => url.includes("/api/"))).toEqual([]);
  await page.getByLabel("Filter results").fill("Pune");
  await expect(cards.first()).toContainText("Support Engineer 0");
  await ask("Why this job?");
  await expect(page.locator(".answer").last()).toContainText(
    "Support Engineer 0",
  );
  await ask("Tell me about job 2");
  await expect(page.locator(".answer").last()).toContainText(
    "Support Engineer 1",
  );
  await ask("Is it remote?");
  await expect(page.locator(".answer").last()).toContainText(
    "Pune · Work mode not listed",
  );
  await expect(
    page.getByRole("link", { name: /Open original listing/ }).last(),
  ).toHaveAttribute("href", raw[3].url);
  expect(posts).toHaveLength(3);
  expect(posts[0]).toMatchObject({
    allowModel: false,
    jobView: { turnId: seed.id, visible: [1, 2, 3] },
  });
  history.push({
    id: crypto.randomUUID(),
    created,
    topic: "Jobs",
    question: "Find new jobs",
    answer: "Which keyword?",
    awaitingKeyword: true,
  });
  await page.reload();
  await expect(cards).toHaveCount(3);
  await expect(
    page.getByRole("button", { name: "Ask about this job" }),
  ).toHaveCount(0);
});
test("ranked cards explain a stretch and combine match, city and mode filters", async ({
  page,
}) => {
  const profile = {
    skills: ["Python", "SQL", "Docker", "Excel"],
    years: 1.5,
    targetRole: "Backend Developer",
  };
  const base = {
    title: "Backend Engineer",
    company: "Example Labs",
    location: "Bengaluru",
    workMode: "remote" as const,
    requiredSkills: ["Python", "SQL", "Docker", "MCP"],
    minYears: 1,
    experienceText: "1 year",
  };
  const jobs = rank(profile, [
    { ...base, url: "https://example.org/1" },
    {
      ...base,
      title: "Support Associate",
      url: "https://example.org/2",
      requiredSkills: ["Excel"],
    },
    {
      ...base,
      title: "API Developer",
      url: "https://example.org/3",
      minYears: 2,
      experienceText: "2 years",
    },
    {
      ...base,
      title: "Python Engineer",
      url: "https://example.org/4",
      requiredSkills: ["Java"],
    },
    {
      ...base,
      title: "Backend Developer",
      url: "https://example.org/5",
      minYears: 4,
      experienceText: "4 years",
      location: "Pune",
      workMode: "hybrid",
    },
  ]);
  const created = new Date().toISOString();
  const question = "Match my resume to Backend Developer jobs";
  const turn = {
    topic: "Jobs",
    question,
    answer: "I ranked the listings by skills, role and experience.",
    id: "test",
    profile,
    jobs,
    created,
  };
  await page.addInitScript(() => localStorage.setItem("thread", "example"));
  await page.route("**/api/threads", (r) =>
    r.fulfill({
      json: {
        threads: [
          { id: "example", title: question, updated: created, turns: [turn] },
        ],
        saved: [],
        gemini: false,
        staff: false,
        jobs: true,
      },
    }),
  );
  for (const width of [1366, 390, 320]) {
    await page.setViewportSize({ width, height: width === 320 ? 690 : 844 });
    await page.goto("/");
    const list = page.locator(".joblist");
    const cards = list.locator("article");
    await expect(cards).toHaveCount(3);
    await expect(cards.first()).toContainText("Role match");
    await expect(cards.nth(1)).toContainText("6 months below");
    await expect(cards.nth(2)).toContainText("Transferable skills");
    await list.getByRole("button", { name: /Stretch 2/ }).click();
    await expect(cards).toHaveCount(2);
    await list.getByLabel("Work mode").selectOption("remote");
    await list.getByLabel("Filter results").fill("Bangalore");
    await expect(cards).toHaveCount(1);
    await expect(cards.getByRole("link")).toHaveAttribute(
      "href",
      "https://example.org/3",
    );
    await cards.locator("summary").click();
    await expect(cards).toContainText("at most one year");
    await expect(cards).toContainText("0 / 15");
    await expect(cards).toContainText("Where can I learn MCP?");
    await expect(cards.locator(".matchReason")).toBeInViewport({ ratio: 0.99 });
    expect(await list.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
      true,
    );
    await page.screenshot({ path: "tmp/phase3-" + width + ".png" });
    await list.getByLabel("Filter results").fill("Pune");
    await expect(cards).toHaveCount(0);
    await list.getByText("Clear filters").click();
    await expect(cards).toHaveCount(3);
    await list.getByRole("button", { name: /Limited evidence 1/ }).click();
    await expect(cards).toHaveCount(1);
    await expect(cards).toContainText("Limited evidence");
  }
});
const fictionalResume =
  "Fictional Backend Engineer. 2 years of experience. B.Tech. Python, SQL, FastAPI, Docker.";
test("successive PDF previews leave chat available and reject invalid PDFs", async ({
  page,
  request,
}) => {
  await page.setContent(
    "<p>" +
      fictionalResume +
      " React.js, ReactJS, NodeJS, K8s. No experience with MongoDB.</p>",
  );
  const buffer = await page.pdf();
  for (let i = 0; i < 3; i++) {
    const response = await request.post("/api/preview", {
      multipart: {
        file: { name: "example.pdf", mimeType: "application/pdf", buffer },
      },
    });
    expect(response.status()).toBe(200);
    const skills = (await response.json()).skills;
    expect(skills).toEqual(
      expect.arrayContaining(["Python", "React", "Node.js", "Kubernetes"]),
    );
    expect(skills).not.toContain("MongoDB");
    expect(skills).not.toContain("React.js");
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
  await page.getByLabel(/Skills,/).fill("Python");
  await page.getByLabel("Target role").fill("demo@example.org");
  await page.getByRole("button", { name: "Confirm and search jobs" }).click();
  await expect(page.getByRole("alert")).toContainText("Remove email");
  await page.keyboard.press("Escape");
  await page.setViewportSize({ width: 1280, height: 800 });
  const input = page.getByLabel("Message Compass");
  await input.fill("Which week covers MCP?");
  await input.press("Enter");
  await expect(page.locator(".answer")).toContainText("Week 6");
  await page.getByLabel("Chat options").click();
  await page.getByText("Delete all chats", { exact: true }).click();
  await page.getByText("Permanently delete all").click();
  await expect(page.getByText("No chats yet")).toBeVisible();
  await page.reload();
  await expect(page.getByText("No chats yet")).toBeVisible();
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
    await expect(page.locator(".answer").last()).toContainText("₹4,940");
    const comparison = page.locator("details.sources").last();
    await comparison.locator("summary").click();
    await expect(comparison).toContainText("₹20,060");
    await expect(comparison).toContainText("₹25,000");
    await expect(comparison).toContainText("p. 7");
    await comparison.locator("summary").click();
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
test("the gateway notice and browser preference work without a real key", async ({
  page,
}) => {
  await page.route("**/api/threads", async (route) => {
    const response = await route.fetch();
    await route.fulfill({
      response,
      json: {
        ...(await response.json()),
        gemini: true,
        gateway: true,
        model: "gemini-3.5-flash-lite",
      },
    });
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByText(/AI requests are logged/).click();
  await expect(page.getByText("gemini-3.5-flash-lite")).toBeVisible();
  await page.screenshot({ path: "tmp/ai-settings.png" });
  await page.getByRole("checkbox", { name: /Use Gemini/ }).uncheck();
  await page.reload();
  await expect(page.getByText(/Gemini is off/)).toBeVisible();
  const request = page.waitForRequest((r) => r.url().endsWith("/api/turns"));
  await page.getByRole("button", { name: /Explore programs/ }).click();
  expect((await request).postDataJSON().allowModel).toBe(false);
  await expect(page.getByText(/six-week live program/)).toBeVisible();
});
test("Gemini totals retain sub-microdollar precision and separate partial costs", async ({
  page,
}) => {
  const created = new Date().toISOString();
  const model = "gemini-3.5-flash-lite";
  await page.route("**/api/threads", (route) =>
    route.fulfill({
      json: { threads: [], saved: [], gemini: true, gateway: true, model },
    }),
  );
  await page.route("**/api/turns", (route) => {
    const body = route.request().postDataJSON();
    return route.fulfill({
      json: {
        id: body.threadId,
        updated: created,
        title: body.question,
        turns: [
          {
            id: body.id,
            question: body.question,
            topic: "Careers",
            created,
            answer: "It checks capacitor labels.",
            meter: [
              {
                stage: "Knowledge",
                model,
                input: 295,
                output: 192,
                thinking: 0,
                nano: 568500,
              },
              {
                stage: "Sentiment",
                model,
                input: 0,
                output: 0,
                thinking: 0,
                nano: null,
                failure: "unavailable",
              },
            ],
          },
        ],
      },
    });
  });
  await page.goto("/");
  await page
    .getByRole("button", { name: "How is computer vision used?" })
    .click();
  await page.getByRole("button", { name: /Gemini · 487 tokens/ }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Partial · $0.0005685");
  await expect(dialog).toContainText("Cost unknown");
  await page.getByLabel("Close dialog").click();
  await page.getByRole("button", { name: "Analytics" }).click();
  await expect(page.getByText("1 of 1 flagged")).toBeVisible();
  await expect(page.getByText("0 of 1 flagged")).toBeVisible();
  await page.getByText("Gemini checks").scrollIntoViewIfNeeded();
  await page.screenshot({ path: "tmp/diagnostics.png" });
  const download = page.waitForEvent("download");
  await page.getByText("Export CSV").click();
  const csv = await (await download).createReadStream();
  let report = "";
  for await (const chunk of csv) report += chunk;
  expect(report).toContain('"0.0005685","partial"');
  expect(report).toContain('"ok","unavailable"');
  expect(report).not.toContain("capacitor");
});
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
  const list = page.locator(".joblist").last();
  const reason = list.locator(".matchReason").first();
  await reason.locator("summary").click();
  await expect(reason).toContainText("/ 60");
  await expect(reason).toContainText("/ 25");
  await expect(reason).toContainText("/ 15");
  await page.screenshot({ path: "tmp/jobs.png" });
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
  await page.getByLabel("Message Compass").fill("Only in Bangalore");
  await page.getByLabel("Send message").click();
  await expect(
    page.getByText(
      /Showing only remote listings in Bengaluru|explicitly match remote in Bengaluru/,
    ),
  ).toBeVisible();
  await page.getByLabel("Message Compass").fill("Clear filters");
  await page.getByLabel("Send message").click();
  await expect(page.getByText(/ranked the listings/)).toHaveCount(2);
  await expect(
    page.locator(".joblist").last().locator(".matchReason").first(),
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
test("resume preview keeps technical evidence and rejects ordinary or negated words", async ({
  page,
  request,
}) => {
  async function preview(text: string) {
    await page.setContent("<p>" + text + "</p>");
    const res = await request.post("/api/preview", {
      multipart: {
        file: {
          name: "fictional.pdf",
          mimeType: "application/pdf",
          buffer: await page.pdf(),
        },
      },
    });
    expect(res.status()).toBe(200);
    return res.json();
  }
  const p = await preview(
    "B.E. Computer Science. 18 months of experience. I go to the office for go-to-market work. I have never worked with Kubernetes, but I use Docker. Skills: Vue.js, Node.js, JS, TS.",
  );
  expect(p.skills).not.toContain("Go");
  expect(p.skills).not.toContain("Kubernetes");
  expect(p.skills).toEqual(
    expect.arrayContaining([
      "JavaScript",
      "TypeScript",
      "Docker",
      "Node.js",
      "Vue",
    ]),
  );
  expect(p.education).toBe("B.E.");
  expect(p.years).toBe(1.5);
  const q = await preview(
    "Skills: Go, SQL. Built APIs using Go. No experience with MongoDB or AWS. I plan to learn React.",
  );
  expect(q.skills).toEqual(["Go", "SQL"]);
});
test("a dropped first reply is recovered from history without another POST", async ({
  page,
}) => {
  await page.goto("/");
  let sent = 0;
  await page.route("**/api/turns", async (route) => {
    sent++;
    await route.fetch();
    await route.abort("failed");
  });
  await page.getByRole("button", { name: /Explore programs/ }).click();
  await expect(page.getByText(/six-week live program/)).toBeVisible();
  expect(sent).toBe(1);
  await page.reload();
  await expect(page.locator(".answer")).toHaveCount(1);
});
test("a saved week survives reload and clears after a topic change", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const ask = async (question: string, fact: RegExp) => {
    const input = page.getByLabel("Message Compass");
    await input.fill(question);
    await input.press("Enter");
    await expect(page.locator(".answer").last()).toContainText(fact);
  };
  await ask("Which week covers MCP?", /Week 6/);
  await page.reload();
  await expect(page.locator(".answer")).toHaveCount(1);
  await ask("What do we build that week?", /MCP Toolbox/);
  const source = page.locator("details.sources").last();
  await source.locator("summary").click();
  await expect(source).toContainText("p. 6");
  await expect(source).toContainText("MCP Toolbox");
  await expect(source).not.toContainText("Week 1");
  await page.screenshot({ path: "tmp/phase2-citation.png" });
  await ask("Who is the founder?", /Vijender/);
  await ask("What do we build that week?", /Which week/);
});
test("manual retry keeps both IDs when the history check is offline", async ({
  page,
}) => {
  await page.goto("/");
  const ask = page.getByLabel("Message Compass");
  await page.getByRole("button", { name: /Explore programs/ }).click();
  await expect(page.locator(".answer")).toHaveCount(1);
  const payloads: { id: string; threadId: string }[] = [];
  await page.route("**/api/threads", (route) => route.abort());
  await page.route("**/api/turns", async (route) => {
    payloads.push(route.request().postDataJSON());
    const r = await route.fetch();
    if (payloads.length === 1) await route.abort();
    else await route.fulfill({ response: r });
  });
  await ask.fill("Compare Accelerator plans");
  await ask.press("Enter");
  await expect(page.getByRole("alert")).toBeVisible();
  await ask.press("Enter");
  await expect(page.locator(".answer")).toHaveCount(2);
  expect(payloads[1]).toEqual(payloads[0]);
  await ask.fill("Compare Accelerator plans");
  await ask.press("Enter");
  await expect(page.locator(".answer")).toHaveCount(3);
  expect(payloads[2].id).not.toBe(payloads[0].id);
});
test("mobile retry reuses the reviewed profile without uploading a file again", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.setContent(
    "<p>Example Applicant. Python, Docker. 5 months of experience.</p>",
  );
  const buffer = await page.pdf();
  await page.goto("/");
  let uploads = 0;
  page.on("request", (r) => {
    if (r.url().endsWith("/api/preview")) uploads++;
  });
  await page.locator("input[type=file]").setInputFiles({
    name: "example.pdf",
    mimeType: "application/pdf",
    buffer,
  });
  await expect(
    page.getByText(/Resume says “5 months of experience”/),
  ).toBeVisible({
    timeout: 12000,
  });
  await expect(page.getByLabel(/Skills,/)).toHaveValue("Python, Docker");
  await page.screenshot({ path: "tmp/phase1-preview.png" });
  await expect(page.getByText(/For matching · 5 months/)).toBeVisible();
  const attempts: unknown[] = [];
  await page.route("**/api/turns", async (route) => {
    const body = route.request().postDataJSON();
    attempts.push(body);
    if (attempts.length === 1) return route.abort();
    await route.fulfill({
      json: {
        id: body.threadId,
        title: body.question,
        updated: new Date().toISOString(),
        turns: [
          {
            id: body.id,
            question: body.question,
            answer: "Test profile received",
            topic: "Jobs",
            created: new Date().toISOString(),
          },
        ],
      },
    });
  });
  await page.getByText("Confirm and search jobs").click();
  const retry = page.getByRole("button", { name: "Retry profile search" });
  await expect(retry).toBeVisible();
  await page.screenshot({ path: "tmp/phase1-retry.png" });
  await retry.click();
  await expect(page.getByText("Test profile received")).toBeVisible();
  expect(attempts).toHaveLength(2);
  expect(attempts[1]).toEqual(attempts[0]);
  expect(uploads).toBe(1);
  expect(JSON.stringify(attempts)).not.toMatch(
    /experienceEvidence|Example Applicant|Resume says/,
  );
  expect(attempts[1]).toMatchObject({
    candidate: { skills: ["Python", "Docker"], years: 0.42 },
  });
});
