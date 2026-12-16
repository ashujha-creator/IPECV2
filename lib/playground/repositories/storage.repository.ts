
import {
  mkdir,
  readdir,
  rm,
  rmdir,
  stat,
  writeFile,
} from "node:fs/promises";

import { createReadStream } from "node:fs";
import { Readable } from "node:stream";
import path from "node:path";

import { HttpError } from "@/lib/playground/error";
import { signUploadToken } from "@/lib/playground/playground/upload-token";

/** Local SSD storage implementation. */
export class StorageRepository {
  private readonly root: string;

  constructor(storageRoot: string) {
    this.root = path.resolve(storageRoot);
  }

  /** Resolves a relative storage key safely inside the storage root. */
  private resolveSafePath(key: string): string {
    if (!key || key.includes("\0")) {
      throw new HttpError(400, "Invalid storage path.");
    }

    const target = path.resolve(this.root, key);
    const relative = path.relative(this.root, target);

    if (
      !relative ||
      relative === ".." ||
      relative.startsWith(`..${path.sep}`) ||
      path.isAbsolute(relative)
    ) {
      throw new HttpError(400, "Invalid storage path.");
    }

    return target;
  }

  /** Streams a file directly from local SSD storage, returning null if missing. */
  async readStream(
    key: string,
  ): Promise<{ stream: ReadableStream; size: number } | null> {
    let filePath: string;
    try {
      filePath = this.resolveSafePath(key);
    } catch {
      return null;
    }

    try {
      const info = await stat(filePath);
      if (!info.isFile()) return null;

      const nodeStream = createReadStream(filePath);
      const stream = Readable.toWeb(nodeStream) as ReadableStream;
      return { stream, size: info.size };
    } catch {
      return null;
    }
  }

 /** Issues signed upload tokens bound to key, MIME type, and size cap. */
  async createUploadTokens(
    items: Array<{ key: string; contentType: string; maxBytes: number }>,
  ): Promise<string[]> {
    return items.map((item) => signUploadToken(item));
  }

  /** Returns file sizes for everything directly inside a folder. */
  async listSizes(folder: string): Promise<Map<string, number>> {
    const dirPath = this.resolveSafePath(folder);
    const sizes = new Map<string, number>();

    let entries;

    try {
      entries = await readdir(dirPath, { withFileTypes: true });
    } catch (err: unknown) {
      if ((err as NodeJS.ErrnoException).code === "ENOENT") {
        return sizes;
      }

      console.error("[storage] readdir failed", folder, err);

      throw new HttpError(
        502,
        "Could not verify the uploaded files."
      );
    }

    for (const entry of entries) {
      if (!entry.isFile()) continue;

      try {
        const info = await stat(path.join(dirPath, entry.name));
        sizes.set(entry.name, info.size);
      } catch {
        // Ignore files removed concurrently.
      }
    }

    return sizes;
  }

  /** Writes a buffer to disk, creating parent folders as needed. */
  async put(
    key: string,
    data: Buffer,
    _contentType: string
  ): Promise<void> {
    const filePath = this.resolveSafePath(key);

    try {
      await mkdir(path.dirname(filePath), { recursive: true });
      await writeFile(filePath, data);
    } catch (err) {
      console.error("[storage] writeFile failed", key, err);

      throw new HttpError(
        502,
        "Failed to write file to storage."
      );
    }
  }

  /** Deletes obsolete files and prunes empty directories. */
  async remove(keys: string[]): Promise<void> {
    if (keys.length === 0) return;

    const parentDirs = new Set<string>();

    for (const key of keys) {
      try {
        const filePath = this.resolveSafePath(key);

        await rm(filePath, { force: true });

        parentDirs.add(path.dirname(filePath));
      } catch (err) {
        console.error("[storage] remove failed", key, err);
      }
    }

    for (const dir of parentDirs) {
      await this.pruneEmptyAncestors(dir);
    }
  }

  /** Removes empty directories without deleting the storage root. */
  private async pruneEmptyAncestors(
    startDir: string
  ): Promise<void> {
    let current = startDir;

    const minDepth = this.root.split(path.sep).length + 2;

    while (
      current.startsWith(this.root + path.sep) &&
      current.split(path.sep).length > minDepth
    ) {
      try {
        await rmdir(current);
        current = path.dirname(current);
      } catch {
        break;
      }
    }
  }
}
