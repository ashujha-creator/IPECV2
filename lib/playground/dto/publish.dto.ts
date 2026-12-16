import { z } from "zod";
import { PLAYGROUND_CONFIG } from "@/lib/playground/config";

const assetItemSchema = z.object({
  id: z.string().regex(/^[\w-]{1,64}$/, "Invalid asset id."),
  name: z.string().min(1, "Asset name is required.").max(255),
});

const uniqueAssetIds = <T extends { id: string }>(items: T[]) =>
  new Set(items.map((item) => item.id)).size === items.length;

const prepareAssetSchema = assetItemSchema.extend({
  size: z
    .number()
    .int()
    .nonnegative()
    .max(
      PLAYGROUND_CONFIG.maxAssetBytes,
      `Asset exceeds ${Math.round(PLAYGROUND_CONFIG.maxAssetBytes / (1024 * 1024))} MB limit.`,
    ),
});

export const prepareRequestSchema = z.object({
  assets: z
    .array(prepareAssetSchema)
    .max(PLAYGROUND_CONFIG.maxAssets)
    .refine(uniqueAssetIds, { message: "Duplicate asset IDs are not allowed." }),
});

export const commitRequestSchema = z.object({
  publishId: z.string().uuid("Invalid publishId."),
  html: z.string(),
  css: z.string(),
  javascript: z.string(),
  assets: z
    .array(assetItemSchema)
    .max(PLAYGROUND_CONFIG.maxAssets)
    .refine(uniqueAssetIds, { message: "Duplicate asset IDs are not allowed." }),
});

export type PrepareRequestDto = z.infer<typeof prepareRequestSchema>;
export type CommitRequestDto = z.infer<typeof commitRequestSchema>;

export interface SignedAssetUpload {
  id: string;
  key: string;
  token: string;
  contentType: string;
}

export interface PrepareResponseDto {
  bucket: string;
  publishId: string;
  uploads: SignedAssetUpload[];
}

export interface CommitResponseDto {
  success: string;
  files: number;
  totalBytes: number;
}