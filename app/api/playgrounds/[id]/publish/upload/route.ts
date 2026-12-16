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

function hasPrefix(buf: Buffer, bytes: number[], offset = 0): boolean {
  if (buf.length < offset + bytes.length) return false;
  return bytes.every((b, idx) => buf[offset + idx] === b);
}

/** Verifies file content matches its declared MIME type and blocks active SVG XSS vectors. */
function validateAssetBytes(buf: Buffer, contentType: string): void {
  if (buf.length === 0) {
    throw new HttpError(400, "Uploaded asset file is empty.");
  }

  switch (contentType) {
    case "image/png":
      if (!hasPrefix(buf, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
        throw new HttpError(415, "Invalid PNG file signature.");
      }
      return;
    case "image/jpeg":
      if (!hasPrefix(buf, [0xff, 0xd8, 0xff])) {
        throw new HttpError(415, "Invalid JPEG file signature.");
      }
      return;
    case "image/gif":
      if (
        !hasPrefix(buf, [0x47, 0x49, 0x46, 0x38, 0x37, 0x61]) &&
        !hasPrefix(buf, [0x47, 0x49, 0x46, 0x38, 0x39, 0x61])
      ) {
        throw new HttpError(415, "Invalid GIF file signature.");
      }
      return;
    case "image/webp":
      if (
        !hasPrefix(buf, [0x52, 0x49, 0x46, 0x46], 0) ||
        !hasPrefix(buf, [0x57, 0x45, 0x42, 0x50], 8)
      ) {
        throw new HttpError(415, "Invalid WEBP file signature.");
      }
      return;
    case "image/avif":
      if (!hasPrefix(buf, [0x66, 0x74, 0x79, 0x70], 4)) {
        throw new HttpError(415, "Invalid AVIF file signature.");
      }
      return;
    case "font/woff":
      if (!hasPrefix(buf, [0x77, 0x4f, 0x46, 0x46])) {
        throw new HttpError(415, "Invalid WOFF font signature.");
      }
      return;
    case "font/woff2":
      if (!hasPrefix(buf, [0x77, 0x4f, 0x46, 0x32])) {
        throw new HttpError(415, "Invalid WOFF2 font signature.");
      }
      return;
    case "font/ttf":
      if (
        !hasPrefix(buf, [0x00, 0x01, 0x00, 0x00]) &&
        !hasPrefix(buf, [0x74, 0x72, 0x75, 0x65])
      ) {
        throw new HttpError(415, "Invalid TTF font signature.");
      }
      return;
    case "font/otf":
      if (!hasPrefix(buf, [0x4f, 0x54, 0x54, 0x4f])) {
        throw new HttpError(415, "Invalid OTF font signature.");
      }
      return;
    case "application/json": {
      try {
        JSON.parse(buf.toString("utf8"));
      } catch {
        throw new HttpError(415, "Invalid JSON asset content.");
      }
      return;
    }
    case "image/svg+xml": {
      const text = buf.toString("utf8");
      if (!/<svg[\s>]/i.test(text)) {
        throw new HttpError(415, "Invalid SVG file content.");
      }
      if (
        /<script[\s>]/i.test(text) ||
        /<foreignObject[\s>]/i.test(text) ||
        /\son[a-z]+\s*=/i.test(text) ||
        /javascript\s*:/i.test(text)
      ) {
        throw new HttpError(
          415,
          "SVG contains disallowed active scripts or event handlers.",
        );
      }
      return;
    }
    default:
      throw new HttpError(415, "Unsupported asset content type.");
  }
}

export const PUT = handle(async (request, { params }: PublishRouteContext) => {
  const { id: playgroundId } = await params;
  await requireUserId(request);

  const token = request.headers.get("x-upload-token");
  if (!token) {
    throw new HttpError(401, "Missing upload token.");
  }

  // 1. Verify HMAC token & confirm key belongs to this playground
  const { key, contentType: signedContentType, maxBytes } =
    verifyUploadToken(token);

  if (!key.startsWith(`playgrounds/${playgroundId}/`)) {
    throw new HttpError(403, "Upload token does not match playground.");
  }

  // 2. Validate extension against allowlist and signed token
  const ext = path.extname(key).slice(1).toLowerCase();
  const contentType = ASSET_TYPES[ext];
  if (!contentType || contentType !== signedContentType) {
    throw new HttpError(415, "Unsupported or mismatched asset file type.");
  }

  const allowedBytes = Math.min(maxBytes, PLAYGROUND_CONFIG.maxAssetBytes);
  const maxMb = Math.round(allowedBytes / (1024 * 1024));

  // 3. Fast check on Content-Length header before reading stream
  const contentLength = Number(request.headers.get("content-length") ?? "0");
  if (contentLength > allowedBytes) {
    throw new HttpError(413, `Asset exceeds the ${maxMb} MB limit.`);
  }

  // 4. Read binary body, enforce exact byte limit, and verify file signature
  const arrayBuffer = await request.arrayBuffer();
  if (arrayBuffer.byteLength > allowedBytes) {
    throw new HttpError(413, `Asset exceeds the ${maxMb} MB limit.`);
  }

  const buffer = Buffer.from(arrayBuffer);
  validateAssetBytes(buffer, contentType);

  await storageRepository.put(key, buffer, contentType);

  return NextResponse.json({ ok: true, bytes: buffer.byteLength });
}, "Failed to upload asset.");