
import "server-only";

import { betterAuth } from "better-auth";
import { prismaAdapter } from "@better-auth/prisma-adapter";

import { prisma } from "@/lib/prisma";

const isProduction = process.env.NODE_ENV === "production";

// Production must have an explicitly configured public URL.
// Development can safely use localhost.
const configuredBaseURL = isProduction
  ? process.env.BETTER_AUTH_URL
  : process.env.BETTER_AUTH_URL ??
    process.env.NEXT_PUBLIC_APP_URL ??
    "http://localhost:3000";

if (!configuredBaseURL) {
  throw new Error(
    "BETTER_AUTH_URL must be configured in production.",
  );
}

let authBaseURL: string;

try {
  const parsedURL = new URL(configuredBaseURL);

  if (
    parsedURL.username ||
    parsedURL.password ||
    parsedURL.search ||
    parsedURL.hash ||
    parsedURL.pathname !== "/"
  ) {
    throw new Error("The authentication URL must contain only an origin.");
  }

  // if (isProduction && parsedURL.protocol !== "https:") {
  //   throw new Error(
  //     "Production authentication requires HTTPS. Configure BETTER_AUTH_URL with an https:// URL.",
  //   );
  // }

  if (
    !isProduction &&
    parsedURL.protocol !== "http:" &&
    parsedURL.protocol !== "https:"
  ) {
    throw new Error("BETTER_AUTH_URL must use HTTP or HTTPS.");
  }

  authBaseURL = parsedURL.origin;
} catch (error) {
  throw new Error(
    `Invalid authentication URL: ${
      error instanceof Error ? error.message : "Unknown URL error"
    }`,
  );
}

// Never allow Better Auth to run with a missing or weak secret.
const authSecret = process.env.BETTER_AUTH_SECRET;

if (!authSecret || authSecret.length < 32) {
  throw new Error(
    "BETTER_AUTH_SECRET must be configured and contain at least 32 characters.",
  );
}

export const auth = betterAuth({
  appName: "IPEC",

  baseURL: authBaseURL,

  secret: authSecret,

  trustedOrigins: [authBaseURL],

  database: prismaAdapter(prisma, {
    provider: "postgresql",
  }),

  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    maxPasswordLength: 128,
  },

  // Enable built-in protection against repeated authentication requests.
  // Memory storage is appropriate for your current single-server setup.
  rateLimit: {
    enabled: isProduction,
    storage: "memory",
  },
});
