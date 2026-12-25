/** Public contact address, shown on /report and in sign-in help. Null until the owner sets it. */
export const CONTACT_EMAIL = process.env.NEXT_PUBLIC_ABUSE_EMAIL?.trim() || null;
