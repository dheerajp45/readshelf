export const FALLBACK_TIMEZONES = [
  "UTC",
  "America/New_York",
  "America/Chicago",
  "America/Denver",
  "America/Los_Angeles",
  "Europe/London",
  "Europe/Paris",
  "Asia/Kolkata",
  "Asia/Tokyo",
  "Australia/Sydney",
];

export function supportedTimezones(): Array<string> {
  const intl = Intl as typeof Intl & {
    supportedValuesOf?: (key: "timeZone") => Array<string>;
  };
  if (typeof intl.supportedValuesOf === "function") {
    try {
      const zones = intl.supportedValuesOf("timeZone");
      if (zones.length > 0) {
        return zones;
      }
    } catch {
      // Use the fallback list below.
    }
  }
  return FALLBACK_TIMEZONES;
}

export function timezoneOptions(args: {
  detected: string;
  saved: string | null;
  chosen?: string | null;
  available?: Array<string>;
}): Array<string> {
  const available = args.available ?? supportedTimezones();
  const zones = ["UTC", args.detected, ...available];
  if (args.saved) {
    zones.push(args.saved);
  }
  if (args.chosen) {
    zones.push(args.chosen);
  }
  return [...new Set(zones.filter(Boolean))];
}
