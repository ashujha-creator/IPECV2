export const PLAYGROUND_CONFIG = {
  bucket: "page-media",
  storageRoot:
    process.env.PLAYGROUND_STORAGE_DIR ?? "/var/www/playground-storage",
  uploadTokenTtlMs: 15 * 60 * 1000, // 15 minutes to complete asset uploads
  maxAssetBytes: 5 * 1024 * 1024, // per asset
  maxCodeBytes: 1 * 1024 * 1024, // per html/css/js file
  maxTotalBytes: 50 * 1024 * 1024, // per playground
  maxAssets: 50,
  concurrency: 8, // parallel uploads in the browser

  prepareBodyLimit: 64 * 1024,
  commitBodyLimit: 4 * 1024 * 1024, // 3 code files (<= 1 MB each) + JSON overhead
} as const;

// Content types come from the extension, never from the client's File.type.
export const ASSET_TYPES: Readonly<Record<string, string>> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  avif: "image/avif",
  svg: "image/svg+xml",
  woff2: "font/woff2",
  woff: "font/woff",
  ttf: "font/ttf",
  otf: "font/otf",
  json: "application/json",
};