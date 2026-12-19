import { connection, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { validateSlugFormat } from "@/lib/slug";
import { handle, requireUserId } from "@/lib/playground/http";

export const GET = handle(async (request) => {
  await connection();
  await requireUserId(request);

  const rawSlug = request.nextUrl.searchParams.get("slug") ?? "";
  if (rawSlug.length > 100) {
    return NextResponse.json({
      available: false,
      reason: "Slug is too long.",
    });
  }

  const slug = rawSlug.trim().toLowerCase();
  const formatCheck = validateSlugFormat(slug);

  if (!formatCheck.valid) {
    return NextResponse.json({
      available: false,
      reason: formatCheck.reason,
    });
  }

  const existing = await prisma.playground.findUnique({
    where: { slug },
    select: { id: true },
  });

  if (existing) {
    return NextResponse.json({
      available: false,
      reason: "That slug is already taken.",
    });
  }

  return NextResponse.json({ available: true });
}, "Failed to check slug availability.");