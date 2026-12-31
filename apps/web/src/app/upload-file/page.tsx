import type { Metadata } from "next";
import { PageShell } from "@/components/layout/PageShell";
import { PageHeader } from "@/components/layout/PageHeader";
import PageJsonLd from "@/components/PageJsonLd";
import PostBody from "@/components/blog/PostBody";
import UploadFileSection from "@/components/upload/UploadFileSection";
import { parseBlocks } from "@/lib/blog/parse";
import { pageMetadata } from "@/lib/seo";

// Server page: metadata lives here directly; the upload flow itself is the
// client-only UploadFileSection (same component as the home-page dropzone).
export const metadata: Metadata = pageMetadata({
  title: "Upload a File Onchain or Seal Its Hash",
  description:
    "Put any file onchain: it is hashed in your browser and sealed into portable evidence. Anchor the hash on the networks you pick. Storage is optional.",
  path: "/upload-file",
  socialDescription:
    "Hash any file in your browser, seal it into an evidence package, and anchor it on the networks you pick. Storage is opt-in: by default only the hash leaves your machine.",
});

/** Server-rendered, because the upload flow above it is client-only. */
const EXPLAINER = parseBlocks(`
## What happens when you drop a file

1. **It is hashed in this page.** Your browser works out a fingerprint of the exact bytes. Nothing has been sent yet.
2. **You choose where the bytes live.** "Anchor only" publishes the fingerprint and keeps the file with you. The other choices store the bytes on a network or link to a copy you host.
3. **You pick a network and sign.** Your wallet sends one small transaction, or several if you store the bytes. You pay the network's fee, or use account credits.
4. **You download an evidence file.** Keep it together with the original. Anyone can check the pair in the [verifier](/verify).

## Before you store the file itself

Bytes written to a public network can be read by anyone and cannot be deleted. Store a file only if it is meant to be public. To show that a private file existed, the fingerprint is enough.

A large file takes many chunks on some networks. The [storage calculator](/tools/storage-calculator) shows how many, and the [storage guide](/guides/store-a-file-on-chain) explains how to read the file back.

## What you can show afterwards

That this exact file existed by the time of the transaction, and whether it has changed since. Not who wrote it, or whether it is true. The guide to [proving a file existed on a date](/guides/prove-a-file-existed-on-a-date) goes through it step by step.
`);

/**
 * /upload-file — the standalone home of the core upload flow. Same
 * UploadFileSection the home-page dropzone renders, framed as an interior
 * route so the header nav can link straight to it.
 */
export default function UploadFilePage() {
  return (
    <PageShell size="wide" padding="lg" atmosphere>
      <PageJsonLd path="/upload-file" />
      <PageHeader
        className="mb-8"
        index="01"
        kicker="Upload"
        title="Put a file onchain"
        lede="Drop any file — a document, a photo, a dataset, an agent output. It's hashed in your browser and sealed into an evidence package; storing the bytes onchain is an optional choice — by default nothing but the hash leaves your machine."
      />
      <UploadFileSection withHeader={false} />
      <div className="mx-auto mt-16 max-w-3xl">
        <PostBody blocks={EXPLAINER} />
      </div>
    </PageShell>
  );
}
