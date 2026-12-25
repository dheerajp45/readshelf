/**
 * Books are untrusted files. Every chapter is rebuilt from an allowlist and mounted as DOM nodes
 * (never re-parsed) inside a frame whose first element is a strict CSP.
 */
import { BOOK_ORIGIN, assetType, resolveBookPath } from "@/components/reader/epub-assets";

/** Set on in-book links instead of `href`, so there is nothing to open, copy or drag. */
export const BOOK_LINK_ATTR = "data-rs-link";

const HTML_NS = "http://www.w3.org/1999/xhtml";
const SVG_NS = "http://www.w3.org/2000/svg";
const MATHML_NS = "http://www.w3.org/1998/Math/MathML";

const words = (list: string) => new Set(list.trim().split(/\s+/));

const HTML_TAGS = words(`
  html head body title style
  a abbr acronym address area article aside audio b bdi bdo big blockquote br button caption center
  cite code col colgroup data dd del details dfn dir div dl dt em fieldset figcaption figure font
  footer h1 h2 h3 h4 h5 h6 header hgroup hr i img input ins kbd label legend li main map mark menu
  meter nav nobr ol optgroup option output p picture pre progress q rb rp rt rtc ruby s samp search
  section select small source span strike strong sub summary sup table tbody td textarea tfoot th
  thead time tr track tt u ul var video wbr`);

const SVG_TAGS = words(`
  svg g defs symbol use path rect circle ellipse line polyline polygon text tspan textpath title desc
  metadata image lineargradient radialgradient stop pattern clippath mask marker filter switch view a
  style foreignobject feblend fecolormatrix fecomponenttransfer fecomposite feconvolvematrix
  fediffuselighting fedisplacementmap fedistantlight fedropshadow feflood fefunca fefuncb fefuncg
  fefuncr fegaussianblur femerge femergenode femorphology feoffset fepointlight fespecularlighting
  fespotlight fetile feturbulence`);

/** Active elements: dropped with everything inside them. Other unknown tags keep their text. */
const DROPPED_TAGS = words(`
  script iframe frame frameset noframes object embed applet param portal fencedframe base meta link
  template slot animate animatemotion animatetransform set discard handler listener feimage`);

const DROPPED_ATTRS = words(`
  href xlink:href src srcset srcdoc data action formaction formmethod formtarget form poster
  background cite longdesc ping manifest codebase archive profile usemap ismap dynsrc lowsrc icon
  target rel download http-equiv content is nonce integrity autofocus autoplay contenteditable
  popover popovertarget popovertargetaction command commandfor loading fetchpriority crossorigin
  xml:base xmlns shadowrootmode part exportparts sandbox
  allow accesskey draggable enterkeyhint`);

const SCRIPTABLE_VALUE = /^(?:javascript|vbscript|livescript|data|blob|file):/i;
const INLINE_IMAGE = /^\s*data:image\/(?:png|jpe?g|gif|webp|avif|bmp|svg\+xml)[;,]/i;

export type BookLink =
  { kind: "internal"; target: string } | { kind: "external"; href: string } | null;

export type ChapterContext = {
  /** Absolute path of the chapter inside the archive, e.g. `/OPS/one.xhtml`. */
  url: string;
  /** Spine href for a decoded archive path, or null when it is not a chapter. */
  chapterHref: (path: string) => string | null;
  /** Safe URL (blob or data) for a file in the archive, or null. */
  assetUrl: (path: string) => Promise<string | null>;
  /** Stylesheet text with its own references resolved, or null. */
  stylesheet: (path: string) => Promise<string | null>;
  /** Resolves `url(...)` and `@import` in CSS written inside the chapter. */
  css: (text: string, baseUrl: string) => Promise<string>;
  appOrigin: string;
};

/** Only chapters of this book and ordinary web or mail addresses are links. */
export function classifyBookLink(
  raw: string,
  context: Pick<ChapterContext, "url" | "chapterHref" | "appOrigin">,
): BookLink {
  const inside = resolveBookPath(raw, context.url);
  if (inside) {
    const href = context.chapterHref(inside.path);
    return href === null
      ? null
      : { kind: "internal", target: inside.hash ? `${href}#${inside.hash}` : href };
  }
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    try {
      url = new URL(raw.trim(), BOOK_ORIGIN); // protocol-relative
    } catch {
      return null;
    }
  }
  if (url.protocol === "mailto:") {
    return { kind: "external", href: url.href };
  }
  if ((url.protocol !== "http:" && url.protocol !== "https:") || url.origin === context.appOrigin) {
    return null;
  }
  url.username = "";
  url.password = "";
  return { kind: "external", href: url.href };
}

/** Policy for the chapter frame: nothing runs, nothing navigates, nothing loads from outside. */
export function chapterCsp(appOrigin: string): string {
  return [
    "default-src 'none'",
    "script-src 'none'",
    "worker-src 'none'",
    "connect-src 'none'",
    "frame-src 'none'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
    "img-src blob: data:",
    "media-src blob:",
    // The app's own reading fonts are the only network files a chapter may use.
    `font-src blob: data: ${appOrigin}`,
    "style-src 'unsafe-inline' blob:",
  ].join("; ");
}

export function chapterShell(appOrigin: string): string {
  return `<!DOCTYPE html><html><head><meta http-equiv="Content-Security-Policy" content="${chapterCsp(appOrigin)}"><meta charset="utf-8"></head><body></body></html>`;
}

function keepAttribute(name: string, value: string): boolean {
  if (name.startsWith("on") || DROPPED_ATTRS.has(name)) {
    return false;
  }
  return (
    name === "alt" ||
    name === "title" ||
    name.startsWith("aria-") ||
    // Browsers skip white space and control characters inside a scheme.
    !SCRIPTABLE_VALUE.test(value.slice(0, 200).replaceAll(/[\s\p{Cc}]/gu, ""))
  );
}

/** Style text was escaped by the XML serializer, but HTML reads it literally. */
function unescapeStyle(text: string): string {
  return text
    .replaceAll(/<!\[CDATA\[|\]\]>/g, "")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&amp;", "&");
}

/** One element out, one element in: saved CFIs count element positions. */
function placeholder(element: Element): void {
  if (element.closest("head")) {
    element.remove();
    return;
  }
  const inert = element.ownerDocument.createElement("span");
  inert.hidden = true;
  element.replaceWith(inert);
}

function renamed(element: Element, tag: string): Element {
  const copy = element.ownerDocument.createElement(tag);
  for (const attr of Array.from(element.attributes)) {
    try {
      copy.setAttribute(attr.name, attr.value);
    } catch {
      // a name HTML can parse but not set
    }
  }
  copy.append(...Array.from(element.childNodes));
  element.replaceWith(copy);
  return copy;
}

/** Parse one chapter and strip everything that could run, load from outside, or navigate. */
export async function sanitizeChapter(markup: string, context: ChapterContext): Promise<Document> {
  const doc = new DOMParser().parseFromString(`<!DOCTYPE html>${markup}`, "text/html");
  const pending: Array<Promise<void>> = [];

  const setAsset = (element: Element, attr: string, raw: string) => {
    if (INLINE_IMAGE.test(raw)) {
      element.setAttribute(attr, raw.trim());
      return;
    }
    const target = resolveBookPath(raw, context.url);
    if (!target) {
      return;
    }
    pending.push(
      context.assetUrl(target.path).then((url) => {
        if (url) {
          element.setAttribute(attr, url);
        }
      }),
    );
  };

  for (const original of Array.from(doc.querySelectorAll("*"))) {
    let element = original;
    const tag = element.localName.toLowerCase();
    const isHtml = element.namespaceURI === HTML_NS;
    const isSvg = element.namespaceURI === SVG_NS;

    if (isHtml && tag === "link") {
      const rel = (element.getAttribute("rel") ?? "").toLowerCase().split(/\s+/);
      const target = resolveBookPath(element.getAttribute("href") ?? "", context.url);
      if (rel.includes("stylesheet") && !rel.includes("alternate") && target) {
        const style = doc.createElement("style");
        const media = element.getAttribute("media");
        if (media) {
          style.setAttribute("media", media);
        }
        element.replaceWith(style);
        pending.push(
          context.stylesheet(target.path).then((css) => {
            style.textContent = css ?? "";
          }),
        );
        continue;
      }
    }
    if (isHtml && tag === "meta" && element.getAttribute("name")?.toLowerCase() === "viewport") {
      // Fixed-layout books need their page size.
      const content = (element.getAttribute("content") ?? "").replaceAll(/[^\w\s=.,;%-]/g, "");
      for (const attr of Array.from(element.attributes)) {
        element.removeAttribute(attr.name);
      }
      element.setAttribute("name", "viewport");
      element.setAttribute("content", content);
      continue;
    }
    if (isHtml && (tag === "object" || tag === "embed")) {
      // Older books place pictures with <object>.
      const file = element.getAttribute("data") ?? element.getAttribute("src") ?? "";
      const target = resolveBookPath(file, context.url);
      if (target && assetType(target.path).startsWith("image/")) {
        const image = doc.createElement("img");
        image.alt = element.textContent?.trim() ?? "";
        element.replaceWith(image);
        setAsset(image, "src", file);
        continue;
      }
    }
    if (DROPPED_TAGS.has(tag)) {
      placeholder(element);
      continue;
    }
    const known = isHtml
      ? HTML_TAGS.has(tag)
      : isSvg
        ? SVG_TAGS.has(tag)
        : element.namespaceURI === MATHML_NS;
    if (!known) {
      element = renamed(element, tag === "form" || tag === "dialog" ? "div" : "span");
    }

    const link = element.getAttribute("href") ?? element.getAttribute("xlink:href");
    const src = element.getAttribute("src");
    const poster = element.getAttribute("poster");
    for (const attr of Array.from(element.attributes)) {
      const name = attr.name.toLowerCase();
      // `name` on images and controls can shadow document.body and friends.
      const shadowing = name === "name" && tag !== "a" && tag !== "map";
      if (shadowing || !keepAttribute(name, attr.value)) {
        element.removeAttributeNode(attr);
      }
    }

    const style = element.getAttribute("style");
    if (style && /url|@import|image-set/i.test(style)) {
      element.removeAttribute("style");
      pending.push(
        context.css(style, context.url).then((css) => {
          element.setAttribute("style", css);
        }),
      );
    }
    if (tag === "style" && known) {
      const text = isHtml ? unescapeStyle(element.textContent ?? "") : (element.textContent ?? "");
      pending.push(
        context.css(text, context.url).then((css) => {
          element.textContent = css;
        }),
      );
      continue;
    }

    if (known && tag === "a") {
      const target = link === null ? null : classifyBookLink(link, context);
      const name = element.getAttribute("name");
      if (name && !element.id) {
        element.id = name;
      }
      if (target?.kind === "internal") {
        element.setAttribute(BOOK_LINK_ATTR, target.target);
        element.setAttribute("role", element.getAttribute("role") ?? "link");
        element.setAttribute("tabindex", "0");
      } else if (target?.kind === "external") {
        element.setAttribute("href", target.href);
        element.setAttribute("target", "_blank");
        element.setAttribute("rel", "noopener noreferrer");
      }
    } else if (isSvg && link !== null) {
      if (tag === "image") {
        setAsset(element, "href", link);
      } else if (link.trim().startsWith("#")) {
        element.setAttribute("href", link.trim());
      }
    } else if (known && isHtml && src !== null && /^(?:img|audio|video|source|track)$/.test(tag)) {
      setAsset(element, "src", src);
    }
    if (known && tag === "video" && poster) {
      setAsset(element, "poster", poster);
    }
  }

  await Promise.all(pending);
  return doc;
}

/** Move a cleaned chapter into the live frame. Nodes are adopted, so nothing is parsed twice. */
export function mountChapter(clean: Document, frame: Document): void {
  for (const attr of Array.from(clean.documentElement.attributes)) {
    frame.documentElement.setAttribute(attr.name, attr.value);
  }
  for (const node of Array.from(clean.head?.childNodes ?? [])) {
    frame.head.append(frame.adoptNode(node));
  }
  const body = clean.querySelector("html > body");
  if (body) {
    frame.querySelector("html > body")?.replaceWith(frame.adoptNode(body));
  }
}

/** Open a web or mail address without giving the new page a handle on Readshelf. */
export function openExternalLink(href: string): void {
  const link = document.createElement("a");
  link.href = href;
  if (!/^(?:https?|mailto):$/.test(link.protocol)) {
    return;
  }
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  document.body.append(link);
  link.click();
  link.remove();
}

/**
 * WebKit ignores listeners the app adds inside a frame without `allow-scripts`, so taps, keys and
 * selection are dead there. Only such engines get the flag. Book scripts stay impossible: the
 * allowlist removes them and the frame's CSP is `script-src 'none'`.
 */
export function frameNeedsScriptFlag(): boolean {
  const frame = document.createElement("iframe");
  frame.setAttribute("sandbox", "allow-same-origin");
  frame.hidden = true;
  document.body.append(frame);
  try {
    const doc = frame.contentDocument;
    if (!doc) {
      return false;
    }
    let heard = false;
    doc.addEventListener("rs-probe", () => {
      heard = true;
    });
    doc.dispatchEvent(new Event("rs-probe"));
    return !heard;
  } catch {
    return false;
  } finally {
    frame.remove();
  }
}
