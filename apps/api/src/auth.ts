import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { APIError } from "better-auth/api";
import { prisma } from "./db.js";
import { sendLinkEmail } from "./email.js";
import { env, isProduction } from "./env.js";
import { deleteAllUserObjects } from "./services/books.js";

/** Bump when the Terms of Service text changes (D011, D068). */
export const TOS_VERSION = "2026-11-25";

/** Internal header carrying the client IP that Express resolved. Set in app.ts; clients can't spoof it. */
export const CLIENT_IP_HEADER = "x-client-ip";

if (!env.BETTER_AUTH_SECRET || env.BETTER_AUTH_SECRET.length < 32) {
  console.error("BETTER_AUTH_SECRET must be set to 32+ random characters (see apps/api/.env.example).");
  process.exit(1);
}

/**
 * Better Auth (D039) mounted on Express at /api/auth/*.
 * The browser reaches it through the Next.js /api rewrite, so the session cookie is first-party (D080).
 */
export const auth = betterAuth({
  appName: "Readshelf",
  secret: env.BETTER_AUTH_SECRET,
  // Public URLs (verify/reset links, cookie origin) live on the web app, not on Express (D080)
  baseURL: env.WEB_ORIGIN,
  basePath: "/api/auth",
  trustedOrigins: [env.WEB_ORIGIN],

  database: prismaAdapter(prisma, { provider: "postgresql" }),

  advanced: {
    // Public ids are UUIDs (D037)
    database: { generateId: "uuid" },
    // Rate limits need the client IP. Express works it out once (trust-proxy rule) and passes exactly
    // one value in x-client-ip, overwriting anything a client sent (see app.ts, D064/D080).
    ipAddress: { ipAddressHeaders: [CLIENT_IP_HEADER] },
    useSecureCookies: isProduction,
  },

  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    maxPasswordLength: 128,
    // Soft gate (D041): people can sign in unverified; uploading needs a verified email
    requireEmailVerification: false,
    revokeSessionsOnPasswordReset: true,
    sendResetPassword: async ({ user, url }) => {
      await sendLinkEmail({
        to: user.email,
        subject: "Reset your password",
        intro: "Someone (hopefully you) asked to reset the password for your library account.",
        actionLabel: "Choose a new password",
        url,
        outro: "If you didn't ask for this, you can ignore this email. The link expires in 1 hour.",
      });
    },
  },

  emailVerification: {
    sendOnSignUp: true,
    autoSignInAfterVerification: true,
    sendVerificationEmail: async ({ user, url }) => {
      await sendLinkEmail({
        to: user.email,
        subject: "Confirm your email",
        intro: "Confirm this email address to start uploading books to your library.",
        actionLabel: "Confirm email",
        url,
        outro: "If you didn't create an account, you can ignore this email.",
      });
    },
  },

  user: {
    additionalFields: {
      // Set by the server only (input: false) — see databaseHooks below
      tosAcceptedAt: { type: "date", required: false, input: false },
      tosVersion: { type: "string", required: false, input: false },
    },
    // Self-serve account deletion (D094). Storage objects go first, then the User row (DB cascade).
    deleteUser: {
      enabled: true,
      beforeDelete: async (user) => {
        await deleteAllUserObjects(user.id);
      },
    },
  },

  // Login / signup / reset rate limits (D064, D090)
  rateLimit: {
    enabled: true,
    window: 60,
    max: 100,
    customRules: {
      "/sign-in/email": { window: 60, max: 5 },
      "/sign-up/email": { window: 60, max: 3 },
      "/request-password-reset": { window: 60, max: 3 },
      "/forget-password": { window: 60, max: 3 },
      "/send-verification-email": { window: 60, max: 3 },
      "/delete-user": { window: 60, max: 5 },
    },
  },

  databaseHooks: {
    user: {
      create: {
        // The signup form requires the ToS checkbox; we record when and which version (D011)
        before: async (user) => ({
          data: { ...user, tosAcceptedAt: new Date(), tosVersion: TOS_VERSION },
        }),
      },
    },
    session: {
      create: {
        // Disabled accounts can't sign in (D097)
        before: async (session) => {
          const user = await prisma.user.findUnique({
            where: { id: session.userId },
            select: { disabledAt: true },
          });
          if (user?.disabledAt) {
            throw new APIError("FORBIDDEN", {
              code: "ACCOUNT_DISABLED",
              message: "This account has been disabled. Contact support if you think this is a mistake.",
            });
          }
        },
      },
    },
  },
});

export type AuthSession = typeof auth.$Infer.Session;
