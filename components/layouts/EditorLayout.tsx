"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import CodeEditor from "./code-editor";
import Preview from "./preview";
import AssetsPanel from "./assets-pannel";
import PublishDialog from "./publish-dialog";
import { replaceAssetReferences } from "./asset-utils";
import type { FileType, ProjectAsset, ProjectFiles } from "./types";
import { ASSET_TYPES, PLAYGROUND_CONFIG } from "@/lib/playground/config";
import {
  publishPlayground,
  type PublishProgress,
} from "@/lib/playground/publish-client";

const initialFiles: ProjectFiles = {
  html: `<div class="card">
  <h1>Hello World</h1>
  <p>Edit the code and see the preview.</p>
</div>`,
  css: `body {
  font-family: Arial, sans-serif;
  padding: 40px;
}

.card {
  padding: 24px;
  background: #f5f5f5;
  border-radius: 12px;
}

h1 {
  color: #2563eb;
}`,
  javascript: `console.log("Hello from JavaScript");`,
};

type MobilePane = "code" | "preview" | "assets";

function escapeClosingTag(code: string, tagName: "script" | "style"): string {
  const pattern = new RegExp(`</(${tagName})`, "gi");
  return code.replace(pattern, "<\\/$1");
}

function buildPreviewHtml(
  currentFiles: ProjectFiles,
  currentAssets: ProjectAsset[],
): string {
  const html = replaceAssetReferences(currentFiles.html, currentAssets);
  const css = escapeClosingTag(
    replaceAssetReferences(currentFiles.css, currentAssets),
    "style",
  );
  const javascript = escapeClosingTag(currentFiles.javascript, "script");

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta
    http-equiv="Content-Security-Policy"
    content="
      default-src 'none';
      img-src data: blob:;
      style-src 'unsafe-inline';
      script-src 'unsafe-inline';
      font-src data: blob:;
    "
  />
  <style>${css}</style>
</head>
<body>
  ${html}
  <script>${javascript}</script>
</body>
</html>`;
}

function formatProgressLabel(progress: PublishProgress | null): string {
  if (!progress) return "Uploading…";
  if (progress.stage === "preparing") return "Preparing…";
  if (progress.stage === "uploading") {
    return `Uploading ${progress.completed}/${progress.total}…`;
  }
  return "Finalizing…";
}

export default function EditorLayout() {
  const [activeFile, setActiveFile] = useState<FileType>("html");
  const [mobilePane, setMobilePane] = useState<MobilePane>("code");
  const [isAssetsOpenDesktop, setIsAssetsOpenDesktop] = useState(true);
  const [isPreviewMaximized, setIsPreviewMaximized] = useState(false);

  const [files, setFiles] = useState<ProjectFiles>(initialFiles);
  const [assets, setAssets] = useState<ProjectAsset[]>([]);
  const [previewDocument, setPreviewDocument] = useState<string>(() =>
    buildPreviewHtml(initialFiles, []),
  );

  const [site, setSite] = useState<{ id: string; slug: string } | null>(null);
  const [isPublishOpen, setIsPublishOpen] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] =
    useState<PublishProgress | null>(null);
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [lastPublishedAt, setLastPublishedAt] = useState<Date | null>(null);
  const [copiedSlug, setCopiedSlug] = useState(false);

  const assetsRef = useRef<ProjectAsset[]>(assets);
  assetsRef.current = assets;

  const uploadAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      uploadAbortRef.current?.abort();
      for (const asset of assetsRef.current) {
        URL.revokeObjectURL(asset.dataUrl);
      }
    };
  }, []);

  const updateFile = (file: FileType, value: string) => {
    setFiles((previous) => ({
      ...previous,
      [file]: value,
    }));
  };

  const addAssets = async (incomingFiles: File[]) => {
    setBannerError(null);

    const remainingSlots = PLAYGROUND_CONFIG.maxAssets - assets.length;
    if (remainingSlots <= 0) {
      setBannerError(
        `Maximum of ${PLAYGROUND_CONFIG.maxAssets} assets reached.`,
      );
      return;
    }

    const maxMb = Math.round(PLAYGROUND_CONFIG.maxAssetBytes / (1024 * 1024));
    const validAssets: ProjectAsset[] = [];
    const rejectedReasons: string[] = [];

    for (const file of incomingFiles.slice(0, remainingSlots)) {
      const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
      if (!ext || !(ext in ASSET_TYPES)) {
        rejectedReasons.push(`"${file.name}" has an unsupported file type.`);
        continue;
      }
      if (file.size > PLAYGROUND_CONFIG.maxAssetBytes) {
        rejectedReasons.push(`"${file.name}" exceeds the ${maxMb} MB limit.`);
        continue;
      }

      const objectUrl = URL.createObjectURL(file);
      validAssets.push({
        id: crypto.randomUUID(),
        name: file.name,
        type: file.type || ASSET_TYPES[ext],
        size: file.size,
        file,
        dataUrl: objectUrl,
      });
    }

    if (incomingFiles.length > remainingSlots) {
      rejectedReasons.push(
        `Only ${remainingSlots} more asset(s) could be added (max ${PLAYGROUND_CONFIG.maxAssets}).`,
      );
    }

    if (validAssets.length > 0) {
      setAssets((previous) => [...previous, ...validAssets]);
    }

    if (rejectedReasons.length > 0) {
      setBannerError(rejectedReasons[0]);
    }
  };

  const removeAsset = (assetId: string) => {
    setAssets((previous) => {
      const target = previous.find((item) => item.id === assetId);
      if (target) {
        URL.revokeObjectURL(target.dataUrl);
      }
      return previous.filter((item) => item.id !== assetId);
    });
  };

  const insertAsset = (asset: ProjectAsset) => {
    const reference = `asset://${asset.id}`;
    setActiveFile("html");
    setMobilePane("code");

    setFiles((previous) => ({
      ...previous,
      html:
        previous.html + `\n<img src="${reference}" alt="${asset.name}" />\n`,
    }));
  };

  const executeUpload = useCallback(
    async (targetSite: { id: string; slug: string }) => {
      if (isUploading || lastPublishedAt !== null) return;

      uploadAbortRef.current?.abort();
      const controller = new AbortController();
      uploadAbortRef.current = controller;

      setIsUploading(true);
      setUploadProgress({ stage: "preparing" });
      setBannerError(null);

      try {
        await publishPlayground({
          playgroundId: targetSite.id,
          html: files.html,
          css: files.css,
          javascript: files.javascript,
          assets: assets.map(({ id, name, file }) => ({ id, name, file })),
          signal: controller.signal,
          onProgress: setUploadProgress,
        });

        if (!controller.signal.aborted) {
          setLastPublishedAt(new Date());
        }
      } catch (error) {
        if ((error as { name?: string })?.name === "AbortError") return;
        setBannerError(
          error instanceof Error ? error.message : "Failed to upload.",
        );
      } finally {
        if (!controller.signal.aborted) {
          setIsUploading(false);
          setUploadProgress(null);
        }
      }
    },
    [assets, files.css, files.html, files.javascript, isUploading, lastPublishedAt],
  );

  const runPreview = () => {
    setPreviewDocument(buildPreviewHtml(files, assets));
    setMobilePane("preview");
  };

  useEffect(() => {
    if (!isPreviewMaximized) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsPreviewMaximized(false);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isPreviewMaximized]);

  const resetProject = () => {
    const confirmed = window.confirm(
      "Reset HTML, CSS, JavaScript, and attached assets back to the starter template?",
    );
    if (!confirmed) return;

    for (const asset of assets) {
      URL.revokeObjectURL(asset.dataUrl);
    }

    setAssets([]);
    setFiles(initialFiles);
    setBannerError(null);
    setPreviewDocument(buildPreviewHtml(initialFiles, []));
  };

  const copyLiveUrl = async () => {
    if (!site) return;
    const url = `${window.location.origin}/p/${site.slug}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedSlug(true);
      setTimeout(() => setCopiedSlug(false), 2000);
    } catch {
      setBannerError("Could not copy URL to clipboard.");
    }
  };

  const isUploaded = lastPublishedAt !== null;

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-[#1e1e1e] text-white">
      {/* Top Toolbar */}
      <header className="flex min-h-12 shrink-0 flex-wrap items-center justify-between gap-2 border-b border-gray-700 bg-[#252526] px-2 py-1.5 sm:px-3">
        {/* Left: Assets toggle + File tabs */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setIsAssetsOpenDesktop((prev) => !prev)}
            className="hidden rounded px-2.5 py-1.5 text-xs font-medium text-gray-300 hover:bg-gray-700 lg:inline-flex"
            title="Toggle Assets Sidebar"
          >
            Assets ({assets.length})
          </button>

          <nav
            aria-label="Editor files"
            className="flex items-center rounded bg-[#1e1e1e] p-0.5"
          >
            {(["html", "css", "javascript"] as const).map((tab) => {
              const label =
                tab === "javascript" ? "JS" : tab.toUpperCase();
              const isActive = activeFile === tab;
              return (
                <button
                  key={tab}
                  type="button"
                  onClick={() => {
                    setActiveFile(tab);
                    setMobilePane("code");
                  }}
                  className={`rounded px-3 py-1 text-xs font-medium transition-colors sm:px-4 sm:text-sm ${
                    isActive
                      ? "bg-[#2d2d30] text-white shadow-xs"
                      : "text-gray-400 hover:text-gray-200"
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </nav>

          <button
            type="button"
            onClick={resetProject}
            className="ml-1 rounded bg-gray-700/80 px-2.5 py-1.5 text-xs font-medium text-gray-200 hover:bg-gray-600 sm:px-3"
          >
            Reset
          </button>
        </div>

        {/* Right: Actions & Live Status */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={runPreview}
            className="rounded bg-green-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-green-700 sm:px-4 sm:text-sm"
          >
            Run
          </button>

          {!site && (
            <button
              type="button"
              onClick={() => setIsPublishOpen(true)}
              className="rounded bg-purple-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-purple-700 sm:px-4 sm:text-sm"
            >
              Publish
            </button>
          )}

          {/* Only shown if slug is reserved and initial upload has not yet succeeded */}
          {site && !isUploaded && (
            <button
              type="button"
              onClick={() => executeUpload(site)}
              disabled={isUploading}
              className="rounded bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50 sm:px-4 sm:text-sm"
            >
              {isUploading ? formatProgressLabel(uploadProgress) : "Upload"}
            </button>
          )}

          {site && isUploaded && (
            <div className="flex items-center gap-1.5 rounded border border-emerald-700/60 bg-emerald-950/40 px-2.5 py-1 text-xs">
              <span className="h-2 w-2 rounded-full bg-emerald-400" />
              <a
                href={`/p/${site.slug}`}
                target="_blank"
                rel="noopener noreferrer"
                className="font-mono text-emerald-300 underline-offset-2 hover:underline"
              >
                /p/{site.slug}
              </a>
              <button
                type="button"
                onClick={copyLiveUrl}
                className="ml-1 rounded bg-emerald-800/60 px-1.5 py-0.5 text-[11px] text-emerald-100 hover:bg-emerald-700/70"
              >
                {copiedSlug ? "Copied" : "Copy"}
              </button>
            </div>
          )}
        </div>
      </header>

      {/* Mobile / Tablet Pane Switcher (< lg) */}
      <div className="flex shrink-0 border-b border-gray-700 bg-[#252526] lg:hidden">
        {(
          [
            { id: "code", label: "Code" },
            { id: "preview", label: "Preview" },
            { id: "assets", label: `Assets (${assets.length})` },
          ] as const
        ).map((pane) => (
          <button
            key={pane.id}
            type="button"
            onClick={() => setMobilePane(pane.id)}
            className={`flex-1 py-2 text-xs font-medium transition-colors ${
              mobilePane === pane.id
                ? "border-b-2 border-blue-500 bg-[#1e1e1e] text-white"
                : "text-gray-400 hover:text-gray-200"
            }`}
          >
            {pane.label}
          </button>
        ))}
      </div>

      {/* Dismissible Error Banner */}
      {bannerError && (
        <div
          role="alert"
          className="flex shrink-0 items-center justify-between gap-2 border-b border-red-800/60 bg-red-950/60 px-3 py-1.5 text-xs text-red-300"
        >
          <span>{bannerError}</span>
          <button
            type="button"
            onClick={() => setBannerError(null)}
            className="rounded px-1.5 py-0.5 text-red-200 hover:bg-red-900/60"
            aria-label="Dismiss error"
          >
            ✕
          </button>
        </div>
      )}

      {isPublishOpen && (
        <PublishDialog
          onClose={() => setIsPublishOpen(false)}
          onCreated={(created) => {
            setSite(created);
            setIsPublishOpen(false);
            void executeUpload(created);
          }}
        />
      )}

      {/* Main Responsive Workspace */}
      <main className="flex min-h-0 flex-1 overflow-hidden">
        {/* Assets Panel */}
        <aside
          className={`${
            mobilePane === "assets" ? "flex w-full" : "hidden"
          } shrink-0 flex-col border-r border-gray-700 lg:w-60 ${
            isAssetsOpenDesktop ? "lg:flex" : "lg:hidden"
          }`}
        >
          <AssetsPanel
            assets={assets}
            onAddAssets={addAssets}
            onRemoveAsset={removeAsset}
            onInsertAsset={insertAsset}
          />
        </aside>

        {/* Code Editor Panel */}
        <section
          className={`${
            mobilePane === "code" ? "flex w-full" : "hidden"
          } min-w-0 flex-1 flex-col border-gray-700 lg:flex lg:border-r`}
        >
          <CodeEditor
            language={activeFile}
            value={files[activeFile]}
            onChange={(value) => updateFile(activeFile, value)}
          />
        </section>

        {/* Live Preview Panel */}
        <section
          className={
            isPreviewMaximized
              ? "fixed inset-0 z-50 flex flex-col bg-white"
              : `${
                  mobilePane === "preview" ? "flex w-full" : "hidden"
                } min-w-0 flex-1 flex-col bg-white lg:flex`
          }
        >
          <div className="relative h-full w-full">
            <button
              type="button"
              onClick={() => setIsPreviewMaximized((prev) => !prev)}
              title={
                isPreviewMaximized
                  ? "Exit fullscreen (Esc)"
                  : "Maximize preview"
              }
              className="absolute right-2 top-2 z-10 rounded bg-gray-800/85 px-2.5 py-1 text-xs font-medium text-white shadow-xs hover:bg-gray-800"
            >
              {isPreviewMaximized ? "✕ Exit" : "⛶ Maximize"}
            </button>

            <Preview srcDoc={previewDocument} />
          </div>
        </section>
      </main>
    </div>
  );
}