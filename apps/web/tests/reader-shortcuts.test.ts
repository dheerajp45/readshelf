import { afterEach, describe, expect, it } from "vitest";
import {
  lastHighlightColor,
  READER_SHORTCUT_GROUPS,
  readerShortcutFor,
  rememberHighlightColor,
} from "@/components/reader/reader-shortcuts";

type Init = Partial<Parameters<typeof readerShortcutFor>[0]>;

function press(key: string, init: Init = {}) {
  return {
    key,
    altKey: false,
    ctrlKey: false,
    metaKey: false,
    repeat: false,
    isComposing: false,
    defaultPrevented: false,
    target: document.body,
    ...init,
  };
}

afterEach(() => {
  document.body.innerHTML = "";
  localStorage.clear();
});

describe("reader shortcuts (D127)", () => {
  it("maps H, N, B, / and ? in either letter case", () => {
    expect(readerShortcutFor(press("h"))).toBe("highlight");
    expect(readerShortcutFor(press("H"))).toBe("highlight");
    expect(readerShortcutFor(press("n"))).toBe("note");
    expect(readerShortcutFor(press("b"))).toBe("bookmark");
    expect(readerShortcutFor(press("B"))).toBe("bookmark");
    expect(readerShortcutFor(press("/"))).toBe("search");
    expect(readerShortcutFor(press("?"))).toBe("shortcuts");
  });

  it("leaves page keys and every other key to the readers", () => {
    for (const key of ["ArrowLeft", "ArrowRight", "PageUp", "PageDown", "Home", "End", " ", "f"]) {
      expect(readerShortcutFor(press(key))).toBeNull();
    }
    expect(readerShortcutFor(press("x"))).toBeNull();
  });

  it("never fires with Ctrl, Meta or Alt held", () => {
    expect(readerShortcutFor(press("b", { ctrlKey: true }))).toBeNull();
    expect(readerShortcutFor(press("h", { metaKey: true }))).toBeNull();
    expect(readerShortcutFor(press("n", { altKey: true }))).toBeNull();
  });

  it("ignores held-down repeats, IME composition and handled keys", () => {
    expect(readerShortcutFor(press("b", { repeat: true }))).toBeNull();
    expect(readerShortcutFor(press("h", { isComposing: true }))).toBeNull();
    expect(readerShortcutFor(press("h", { defaultPrevented: true }))).toBeNull();
  });

  it("never fires while typing in a field", () => {
    document.body.innerHTML = `
      <textarea id="note"></textarea>
      <input id="search" type="search" />
      <div id="editable" contenteditable="true"><span id="inside">x</span></div>
      <select id="pick"><option>One</option></select>`;
    for (const id of ["note", "search", "pick"]) {
      expect(readerShortcutFor(press("h", { target: document.getElementById(id) }))).toBeNull();
    }
    const editable = document.getElementById("editable")!;
    Object.defineProperty(editable, "isContentEditable", { value: true });
    expect(readerShortcutFor(press("n", { target: editable }))).toBeNull();
    expect(readerShortcutFor(press("/", { target: editable }))).toBeNull();
  });

  it("still fires with focus on a reader button", () => {
    document.body.innerHTML = `<button id="next">Next page</button>`;
    expect(readerShortcutFor(press("b", { target: document.getElementById("next") }))).toBe(
      "bookmark",
    );
  });

  it("waits while a dialog, menu or reader overlay is open", () => {
    for (const overlay of [
      `<div role="dialog"></div>`,
      `<div role="menu"></div>`,
      `<div data-reader-overlay></div>`,
    ]) {
      document.body.innerHTML = overlay;
      expect(readerShortcutFor(press("b"))).toBeNull();
      expect(readerShortcutFor(press("?"))).toBeNull();
    }
  });

  it("lists every shortcut it handles", () => {
    const listed = READER_SHORTCUT_GROUPS.flatMap((group) => group.rows.flatMap((row) => row.keys));
    for (const key of ["H", "N", "B", "/", "?"]) {
      expect(listed).toContain(key);
    }
  });

  it("remembers the last highlight colour, yellow until one is picked", () => {
    expect(lastHighlightColor()).toBe("yellow");
    rememberHighlightColor("blue");
    expect(lastHighlightColor()).toBe("blue");
    localStorage.setItem("readshelf:last-highlight-color", "not-a-colour");
    expect(lastHighlightColor()).toBe("blue");
  });
});
