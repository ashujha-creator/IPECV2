import { NextResponse, type NextRequest } from "next/server";
import type { z } from "zod";
import { auth } from "@/lib/auth";
import { HttpError } from "@/lib/playground/error";

export type PublishRouteContext = { params: Promise<{ id: string }> };

function isNextInternalError(error: unknown): boolean {
  if (typeof error !== "object" || error === null || !("digest" in error)) {
    return false;
  }
  const digest = (error as { digest: unknown }).digest;
  return (
    typeof digest === "string" &&
    (digest.startsWith("NEXT_") || digest === "HANGING_PROMISE_REJECTION")
  );
}

/** Wraps a route handler so thrown HttpErrors and unexpected failures become clean JSON responses. */
export function handle<Ctx = unknown>(
  fn: (request: NextRequest, ctx: Ctx) => Promise<Response>,
  fallbackMessage = "Internal server error.",
) {
  return async (request: NextRequest, ctx: Ctx): Promise<Response> => {
    try {
      return await fn(request, ctx);
    } catch (error) {
      if (isNextInternalError(error)) {
        throw error;
      }
      if (error instanceof HttpError) {
        return NextResponse.json(
          { error: error.message },
          { status: error.status },
        );
      }
      console.error("[api] unexpected failure", error);
      return NextResponse.json(
        { error: fallbackMessage },
        { status: 500 },
      );
    }
  };
}

export async function requireUserId(request: NextRequest): Promise<string> {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session?.user) throw new HttpError(401, "Unauthorized");
  return session.user.id;
}

export async function parseJson<T>(
  request: NextRequest,
  schema: z.ZodType<T>,
  maxBytes: number,
): Promise<T> {
  // Advisory only (chunked bodies have no length); hosting platform enforces hard body limits.
  if (Number(request.headers.get("content-length") ?? 0) > maxBytes) {
    throw new HttpError(413, "Request body is too large.");
  }

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    throw new HttpError(400, "Expected a JSON body.");
  }

  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const path = issue?.path.join(".") || "body";
    const message = issue?.message ?? "Invalid request payload.";
    throw new HttpError(400, `Invalid "${path}": ${message}`);
  }
  return parsed.data;
}