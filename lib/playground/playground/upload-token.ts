import { createHmac, timingSafeEqual } from "node:crypto";
import { PLAYGROUND_CONFIG } from "@/lib/playground/config";
import { HttpError } from "@/lib/playground/error";

export interface UploadTokenPayload {
  key: string;
  contentType: string;
  maxBytes: number;
  exp: number;
}

function getSecret(): string {
  const secret = process.env.UPLOAD_TOKEN_SECRET;
  if (!secret || secret.length < 16) {
    throw new Error(
      "UPLOAD_TOKEN_SECRET must be set (minimum 16 characters).",
    );
  }
  return secret;
}

export function signUploadToken(params: {
  key: string;
  contentType: string;
  maxBytes: number;
}): string {
  const payload: UploadTokenPayload = {
    key: params.key,
    contentType: params.contentType,
    maxBytes: params.maxBytes,
    exp: Date.now() + PLAYGROUND_CONFIG.uploadTokenTtlMs,
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = createHmac("sha256", getSecret())
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifyUploadToken(token: string): UploadTokenPayload {
  const parts = token.split(".");
  if (parts.length !== 2) {
    throw new HttpError(401, "Invalid upload token.");
  }

  const [encoded, sig] = parts;
  const expectedSig = createHmac("sha256", getSecret())
    .update(encoded)
    .digest("base64url");

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (
    sigBuf.length !== expectedBuf.length ||
    !timingSafeEqual(sigBuf, expectedBuf)
  ) {
    throw new HttpError(401, "Invalid upload token signature.");
  }

  let payload: UploadTokenPayload;
  try {
    payload = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8"),
    ) as UploadTokenPayload;
  } catch {
    throw new HttpError(401, "Malformed upload token.");
  }

  if (
    typeof payload.key !== "string" ||
    typeof payload.contentType !== "string" ||
    typeof payload.maxBytes !== "number" ||
    payload.maxBytes <= 0 ||
    typeof payload.exp !== "number"
  ) {
    throw new HttpError(401, "Malformed upload token payload.");
  }

  if (Date.now() > payload.exp) {
    throw new HttpError(401, "Upload token has expired.");
  }

  return payload;
}