import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { validateSlugFormat } from "@/lib/slug";
import { HttpError } from "@/lib/playground/error";
import { handle, parseJson, requireUserId } from "@/lib/playground/http";

const MAX_CREATE_BODY_BYTES = 4 * 1024;

const createPlaygroundSchema = z.object({
  slug: z.string().trim().toLowerCase().min(1, "Slug is required.").max(100),
});

function isPrismaUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code: unknown }).code === "P2002"
  );
}

export const POST = handle(async (request) => {
  const userId = await requireUserId(request);
  const { slug } = await parseJson(
    request,
    createPlaygroundSchema,
    MAX_CREATE_BODY_BYTES,
  );

  const formatCheck = validateSlugFormat(slug);
  if (!formatCheck.valid) {
    throw new HttpError(400, formatCheck.reason ?? "Invalid slug format.");
  }

  try {
    const playground = await prisma.playground.create({
      data: {
        slug,
        ownerId: userId,
      },
    });

    return NextResponse.json({ playground }, { status: 201 });
  } catch (error) {
    if (isPrismaUniqueViolation(error)) {
      throw new HttpError(409, "That slug is already taken.");
    }
    throw error;
  }
}, "Failed to create playground.");