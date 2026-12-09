
import { createAuthClient } from "better-auth/react";

const isProduction = process.env.NODE_ENV === "production";

const configuredBaseURL = isProduction
  ? process.env.NEXT_PUBLIC_APP_URL
  : process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";

if (!configuredBaseURL) {
  throw new Error(
    "NEXT_PUBLIC_APP_URL must be configured in production.",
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
    throw new Error(
      "NEXT_PUBLIC_APP_URL must contain only the application origin.",
    );
  }

  // if (isProduction && parsedURL.protocol !== "https:") {
  //   throw new Error(
  //     "Production authentication requires NEXT_PUBLIC_APP_URL to use HTTPS.",
  //   );
  // }

  if (
    !isProduction &&
    parsedURL.protocol !== "http:" &&
    parsedURL.protocol !== "https:"
  ) {
    throw new Error(
      "NEXT_PUBLIC_APP_URL must use HTTP or HTTPS.",
    );
  }

  authBaseURL = parsedURL.origin;
} catch (error) {
  throw new Error(
    `Invalid NEXT_PUBLIC_APP_URL: ${
      error instanceof Error ? error.message : "Unknown URL error"
    }`,
  );
}

export const authClient = createAuthClient({
  baseURL: authBaseURL,
});

export const {
  signIn,
  signUp,
  signOut,
  useSession,
} = authClient;
