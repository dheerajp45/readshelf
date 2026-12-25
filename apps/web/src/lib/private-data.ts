import { clearOfflineTimer } from "@/lib/offline-reading";

const OWNER_KEY = "readshelf.owner";
/** Browser preferences and the browser's own id, not reading data. */
const KEEP = new Set(["readshelf:library-sort", "readshelf.deviceId"]);

function clearStore(getStore: () => Storage) {
  try {
    const store = getStore();
    for (const key of Object.keys(store)) {
      if (key.startsWith("readshelf") && !KEEP.has(key)) {
        store.removeItem(key);
      }
    }
  } catch {
    // Storage is blocked, so nothing was saved either
  }
}

/** Forget the reader's own data in this browser. Every `readshelf*` key not in KEEP goes. */
export function clearPrivateBrowserData() {
  clearOfflineTimer(); // also tells a timer that is on screen
  clearStore(() => localStorage);
  clearStore(() => sessionStorage);
}

/** For a tab that is about to leave: an open book writes its place once more while unloading. */
export function clearPrivateBrowserDataOnLeave() {
  clearPrivateBrowserData();
  window.addEventListener("pagehide", clearPrivateBrowserData, { once: true });
}

/** A session can expire without a sign-out, so clear what the last account left behind. */
export function claimBrowserData(userId: string) {
  try {
    const owner = localStorage.getItem(OWNER_KEY);
    if (owner === userId) {
      return;
    }
    if (owner) {
      clearPrivateBrowserData();
    }
    localStorage.setItem(OWNER_KEY, userId);
  } catch {
    // Storage is blocked
  }
}
