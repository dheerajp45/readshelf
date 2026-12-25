import { describe, expect, it, vi } from "vitest";
import { AppError } from "../src/errors.js";
import { assertHttpsWebhookUrl, isPublicIp, resolvePublicAddresses } from "../src/services/ssrf.js";

const signal = new AbortController().signal;

describe("assertHttpsWebhookUrl (D066)", () => {
  it("accepts https public hosts", () => {
    expect(assertHttpsWebhookUrl("https://hooks.example.com/path").hostname).toBe("hooks.example.com");
    expect(() => assertHttpsWebhookUrl("https://hooks.example.com:443/path")).not.toThrow();
    expect(() => assertHttpsWebhookUrl("https://8.8.8.8/")).not.toThrow();
    expect(() => assertHttpsWebhookUrl("https://[2606:4700::1111]/")).not.toThrow();
  });

  it.each([
    "http://example.com",
    "https://user:pw@example.com/",
    "https://example.com:8443/",
    "https://localhost/hook",
    "https://localhost./hook",
    "https://api.localhost/",
    "https://postgres/",
    "https://db.internal/",
    "https://metadata.google.internal./",
    "https://printer.local/",
    "https://PRINTER.LOCAL./",
    "https://router.home.arpa/",
    "https://127.0.0.1/hook",
    "https://127.0.0.1./hook",
    "https://2130706433/",
    "https://0x7f.1/",
    "https://0177.0.0.1/",
    "https://192.168.1.1/hook",
    "https://[::1]/",
    "https://[::]/",
    "https://[::ffff:127.0.0.1]/",
    "https://[::ffff:7f00:1]/",
    "https://[fd00::1]/",
    "https://[64:ff9b::a00:1]/",
  ])("rejects %s", (url) => {
    expect(() => assertHttpsWebhookUrl(url)).toThrow(AppError);
  });
});

describe("isPublicIp", () => {
  it.each([
    "0.0.0.0",
    "0.1.2.3",
    "10.0.0.1",
    "100.64.0.1",
    "100.127.255.255",
    "127.255.255.255",
    "169.254.169.254",
    "172.16.0.1",
    "172.31.255.255",
    "192.0.0.8",
    "192.0.2.1",
    "192.168.0.1",
    "198.18.0.1",
    "198.19.255.255",
    "198.51.100.1",
    "203.0.113.1",
    "224.0.0.1",
    "240.0.0.1",
    "255.255.255.255",
    "::",
    "::1",
    "::7f00:1",
    "::8.8.8.8",
    "::ffff:8.8.8.8",
    "0:0:0:0:0:ffff:10.0.0.1",
    "0000:0000:0000:0000:0000:FFFF:0A00:0001",
    "64:ff9b::808:808",
    "64:ff9b:1::1",
    "100::1",
    "2001::1",
    "2001:2::1",
    "2001:db8::1",
    "2002:a00:1::1",
    "3fff::1",
    "fc00::1",
    "fdff::1",
    "fe80::1",
    "fe80::1%eth0",
    "febf::1",
    "fec0::1",
    "ff02::1",
    "2606:4700::1111%eth0",
    "not-an-ip",
    "",
  ])("blocks %s", (ip) => {
    expect(isPublicIp(ip)).toBe(false);
  });

  it.each([
    "1.1.1.1",
    "100.63.255.255",
    "100.128.0.1",
    "172.15.0.1",
    "172.32.0.1",
    "192.0.1.1",
    "198.17.255.255",
    "198.20.0.1",
    "223.255.255.255",
    "2001:4860:4860::8888",
    "2606:4700::1111",
    "2a00:1450::1",
  ])("allows %s", (ip) => {
    expect(isPublicIp(ip)).toBe(true);
  });
});

describe("resolvePublicAddresses", () => {
  const url = new URL("https://hooks.example.com./x");

  it("returns every address from one lookup, without the trailing dot", async () => {
    const resolve = vi.fn(async () => ["8.8.8.8", "2606:4700::1111"]);
    await expect(resolvePublicAddresses(url, signal, resolve)).resolves.toEqual(["8.8.8.8", "2606:4700::1111"]);
    expect(resolve).toHaveBeenCalledExactlyOnceWith("hooks.example.com", signal);
  });

  it("refuses the host when any address is private", async () => {
    await expect(resolvePublicAddresses(url, signal, async () => ["8.8.8.8", "10.0.0.1"])).rejects.toMatchObject({
      code: "WEBHOOK_SSRF_BLOCKED",
    });
  });

  it("refuses a host with no addresses", async () => {
    await expect(resolvePublicAddresses(url, signal, async () => [])).rejects.toMatchObject({
      code: "WEBHOOK_DNS_FAILED",
    });
  });

  it("checks literal addresses without DNS", async () => {
    const resolve = vi.fn(async () => ["8.8.8.8"]);
    await expect(resolvePublicAddresses(new URL("https://[::1]/"), signal, resolve)).rejects.toThrow(AppError);
    expect(resolve).not.toHaveBeenCalled();
  });
});
