import path from "node:path";
import { NextResponse } from "next/server";
import { ASSET_TYPES, PLAYGROUND_CONFIG } from "@/lib/playground/config";
import { storageRepository } from "@/lib/playground/container";
import { HttpError } from "@/lib/playground/error";
import {
  handle,
  requireUserId,
  type PublishRouteContext,
} from "@/lib/playground/http";
import { verifyUploadToken } from "@/lib/playground/playground/upload-token";

export const maxDuration = 30;

export const PUT = handle(async (request, { params }: PublishRouteContext) => {
  const { id: playgroundId } = await params;
  await requireUserId(request);

  const token = request.headers.get("x-upload-token");
  if (!token) {
    throw new HttpError(401, "Missing upload token.");
  }

  // 1. Verify HMAC token & confirm key belongs to this playground
  const { key } = verifyUploadToken(token);
  if (!key.startsWith(`playgrounds/${playgroundId}/`)) {
    throw new HttpError(403, "Upload token does not match playground.");
  }

  // 2. Validate extension against allowlist
  const ext = path.extname(key).slice(1).toLowerCase();
  const contentType = ASSET_TYPES[ext];
  if (!contentType) {
    throw new HttpError(415, "Unsupported asset file extension.");
  }

  // 3. Fast check on Content-Length header before reading stream
  const contentLength = Number(request.headers.get("content-length") ?? "0");
  if (contentLength > PLAYGROUND_CONFIG.maxAssetBytes) {
    throw new HttpError(413, "Asset exceeds the 5 MB limit.");
  }

  // 4. Read binary body and enforce exact byte limit
  const arrayBuffer = await request.arrayBuffer();
  if (arrayBuffer.byteLength > PLAYGROUND_CONFIG.maxAssetBytes) {
    throw new HttpError(413, "Asset exceeds the 5 MB limit.");
  }

  await storageRepository.put(key, Buffer.from(arrayBuffer), contentType);

  return NextResponse.json({ ok: true, bytes: arrayBuffer.byteLength });
});