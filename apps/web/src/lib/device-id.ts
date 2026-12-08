const STORAGE_KEY = "readshelf.deviceId";

export function readStoredDeviceId(): string | null {
  if (typeof window === "undefined") {return null;}
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

export function storeDeviceId(id: string) {
  try {
    localStorage.setItem(STORAGE_KEY, id);
  } catch {
    // private mode / quota
  }
}

export function clearStoredDeviceId() {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
}
