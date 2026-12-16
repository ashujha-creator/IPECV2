"use client";

import { useEffect, useState } from "react";

type PublishDialogProps = {
  onClose: () => void;
  onCreated: (playground: { id: string; slug: string }) => void;
};

type SlugStatus =
  | { state: "idle" }
  | { state: "checking" }
  | { state: "available" }
  | { state: "unavailable"; reason: string };

export default function PublishDialog({
  onClose,
  onCreated,
}: PublishDialogProps) {
  const [slug, setSlug] = useState("");
  const [status, setStatus] = useState<SlugStatus>({ state: "idle" });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    const trimmed = slug.trim().toLowerCase();

    if (!trimmed) {
      setStatus({ state: "idle" });
      return;
    }

    setStatus({ state: "checking" });
    const controller = new AbortController();

    const timeout = setTimeout(async () => {
      try {
        const response = await fetch(
          `/api/playgrounds/check-slug?slug=${encodeURIComponent(trimmed)}`,
          { signal: controller.signal },
        );
        const data = await response.json();

        if (controller.signal.aborted) return;

        if (data.available) {
          setStatus({ state: "available" });
        } else {
          setStatus({
            state: "unavailable",
            reason: data.reason ?? "That slug is taken.",
          });
        }
      } catch (error) {
        if ((error as { name?: string })?.name === "AbortError") return;
        setStatus({
          state: "unavailable",
          reason: "Could not check slug right now.",
        });
      }
    }, 350);

    return () => {
      clearTimeout(timeout);
      controller.abort();
    };
  }, [slug]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !isSubmitting) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isSubmitting, onClose]);

  const handleSubmit = async (event?: React.FormEvent) => {
    event?.preventDefault();
    if (status.state !== "available" || isSubmitting) return;

    setIsSubmitting(true);
    setSubmitError(null);

    try {
      const response = await fetch("/api/playgrounds", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug: slug.trim().toLowerCase() }),
      });

      const data = await response.json();

      if (!response.ok) {
        setSubmitError(data.error ?? "Failed to create playground.");
        return;
      }

      onCreated({ id: data.playground.id, slug: data.playground.slug });
    } catch {
      setSubmitError("Network error while creating playground.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="publish-dialog-title"
      onClick={() => {
        if (!isSubmitting) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm rounded-lg border border-gray-700 bg-[#252526] p-5 text-white shadow-xl"
      >
        <h2 id="publish-dialog-title" className="text-base font-medium">
          Reserve a playground URL
        </h2>
        <p className="mt-1 text-xs text-gray-400">
          Your playground will be hosted at{" "}
          <span className="font-mono text-gray-300">
            /p/{slug.trim().toLowerCase() || "<slug>"}
          </span>
        </p>

        <input
          autoFocus
          value={slug}
          disabled={isSubmitting}
          onChange={(event) => {
            setSlug(event.target.value);
            if (submitError) setSubmitError(null);
          }}
          placeholder="my-cool-page"
          aria-label="Playground slug"
          className="mt-3 w-full rounded bg-[#1e1e1e] px-3 py-2 text-sm text-white outline-none ring-1 ring-gray-700 focus:ring-blue-500 disabled:opacity-60"
        />

        <div className="mt-1.5 min-h-4 text-xs" aria-live="polite">
          {status.state === "checking" && (
            <span className="text-gray-400">Checking availability…</span>
          )}
          {status.state === "available" && (
            <span className="text-emerald-400">✓ Available</span>
          )}
          {status.state === "unavailable" && (
            <span className="text-red-400">{status.reason}</span>
          )}
        </div>

        {submitError && (
          <p className="mt-1.5 rounded bg-red-950/50 px-2.5 py-1.5 text-xs text-red-300">
            {submitError}
          </p>
        )}

        <div className="mt-4 flex justify-end gap-2">
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            className="rounded px-3 py-1.5 text-xs text-gray-300 hover:bg-gray-700 disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={status.state !== "available" || isSubmitting}
            className="rounded bg-blue-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isSubmitting ? "Reserving…" : "Reserve & Continue"}
          </button>
        </div>
      </form>
    </div>
  );
}