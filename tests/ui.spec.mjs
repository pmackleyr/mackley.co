import { expect, test } from "@playwright/test";

const retailCheckout = "https://buy.stripe.com/14A9AT8eZ6EGdd26amdwc06";

test("checkout and photos remain usable without JavaScript", async ({ browser }) => {
  for (const viewport of [{ width: 320, height: 568 }, { width: 390, height: 844 }, { width: 1440, height: 1000 }]) {
    const page = await browser.newPage({ viewport, javaScriptEnabled: false });
    for (const route of ["/", "/neti/"]) {
      await page.goto(route);
      await expect(page.locator("h1")).toBeVisible();
      const buy = page.locator(viewport.width > 800 ? ".header-buy" : ".buy");
      await expect(buy).toHaveAttribute("href", retailCheckout);
      await expect(buy).toBeInViewport();
      const image = page.getByRole("img", { name: /hand-shaped copper neti pot/i });
      await expect.poll(() => image.evaluate(node => node.naturalWidth)).toBeGreaterThan(0);
      expect(await page.locator("html").evaluate(html => html.scrollWidth)).toBe(viewport.width);
    }
    await page.close();
  }
});

test("three text sizes, aligned product copy and responsive navigation", async ({ page }) => {
  for (const width of [320, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/");
    await page.evaluate(() => document.fonts.ready);
    await page.emulateMedia({ colorScheme: "dark" });
    await expect(page.locator("body")).toHaveCSS("background-color", "rgb(255, 255, 255)");
    await expect(page.locator('.voice[aria-hidden="false"]')).toHaveCount(2);
    const sizes = await page.locator("body *").evaluateAll(elements => elements
      .filter(el => el.getClientRects().length && [...el.childNodes].some(node => node.nodeType === 3 && node.textContent.trim()))
      .map(el => getComputedStyle(el).fontSize));
    expect(new Set(sizes).size).toBe(3);
    const edges = await page.locator(".what-title, .offer, h1, .description, .specs").evaluateAll(elements =>
      elements.map(el => Math.round(el.getBoundingClientRect().left)));
    expect(edges).toHaveLength(5);
    expect(new Set(edges).size).toBe(1);
    expect(await page.locator("html").evaluate(el => el.scrollWidth)).toBe(width);
    await expect(page.locator(".masthead nav a")).toHaveCount(6);
    await expect(page.locator(".manifesto strong")).toHaveText(["REVOLUTION", "WHO", "YOU"]);
    await expect(page.locator(".footer nav a")).toHaveText(["Contact", "Privacy", "Terms"]);
    for (const section of [".story .reader", "#breath"]) {
      const reader = page.locator(section);
      await expect(reader.locator(".voice")).toHaveCount(28);
      expect(new Set(await reader.locator(".voice blockquote").allTextContents()).size).toBe(28);
      await expect(reader.locator(".face:visible")).toHaveCount(1);
      await expect(reader.locator(".face:visible")).toHaveCSS("width", width <= 600 ? "54px" : "60px");
      await expect(reader.locator("blockquote:visible")).toHaveCount(1);
      await expect(reader.locator("blockquote:visible")).toHaveCSS("color", "rgb(153, 23, 71)");
    }
    expect(new Set(await page.locator(".voice blockquote").allTextContents()).size).toBe(28);
  }
});

test("either reader can cycle through every profile without showing a simultaneous duplicate", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const readers = page.locator(".reader");
  const active = '.voice[aria-hidden="false"] figcaption';
  for (const reader of await readers.all()) {
    const names = new Set();
    for (let i = 0; i < 28; i++) {
      names.add(await reader.locator(active).innerText());
      expect(new Set(await readers.locator(active).allInnerTexts()).size).toBe(2);
      await reader.getByRole("button", { name: "Next passage" }).click();
    }
    expect(names.size).toBe(28);
  }
  expect(await page.locator("[id]").evaluateAll(nodes => new Set(nodes.map(el => el.id)).size === nodes.length)).toBe(true);
});

test("one-time offer, packaging, price and terms agree", async ({ page }) => {
  await page.goto("/neti/?ref=teacher");
  await expect(page).toHaveURL(/\/\?ref=teacher#pot$/);
  await expect(page.locator(".specs")).toContainText("400 mL · Microfiber towel included");
  for (const selector of [".header-buy", ".buy"]) {
    await expect(page.locator(selector)).toContainText("$60");
    await expect(page.locator(selector)).toHaveAttribute("href", retailCheckout);
  }
  await expect(page.locator("[data-amazon]")).toBeHidden();
  await page.getByText("Where do you ship, and can I return it?", { exact: true }).click();
  await page.getByRole("link", { name: "Read delivery and return details" }).click();
  await expect(page).toHaveURL(/\/policies\/#returns$/);
  await expect(page.locator("#returns")).toBeVisible();
  await expect(page.getByText(/Earlier orders remain covered/)).toBeVisible();
  await expect(page.getByText(/We will arrange a replacement or refund/)).toBeVisible();
  expect(await page.content()).not.toMatch(/delivery (?:is )?included|change-of-mind returns/i);
});

test("film controls, keyboard FAQ and the Stripe handoff work", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Show the inside scene" }).click();
  await expect(page.locator(".manifesto .show")).toHaveText("From WHO you are inside,");
  await page.getByRole("button", { name: "Show the outside scene" }).click();
  await expect(page.locator(".manifesto .show")).toHaveText("to what YOU do outside.");
  await expect(page.locator(".scene-controls button")).toHaveCount(3);
  await page.getByRole("navigation", { name: "Primary" }).getByRole("link", { name: "What" }).click();
  await expect(page).toHaveURL(/#what$/);
  await page.getByRole("link", { name: "Watch how" }).click();
  await expect(page).toHaveURL(/#how$/);
  await expect(page.locator("#how video")).toBeInViewport();
  await expect(page.locator("#how video")).toHaveJSProperty("paused", true);
  const faq = page.locator(".guide");
  const question = faq.getByText("What water and salt should I use?", { exact: true });
  const answer = faq.getByText(/Use distilled or sterile water/);
  await question.focus();
  await question.press("Enter");
  await expect(answer).toBeVisible();
  await expect(answer).toContainText("measured nasal saline mix");
  await question.press("Space");
  await expect(answer).toBeHidden();
  await faq.getByText("How do I clean and dry it?", { exact: true }).click();
  await expect(faq.getByText(/included microfiber towel/)).toBeVisible();
  await expect(faq.getByText(/lemon juice can brighten the outside/)).toBeVisible();

  const checkoutRequest = page.waitForRequest(retailCheckout);
  await page.route(retailCheckout, (route) => route.fulfill({ body: "Mock Stripe checkout" }));
  await page.locator(".buy").click();
  await checkoutRequest;
  await expect(page).toHaveURL(retailCheckout);
});

test("legacy product routes reach the neti pot and support reaches the FAQ", async ({ page }) => {
  for (const route of ["/product/", "/icanchange/", "/intake/", "/spray-intake/", "/deeper/"]) {
    await page.goto(route);
    await expect(page).toHaveURL(/\/#pot$/);
  }
  await page.goto("/support/");
  await expect(page).toHaveURL(/\/#faq$/);
  await expect(page.getByRole("heading", { name: "FAQ" })).toBeVisible();
});

test("dashboard exposes purchases, click conversion, and customer state", async ({ page }, testInfo) => {
  await page.goto("/dashboard/", { waitUntil: "networkidle" });
  await expect(page.getByText("Purchases", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("Get Prescription clicks", { exact: true })).toBeVisible();
  await expect(page.getByRole("columnheader", { name: "Name" })).toBeVisible();
  await expect(page.getByRole("columnheader", { name: "Contact" })).toBeVisible();
  await expect(page.getByRole("columnheader", { name: "Where" })).toBeVisible();
  await expect(page.locator("#people-rows").getByText("Avery Reed", { exact: true })).toBeVisible();

  const snapshot = JSON.parse(await page.evaluate(() => window.render_app_to_text()));
  expect(snapshot.kpis.purchases).toBe(61);
  expect(snapshot.kpis.netiPotsIncluded).toBe(2);
  expect(snapshot.funnel.map((stage) => stage.label)).toEqual([
    "Landing sessions",
    "Get Prescription clicks",
    "Survey submissions",
    "Purchases"
  ]);
  expect(snapshot.funnel.some((stage) => /neti/i.test(stage.label))).toBe(false);
  expect(snapshot.peopleCount).toBe(12);
  await testInfo.attach("dashboard.png", {
    body: await page.screenshot({ fullPage: true }),
    contentType: "image/png"
  });
});
