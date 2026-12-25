import { describe, expect, it, vi } from "vitest";
import { EpubAssets, assetType, resolveBookPath } from "@/components/reader/epub-assets";
import { swipeTurn } from "@/components/reader/epub-input";
import { chapterCsp, classifyBookLink, sanitizeChapter } from "@/components/reader/epub-safety";
import type { ChapterContext } from "@/components/reader/epub-safety";

const context: ChapterContext = {
  url: "/OPS/one.xhtml",
  chapterHref: (path) => (path.startsWith("/OPS/t") ? path.slice(5) : null),
  assetUrl: async (path) => `blob:${path}`,
  stylesheet: async (path) => `/* ${path} */`,
  css: async (text) => text,
  appOrigin: "https://readshelf.test",
};

describe("classifyBookLink", () => {
  it("keeps chapters, web pages and mail", () => {
    expect(classifyBookLink("two.xhtml#p%203", context)).toEqual({
      kind: "internal",
      target: "two.xhtml#p 3",
    });
    expect(classifyBookLink("https://example.com/a", context)).toEqual({
      kind: "external",
      href: "https://example.com/a",
    });
    expect(classifyBookLink("mailto:a@example.com", context)?.kind).toBe("external");
  });

  it.each([
    "javascript:alert(1)",
    " \u0001java\nscript:alert(1)",
    "data:text/html,<script>1</script>",
    "blob:https://readshelf.test/id",
    "file:///etc/passwd",
    "evil.svg",
    "/api/v1/books",
    "https://readshelf.test/settings",
    "intent://x",
  ])("drops %j", (href) => {
    expect(classifyBookLink(href, context)).toBeNull();
  });
});

describe("sanitizeChapter", () => {
  const clean = async (body: string) => {
    const doc = await sanitizeChapter(`<html><head></head><body>${body}</body></html>`, context);
    return doc.body;
  };

  it("replaces active elements one for one, so saved places still match", async () => {
    const body = await clean(
      `<p>a</p><script>1</script><iframe srcdoc="x"></iframe><form action="/x"><p>b</p></form><p id="c">c</p>`,
    );
    expect(body.children).toHaveLength(5);
    expect(body.children[4]?.id).toBe("c");
    expect(body.querySelector("script, iframe, form")).toBeNull();
    expect(body.textContent).toBe("abc");
  });

  it("removes handlers and unsafe addresses", async () => {
    const body = await clean(
      `<p onclick="x()" class="k">a</p><img src="pic.png" onerror="x()" name="body"><img src="https://evil.test/a.png"><a href="javascript:x()">j</a><a href="two.xhtml">t</a>`,
    );
    expect(body.innerHTML).not.toMatch(/onclick|onerror|javascript|evil|name=/);
    expect(body.querySelector("p")?.className).toBe("k");
    expect(body.querySelector("img")?.getAttribute("src")).toBe("blob:/OPS/pic.png");
    const [dead, chapter] = body.querySelectorAll("a");
    expect(dead?.hasAttribute("href")).toBe(false);
    expect(chapter?.hasAttribute("href")).toBe(false);
    expect(chapter?.getAttribute("data-rs-link")).toBe("two.xhtml");
  });
});

describe("EpubAssets", () => {
  const files: Record<string, string> = {
    "OPS/a.css": `@import "a.css"; @import url(https://evil.test/x.css); p{background:url("i/p.png")} a:link{color:red}`,
    "OPS/i/p.png": "png",
    "OPS/evil.svg": "<svg/>",
    "OPS/page.html": "<html/>",
  };
  const zip = {
    file: (name: string) =>
      name in files
        ? {
            async: (async (type: string) =>
              type === "uint8array"
                ? new TextEncoder().encode(files[name])
                : type === "base64"
                  ? btoa(files[name] ?? "")
                  : files[name]) as never,
          }
        : null,
  };

  it("gives blob addresses only to passive types", async () => {
    const assets = new EpubAssets(() => zip, () => "text/html");
    expect(await assets.url("/OPS/i/p.png")).toMatch(/^blob:/);
    expect(await assets.url("/OPS/evil.svg")).toMatch(/^data:image\/svg\+xml;base64,/);
    expect(await assets.url("/OPS/page.html")).toMatch(/^data:application\/octet-stream;/);
    expect(await assets.url("/OPS/missing.png")).toBeNull();
    expect(assetType("a.png", "text/html")).toBe("image/png");
  });

  it("resolves CSS files, stops self-imports and drops outside addresses", async () => {
    const assets = new EpubAssets(() => zip);
    const css = (await assets.stylesheet("/OPS/a.css"))!;
    expect(css).not.toContain("evil.test");
    expect(css).toMatch(/background:url\("blob:/);
    expect(css).toContain("[data-rs-link]");
  });

  it("frees every blob when the book closes", async () => {
    const revoke = vi.spyOn(URL, "revokeObjectURL");
    const assets = new EpubAssets(() => zip);
    const url = await assets.url("/OPS/i/p.png");
    assets.dispose();
    expect(revoke).toHaveBeenCalledWith(url);
    expect(await assets.url("/OPS/i/p.png")).toBeNull();
    revoke.mockRestore();
  });

  it("resolves paths inside the archive only", () => {
    expect(resolveBookPath("../i/a%20b.png", "/OPS/x/one.xhtml")?.path).toBe("/OPS/i/a b.png");
    expect(resolveBookPath("//evil.test/a", "/OPS/one.xhtml")).toBeNull();
  });
});

it("the chapter policy forbids scripts, frames and outside files", () => {
  const policy = chapterCsp("https://readshelf.test");
  expect(policy).toContain("default-src 'none'; script-src 'none'");
  expect(policy).toContain("frame-src 'none'");
  expect(policy).not.toMatch(/https?:(?!\/\/readshelf\.test)/);
});

describe("swipeTurn", () => {
  const at = (x: number, y: number, time = 0) => ({ x, y, time });
  it("turns forward against the reading direction", () => {
    expect(swipeTurn(at(300, 100), at(200, 110, 200), "ltr")).toBe(1);
    expect(swipeTurn(at(200, 100), at(300, 110, 200), "ltr")).toBe(-1);
    expect(swipeTurn(at(200, 100), at(300, 110, 200), "rtl")).toBe(1);
  });
  it("ignores short, slow and vertical moves", () => {
    expect(swipeTurn(at(300, 100), at(280, 100, 100), "ltr")).toBe(0);
    expect(swipeTurn(at(300, 100), at(200, 100, 2000), "ltr")).toBe(0);
    expect(swipeTurn(at(300, 100), at(200, 300, 200), "ltr")).toBe(0);
  });
});
