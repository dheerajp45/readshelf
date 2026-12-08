import { api } from "@/lib/api";
import { clearStoredDeviceId, readStoredDeviceId, storeDeviceId } from "@/lib/device-id";

export { clearStoredDeviceId, readStoredDeviceId, storeDeviceId } from "@/lib/device-id";

/** P015 — sync poll while app/reader is open (10–30s range). */
export const SYNC_POLL_MS = 15_000;

export type Device = {
  id: string;
  label: string;
  lastSeenAt: string;
  createdAt: string;
  revokedAt: string | null;
};

/** Register or refresh this browser as a Device row (D048). */
export async function ensureDeviceRegistered(): Promise<Device> {
  const existing = readStoredDeviceId();
  try {
    const { device } = await api<{ device: Device }>("/devices", {
      method: "POST",
      body: existing ? { id: existing } : {},
    });
    storeDeviceId(device.id);
    return device;
  } catch (error) {
    if (
      error &&
      typeof error === "object" &&
      "code" in error &&
      (error as { code: string }).code === "DEVICE_REVOKED"
    ) {
      clearStoredDeviceId();
      const { device } = await api<{ device: Device }>("/devices", { method: "POST", body: {} });
      storeDeviceId(device.id);
      return device;
    }
    throw error;
  }
}
