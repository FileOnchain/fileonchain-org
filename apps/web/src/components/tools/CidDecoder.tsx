"use client";

import * as React from "react";
import { ToolOutput, ToolTextArea, useToolUse } from "@/components/tools/ToolField";
import { decodeCid, isSha256Hex, rawCidFromSha256, type DecodedCid } from "@/lib/tools/cid";

/** The example used in the CID specification. */
const EXAMPLE = "zb2rhe5P4gXftAwvA4eXQ5HJwsER2owDyS9sKaQRRVQPn93bA";

type Reading =
  | { kind: "cid"; decoded: DecodedCid }
  | { kind: "digest"; cid: string }
  | { kind: "error"; message: string }
  | null;

const read = (text: string): Reading => {
  if (!text.trim()) return null;
  if (isSha256Hex(text)) return { kind: "digest", cid: rawCidFromSha256(text) };
  try {
    return { kind: "cid", decoded: decodeCid(text) };
  } catch (error) {
    return { kind: "error", message: error instanceof Error ? error.message : "This is not a CID." };
  }
};

/** CID in, its parts out; or a SHA-256 in, the matching raw CID out. */
const CidDecoder = () => {
  const [text, setText] = React.useState(EXAMPLE);
  const reading = React.useMemo(() => read(text), [text]);
  const onUse = useToolUse("cid_decoder");

  return (
    <section aria-label="CID decoder" className="space-y-5 rounded-lg border border-border bg-surface p-5 md:p-6">
      <ToolTextArea
        label="CID, ipfs:// link, gateway URL, or SHA-256"
        rows={2}
        value={text}
        error={reading?.kind === "error" ? reading.message : null}
        onValue={(value) => {
          setText(value);
          onUse();
        }}
      />
      {reading?.kind === "digest" ? (
        <ToolOutput
          label="CID for this SHA-256"
          value={reading.cid}
          note="CIDv1, raw codec. It is the file's CID only when the file was added as one block of raw bytes."
        />
      ) : null}
      {reading?.kind === "cid" ? (
        <>
          <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
            {(
              [
                ["Version", `CIDv${reading.decoded.version}`],
                ["Text encoding", reading.decoded.base],
                ["Content type", reading.decoded.codec],
                ["Hash function", `${reading.decoded.hash}, ${reading.decoded.digestBits} bits`],
              ] as const
            ).map(([term, value]) => (
              <div key={term}>
                <dt className="text-muted">{term}</dt>
                <dd className="mt-0.5 font-mono text-foreground">{value}</dd>
              </div>
            ))}
          </dl>
          <ToolOutput
            label="Digest (hex)"
            value={reading.decoded.digestHex}
            note={
              reading.decoded.digestIsFileSha256
                ? "Raw bytes hashed with SHA-256: this is the SHA-256 of the content itself."
                : "This is not the SHA-256 of the file, so it will not match a checksum."
            }
          />
          <ToolOutput label="As CIDv1, base32" value={reading.decoded.v1} />
          {reading.decoded.v0 ? <ToolOutput label="As CIDv0" value={reading.decoded.v0} /> : null}
        </>
      ) : null}
    </section>
  );
};

export default CidDecoder;
