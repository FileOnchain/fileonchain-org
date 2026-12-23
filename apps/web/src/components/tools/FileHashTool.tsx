"use client";

import * as React from "react";
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex } from "@noble/hashes/utils.js";
import CopyButton from "@/components/ui/CopyButton";
import { Input } from "@/components/ui/Input";
import { trackEvent } from "@/lib/analytics";
import { formatBytes } from "@/lib/cid/format";
import { cn } from "@/lib/cn";
import { parseExpectedSha256 } from "@/lib/hash/expected";

interface HashedFile {
  name: string;
  size: number;
  digest: string;
}

/** Hash a file as a stream, so a multi-gigabyte file never sits in memory. */
const hashFile = async (file: File, onProgress: (fraction: number) => void, isStale: () => boolean) => {
  const hasher = sha256.create();
  const reader = file.stream().getReader();
  let read = 0;
  let painted = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (isStale()) {
      await reader.cancel();
      return null;
    }
    hasher.update(value);
    read += value.byteLength;
    if (performance.now() - painted > 100) {
      painted = performance.now();
      onProgress(file.size ? read / file.size : 1);
    }
  }
  return bytesToHex(hasher.digest());
};

/**
 * SHA-256 file checker. Everything happens in the page: the file is read
 * through the File API and is never sent anywhere.
 */
const FileHashTool = () => {
  const [result, setResult] = React.useState<HashedFile | null>(null);
  const [progress, setProgress] = React.useState<number | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [expectedText, setExpectedText] = React.useState("");
  const [dragActive, setDragActive] = React.useState(false);
  /** Bumped per file, so a slower earlier file cannot overwrite a newer one. */
  const run = React.useRef(0);

  const expected = parseExpectedSha256(expectedText);
  const verdict = result && expected ? (result.digest === expected ? "match" : "mismatch") : null;

  const start = async (file: File | undefined) => {
    if (!file) return;
    const id = ++run.current;
    setError(null);
    setResult(null);
    setProgress(0);
    try {
      const digest = await hashFile(file, setProgress, () => run.current !== id);
      if (digest === null || run.current !== id) return;
      setResult({ name: file.name, size: file.size, digest });
      trackEvent("file_hash", {
        outcome: expected ? (digest === expected ? "match" : "mismatch") : "hashed",
      });
    } catch {
      if (run.current === id) setError("This file could not be read. If it is a folder, compress it first and try the archive.");
    } finally {
      if (run.current === id) setProgress(null);
    }
  };

  return (
    <section aria-label="SHA-256 file hash checker" className="rounded-lg border border-border bg-surface p-5 md:p-6">
      <label
        onDragOver={(event) => {
          event.preventDefault();
          setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragActive(false);
          void start(event.dataTransfer.files[0]);
        }}
        className={cn(
          "flex cursor-pointer flex-col items-center justify-center rounded-md border border-dashed px-4 py-10 text-center transition-colors duration-base focus-within:ring-2 focus-within:ring-primary",
          dragActive ? "border-primary bg-primary/5" : "border-border hover:border-primary/50",
        )}
      >
        <span className="font-medium text-foreground">Drop a file here, or choose one</span>
        <span className="mt-1 text-sm text-muted">It is hashed in this page and not uploaded.</span>
        <input
          type="file"
          className="sr-only"
          onChange={(event) => {
            void start(event.target.files?.[0]);
            event.target.value = "";
          }}
        />
      </label>

      <div className="mt-5">
        <Input
          label="Expected SHA-256 (optional)"
          placeholder="Paste a checksum to compare"
          value={expectedText}
          onChange={(event) => setExpectedText(event.target.value)}
          className="font-mono"
          autoComplete="off"
          spellCheck={false}
          fullWidth
          error={
            expectedText.trim() && !expected
              ? "Paste one SHA-256 value: 64 characters, 0 to 9 and a to f."
              : undefined
          }
        />
      </div>

      <div aria-live="polite" className="mt-5">
        {error ? <p className="text-sm text-danger">{error}</p> : null}
        {progress !== null ? (
          <div className="flex items-center gap-3 text-sm text-muted">
            <progress value={progress} max={1} aria-label="Hashing" className="h-1.5 flex-1 accent-primary" />
            <span className="tabular-nums">{Math.round(progress * 100)}%</span>
          </div>
        ) : null}
        {result ? (
          <div>
            <p className="break-words text-sm text-muted">
              {result.name} · {formatBytes(result.size)}
            </p>
            <div className="mt-2 flex items-start gap-3">
              <code className="min-w-0 flex-1 break-all rounded-md bg-surface-elevated px-3 py-2 font-mono text-sm text-foreground">
                {result.digest}
              </code>
              <CopyButton value={result.digest} ariaLabel="Copy SHA-256 digest" />
            </div>
            {verdict === "match" ? (
              <p className="mt-3 text-sm font-medium text-success">
                Match. This file is identical to the one that checksum was made from.
              </p>
            ) : null}
            {verdict === "mismatch" ? (
              <p className="mt-3 text-sm font-medium text-danger">
                No match. This is a different file, a different version, or a damaged download.
              </p>
            ) : null}
          </div>
        ) : null}
      </div>
    </section>
  );
};

export default FileHashTool;
