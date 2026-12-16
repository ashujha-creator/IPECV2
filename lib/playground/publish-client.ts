// Browser-side helper: prepare -> upload straight to server storage -> commit.
import { PLAYGROUND_CONFIG } from "@/lib/playground/config";
import { mapLimit } from "@/lib/playground/map-limit";
import type {
  CommitResponseDto,
  PrepareResponseDto,
} from "@/lib/playground/dto/publish.dto";

export type PublishProgress =
  | { stage: "preparing" }
  | { stage: "uploading"; completed: number; total: number }
  | { stage: "committing" };

export interface PublishInput {
  playgroundId: string;
  html: string;
  css: string;
  javascript: string;
  assets: { id: string; name: string; file: File }[];
  signal?: AbortSignal;
  onProgress?: (progress: PublishProgress) => void;
}

class PublishHttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

async function postJson<T>(
  url: string,
  body: unknown,
  signal?: AbortSignal,
): Promise<T> {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });

  const json = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new PublishHttpError(
      response.status,
      json.error ?? "Publish failed.",
    );
  }
  return json as T;
}

async function uploadAssetWithRetry(
  uploadUrl: string,
  token: string,
  contentType: string,
  file: File,
  signal?: AbortSignal,
  maxRetries = 2,
): Promise<void> {
  let attempt = 0;

  while (true) {
    try {
      const response = await fetch(uploadUrl, {
        method: "PUT",
        headers: {
          "Content-Type": contentType,
          "x-upload-token": token,
        },
        body: file,
        signal,
      });

      if (!response.ok) {
        const json = await response.json().catch(() => ({}));
        throw new PublishHttpError(
          response.status,
          json.error ?? `Upload failed for ${file.name}.`,
        );
      }
      return;
    } catch (error) {
      if (signal?.aborted) throw error;

      const isTransient =
        !(error instanceof PublishHttpError) || error.status >= 500;

      if (!isTransient || attempt >= maxRetries) {
        throw error;
      }

      attempt += 1;
      await new Promise((resolve) => setTimeout(resolve, 400 * attempt));
    }
  }
}

export async function publishPlayground(
  input: PublishInput,
): Promise<CommitResponseDto> {
  const {
    playgroundId,
    html,
    css,
    javascript,
    assets,
    signal,
    onProgress,
  } = input;
  const base = `/api/playgrounds/${playgroundId}/publish`;

  // Same list, same order in both calls: the server derives file paths from it.
  const meta = assets.map(({ id, name }) => ({ id, name }));

  onProgress?.({ stage: "preparing" });

  const prepared = await postJson<PrepareResponseDto>(
    `${base}/prepare`,
    {
      assets: assets.map(({ id, name, file }) => ({
        id,
        name,
        size: file.size,
      })),
    },
    signal,
  );

  const total = prepared.uploads.length;
  let completed = 0;

  if (total > 0) {
    onProgress?.({ stage: "uploading", completed: 0, total });
  }

  const fileById = new Map(assets.map((a) => [a.id, a.file]));
  await mapLimit(
    prepared.uploads,
    PLAYGROUND_CONFIG.concurrency,
    async (u) => {
      const file = fileById.get(u.id);
      if (!file) throw new Error(`Missing file for asset ${u.id}.`);

      await uploadAssetWithRetry(
        `${base}/upload`,
        u.token,
        u.contentType,
        file,
        signal,
      );

      completed += 1;
      onProgress?.({ stage: "uploading", completed, total });
    },
  );

  onProgress?.({ stage: "committing" });

  return postJson<CommitResponseDto>(
    `${base}/commit`,
    {
      publishId: prepared.publishId,
      html,
      css,
      javascript,
      assets: meta,
    },
    signal,
  );
}