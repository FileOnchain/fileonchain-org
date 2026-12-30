"use client";

import * as React from "react";
import { ToolOutput, ToolTextArea, useToolUse } from "@/components/tools/ToolField";
import { canonicalizeJson } from "@/lib/tools/canonicalize";

const EXAMPLE = `{
  "size": 41,
  "name": "run-42.txt",
  "tags": ["report", "final"]
}`;

/** JSON in, canonical JSON and its SHA-256 out. Runs in the page. */
const JsonCanonicalizer = () => {
  const [text, setText] = React.useState(EXAMPLE);
  const deferred = React.useDeferredValue(text);
  const result = React.useMemo(() => (deferred.trim() ? canonicalizeJson(deferred) : null), [deferred]);
  const onUse = useToolUse("json_canonicalizer");

  return (
    <section aria-label="JSON canonicalizer" className="space-y-5 rounded-lg border border-border bg-surface p-5 md:p-6">
      <ToolTextArea
        label="JSON"
        rows={8}
        value={text}
        error={result && !result.ok ? result.error : null}
        onValue={(value) => {
          setText(value);
          onUse();
        }}
      />
      {result?.ok ? (
        <>
          <ToolOutput
            label="Canonical JSON"
            value={result.canonical}
            note={result.changed ? `${result.bytes.toLocaleString("en-US")} bytes.` : "Your input was already canonical."}
          />
          <ToolOutput label="SHA-256 of the canonical form" value={result.sha256} />
          {result.numericKeyOrder ? (
            <p className="text-sm text-warning">
              This document has keys that are whole numbers. JavaScript writes those first, in numeric order, so a
              tool in another language may give a different hash. Rename them, for example 10 to k10.
            </p>
          ) : null}
        </>
      ) : null}
    </section>
  );
};

export default JsonCanonicalizer;
