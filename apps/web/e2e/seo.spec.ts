import { expect, test } from "@playwright/test";

/** Public pages for search (D130): one H1, own description, canonical, share image, structured data. */
const PAGES = [
  { path: "/", h1: /Your books\./ },
  { path: "/features", h1: /A reading room for/ },
  { path: "/epub-reader", h1: /Read EPUB books online/ },
  { path: "/pdf-reader", h1: /Read PDF books online/ },
] as const;

for (const { path, h1 } of PAGES) {
  test(`${path} has its title, share image and structured data`, async ({ page, request }) => {
    await page.goto(path);
    await expect(page.locator("h1")).toHaveCount(1);
    await expect(page.locator("h1")).toHaveText(h1);

    const description = await page.locator('meta[name="description"]').getAttribute("content");
    expect(description?.length).toBeGreaterThan(50);
    const canonical = await page.locator('link[rel="canonical"]').getAttribute("href");
    expect(new URL(canonical!).pathname).toBe(path);
    await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute(
      "content",
      "summary_large_image",
    );

    const image = await page.locator('meta[property="og:image"]').first().getAttribute("content");
    await expect(page.locator('meta[property="og:image:width"]').first()).toHaveAttribute(
      "content",
      "1200",
    );
    const response = await request.get(new URL(image!).pathname);
    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]).toBe("image/png");

    const jsonLd = JSON.parse(
      (await page.locator('script[type="application/ld+json"]').textContent()) ?? "{}",
    );
    const types = (jsonLd["@graph"] as Array<{ "@type": string }>).map((node) => node["@type"]);
    expect(types).toContain("WebApplication");
    if (path === "/epub-reader" || path === "/pdf-reader") {
      expect(types).toContain("FAQPage");
    }
  });
}

test("sitemap and robots list the search pages; shelves stay out", async ({ request }) => {
  const sitemap = await (await request.get("/sitemap.xml")).text();
  for (const path of ["/features", "/epub-reader", "/pdf-reader"]) {
    expect(sitemap).toContain(`${path}</loc>`);
  }
  expect(sitemap).not.toContain("/u/");
  const robots = await (await request.get("/robots.txt")).text();
  expect(robots).toContain("Allow: /epub-reader");
  expect(robots).toContain("Disallow: /library");
});

test("search pages fit a phone, link to each other, and answer questions", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto("/epub-reader");
  await page.addStyleTag({ content: "nextjs-portal { display: none }" });
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);

  const question = page.getByText("Which EPUB files can I read?");
  await question.click();
  await expect(page.getByText(/EPUB files without DRM, up to 50 MB/)).toBeVisible();

  await page.getByRole("button", { name: "Open navigation menu" }).click();
  const pages = page.getByRole("navigation", { name: "Readshelf pages" });
  await expect(pages.getByRole("link", { name: "EPUB reader" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await pages.getByRole("link", { name: "PDF reader" }).click();
  await expect(page).toHaveURL(/\/pdf-reader$/);
  await expect(
    page.getByRole("heading", { level: 1, name: /Read PDF books online/ }),
  ).toBeVisible();

  const footer = page.getByRole("navigation", { name: "Product" });
  await expect(footer.getByRole("link", { name: "Features" })).toHaveAttribute("href", "/features");
});
