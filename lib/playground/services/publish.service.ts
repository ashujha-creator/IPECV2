import { randomUUID } from "node:crypto";
import { PLAYGROUND_CONFIG as C } from "@/lib/playground/config";
import { HttpError } from "@/lib/playground/error";
import { allocateAssetPaths } from "@/lib/playground/assets";
import { buildCodeFiles } from "@/lib/playground/site-builder";
import type {
  CommitRequestDto,
  PrepareRequestDto,
  PrepareResponseDto,
} from "@/lib/playground/dto/publish.dto";
import type { PlaygroundRepository } from "@/lib/playground/repositories/playground.repository";
import type { StorageRepository } from "@/lib/playground/repositories/storage.repository";

const storageKey = (playgroundId: string, publishId: string, path: string) =>
  `playgrounds/${playgroundId}/${publishId}/${path}`;

const baseName = (path: string) => path.slice(path.lastIndexOf("/") + 1);
const formatMb = (bytes: number) => `${Math.round(bytes / (1024 * 1024))} MB`;

export interface PublishResult {
  slug: string;
  files: number;
  totalBytes: number;
  staleKeys: string[];
}

export class PublishService {
  constructor(
    private readonly playgrounds: PlaygroundRepository,
    private readonly storage: StorageRepository,
  ) {}

  async prepare(
    userId: string,
    playgroundId: string,
    dto: PrepareRequestDto,
  ): Promise<PrepareResponseDto> {
    const playground = await this.requirePublishable(playgroundId, userId);
    const assets = allocateAssetPaths(dto.assets);

    const tooBig = dto.assets.find((a) => a.size > C.maxAssetBytes);
    if (tooBig) {
      throw new HttpError(
        413,
        `"${tooBig.name}" is larger than ${formatMb(C.maxAssetBytes)}.`,
      );
    }

    const claimed = dto.assets.reduce((sum, a) => sum + a.size, 0);
    if (claimed > C.maxTotalBytes) {
      throw new HttpError(
        413,
        `Total size exceeds the playground's ${formatMb(C.maxTotalBytes)} limit.`,
      );
    }

    const publishId = randomUUID();
    const sizeById = new Map(dto.assets.map((a) => [a.id, a.size]));

    const uploadSpecs = assets.map((a) => ({
      key: storageKey(playground.id, publishId, a.path),
      contentType: a.contentType,
      maxBytes: Math.min(
        sizeById.get(a.id) ?? C.maxAssetBytes,
        C.maxAssetBytes,
      ),
    }));

    const tokens = await this.storage.createUploadTokens(uploadSpecs);

    return {
      bucket: C.bucket,
      publishId,
      uploads: assets.map((a, i) => ({
        id: a.id,
        key: uploadSpecs[i].key,
        token: tokens[i],
        contentType: a.contentType,
      })),
    };
  }

  async commit(
    userId: string,
    playgroundId: string,
    dto: CommitRequestDto,
  ): Promise<PublishResult> {
    const playground = await this.requirePublishable(playgroundId, userId);
    const assets = allocateAssetPaths(dto.assets);
    const keyOf = (path: string) =>
      storageKey(playground.id, dto.publishId, path);

    const assetKeys = assets.map((a) => keyOf(a.path));
    const uploadedKeys = [...assetKeys];

    try {
      // 1. Cheap local work first: build and validate the three code files.
      const code = buildCodeFiles({
        html: dto.html,
        css: dto.css,
        javascript: dto.javascript,
        title: playground.title ?? "Playground",
        pathById: new Map(assets.map((a) => [a.id, a.path])),
      });

      // 2. Confirm the browser really uploaded every asset, and measure real sizes.
      const stored =
        assets.length > 0
          ? await this.storage.listSizes(keyOf("assets"))
          : new Map<string, number>();

      let assetBytes = 0;
      for (const asset of assets) {
        const size = stored.get(baseName(asset.path));
        if (size === undefined) {
          throw new HttpError(400, `"${asset.name}" was not uploaded.`);
        }
        if (size > C.maxAssetBytes) {
          throw new HttpError(
            413,
            `"${asset.name}" is larger than ${formatMb(C.maxAssetBytes)}.`,
          );
        }
        assetBytes += size;
      }

      const totalBytes =
        assetBytes + code.reduce((sum, file) => sum + file.data.length, 0);
      if (totalBytes > C.maxTotalBytes) {
        throw new HttpError(
          413,
          `Total size exceeds the playground's ${formatMb(C.maxTotalBytes)} limit.`,
        );
      }

      // 3. Code files are tiny (<= 3 MB total), so the server uploads them itself.
      await Promise.all(
        code.map(async (f) => {
          const codeKey = keyOf(f.path);
          await this.storage.put(codeKey, f.data, f.contentType);
          uploadedKeys.push(codeKey);
        }),
      );

      // 4. Bytes are in Storage; now one transaction points the DB at them.
      const files = [...code, ...assets].map((f) => ({
        path: f.path,
        contentType: f.contentType,
        storageKey: keyOf(f.path),
      }));

      const replacedKeys = await this.playgrounds.replacePublishedFiles(
        playground.id,
        {
          files,
          totalBytes,
          publishedAt: playground.publishedAt ?? new Date(),
        },
      );

      // Never delete keys from the publish that just succeeded.
      const current = new Set(files.map((f) => f.storageKey));
      return {
        slug: playground.slug,
        files: files.length,
        totalBytes,
        staleKeys: replacedKeys.filter((key) => !current.has(key)),
      };
    } catch (error) {
      // Clean up all staged files from this failed publish attempt so disk never leaks.
      await this.storage.remove(uploadedKeys).catch((cleanupErr) => {
        console.error("[publish] failed to clean up staged keys", cleanupErr);
      });
      throw error;
    }
  }

  /** Called after the response is sent (see the commit route). */
  deleteObjects(keys: string[]): Promise<void> {
    return this.storage.remove(keys);
  }

  private async requirePublishable(playgroundId: string, userId: string) {
    const playground = await this.playgrounds.findOwned(playgroundId, userId);
    if (!playground) throw new HttpError(404, "Playground not found.");
    if (playground.status === "ARCHIVED") {
      throw new HttpError(409, "Archived playgrounds can't be published.");
    }
    return playground;
  }
}