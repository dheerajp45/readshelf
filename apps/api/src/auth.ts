import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import {
  APIError,
  addOAuthServerContext,
  createAuthMiddleware,
  getOAuthState,
  getSessionFromCtx,
} from "better-auth/api";
import { prisma } from "./db.js";
import { env, isProduction } from "./env.js";
import { deleteAllUserObjects } from "./services/books.js";

import {
  FRESH_SESSION_SECONDS,
  validateGoogleIdentity,
  requireSameGoogleUser,
  requireTermsAcceptance,
  TOS_VERSION,
} from "./auth-policy.js";

/** Internal header carrying the client IP that Express resolved. Set in app.ts; clients can't spoof it. */
export const CLIENT_IP_HEADER = "x-client-ip";

if (!env.BETTER_AUTH_SECRET || env.BETTER_AUTH_SECRET.length < 32) {
  console.error(
    "BETTER_AUTH_SECRET must be set to 32+ random characters (see apps/api/.env.example).",
  );
  process.exit(1);
}

/**
 * Better Auth (D039) mounted on Express at /api/auth/*.
 * The browser reaches it through the Next.js /api rewrite, so the session cookie is first-party (D080).
 */
export const auth = betterAuth({
  appName: "Readshelf",
  secret: env.BETTER_AUTH_SECRET,
  // Public URLs (Google callback, cookie origin) live on the web app, not on Express (D080)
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

  socialProviders: {
    google: {
      clientId: env.GOOGLE_CLIENT_ID ?? "",
      clientSecret: env.GOOGLE_CLIENT_SECRET ?? "",
      disableImplicitSignUp: true,
      prompt: "select_account",
      accessType: "online",
    },
  },
  session: { freshAge: FRESH_SESSION_SECONDS },
  account: {
    encryptOAuthTokens: true,
    accountLinking: { enabled: true, trustedProviders: [], requireLocalEmailVerified: true },
  },
  disabledPaths: [
    "/sign-in/email",
    "/sign-up/email",
    "/request-password-reset",
    "/forget-password",
    "/reset-password",
    "/change-password",
    "/set-password",
    "/verify-password",
    "/send-verification-email",
    "/verify-email",
    "/change-email",
    "/link-social",
    "/unlink-account",
    "/delete-user",
    "/delete-user/callback",
  ],
  onAPIError: { errorURL: `${env.WEB_ORIGIN}/sign-in` },
  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      if (ctx.path !== "/sign-in/social") {
        return;
      }
      if (ctx.headers?.get("origin") !== env.WEB_ORIGIN) {
        throw new APIError("FORBIDDEN", {
          code: "INVALID_ORIGIN",
          message: "Start Google sign-in from Readshelf.",
        });
      }
      if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) {
        throw new APIError("SERVICE_UNAVAILABLE", {
          code: "GOOGLE_NOT_CONFIGURED",
          message: "Google sign-in is not available yet. Try again later.",
        });
      }
      // Only the authorization-code flow with the fixed identity scopes is supported.
      if (
        ctx.body.provider !== "google" ||
        ctx.body.idToken ||
        ctx.body.scopes ||
        ctx.body.additionalParams
      ) {
        throw new APIError("BAD_REQUEST", {
          code: "INVALID_SIGN_IN",
          message: "Use Continue with Google to sign in.",
        });
      }
      if (ctx.body.requestSignUp) {
        requireTermsAcceptance(ctx.body.additionalData?.termsAccepted);
        await addOAuthServerContext({ termsAccepted: true });
      }
      if (ctx.body.additionalData?.purpose === "delete-account") {
        const session = await getSessionFromCtx(ctx);
        if (!session) {
          throw new APIError("UNAUTHORIZED", { message: "Please sign in again." });
        }
        await addOAuthServerContext({ reauthUserId: session.user.id });
      }
    }),
  },

  user: {
    validateUserInfo: ({ user, source }) => {
      return validateGoogleIdentity(
        source.method === "oauth" ? source.oauth?.providerId : undefined,
        user.emailVerified,
      );
    },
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

  // Google initiation and callback limits (D064, D090).
  rateLimit: {
    enabled: true,
    window: 60,
    max: 100,
    customRules: {
      "/sign-in/social": { window: 60, max: 5 },
      "/callback/google": { window: 60, max: 10 },
      "/delete-user": { window: 60, max: 5 },
    },
  },

  databaseHooks: {
    user: {
      create: {
        before: async (user) => {
          const state = await getOAuthState();
          requireTermsAcceptance(state?.serverContext?.termsAccepted);
          return { data: { ...user, tosAcceptedAt: new Date(), tosVersion: TOS_VERSION } };
        },
      },
    },
    session: {
      create: {
        // Disabled accounts can't sign in (D097)
        before: async (session) => {
          const state = await getOAuthState();
          requireSameGoogleUser(state?.serverContext?.reauthUserId, session.userId);
          const user = await prisma.user.findUnique({
            where: { id: session.userId },
            select: { disabledAt: true },
          });
          if (user?.disabledAt) {
            throw new APIError("FORBIDDEN", {
              code: "ACCOUNT_DISABLED",
              message:
                "This account has been disabled. Contact support if you think this is a mistake.",
            });
          }
        },
      },
    },
  },
});

export type AuthSession = typeof auth.$Infer.Session;
