// Browser-side helper: prepare -> upload straight to server storage -> commit.
import { PLAYGROUND_CONFIG } from "@/lib/playground/config";
import { mapLimit } from "@/lib/playground/map-limit";
import type {
  CommitResponseDto,
  PrepareResponseDto,
} from "@/lib/playground/dto/publish.dto";

export interface PublishInput {
  playgroundId: string;
  html: string;
  css: string;
  javascript: string;
  assets: { id: string; name: string; file: File }[];
}

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(json.error ?? "Publish failed.");
  return json as T;
}

async function uploadAsset(
  uploadUrl: string,
  token: string,
  contentType: string,
  file: File,
): Promise<void> {
  const response = await fetch(uploadUrl, {
    method: "PUT",
    headers: {
      "Content-Type": contentType,
      "x-upload-token": token,
    },
    body: file,
  });

  if (!response.ok) {
    const json = await response.json().catch(() => ({}));
    throw new Error(json.error ?? `Upload failed for ${file.name}.`);
  }
}

export async function publishPlayground(
  input: PublishInput,
): Promise<CommitResponseDto> {
  const { playgroundId, html, css, javascript, assets } = input;
  const base = `/api/playgrounds/${playgroundId}/publish`;

  // Same list, same order in both calls: the server derives the file paths from it.
  const meta = assets.map(({ id, name }) => ({ id, name }));

  const prepared = await postJson<PrepareResponseDto>(`${base}/prepare`, {
    assets: assets.map(({ id, name, file }) => ({ id, name, size: file.size })),
  });

  const fileById = new Map(assets.map((a) => [a.id, a.file]));
  await mapLimit(prepared.uploads, PLAYGROUND_CONFIG.concurrency, async (u) => {
    const file = fileById.get(u.id);
    if (!file) throw new Error(`Missing file for asset ${u.id}.`);

    await uploadAsset(`${base}/upload`, u.token, u.contentType, file);
  });

  return postJson<CommitResponseDto>(`${base}/commit`, {
    publishId: prepared.publishId,
    html,
    css,
    javascript,
    assets: meta,
  });
}