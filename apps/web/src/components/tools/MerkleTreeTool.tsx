"use client";

import * as React from "react";
import { verifyMerkleInclusion } from "@fileonchain/protocol";
import { ToolOutput, ToolTextArea, useToolUse } from "@/components/tools/ToolField";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { parseExpectedSha256 } from "@/lib/hash/expected";
import { MAX_LEAVES, readLeaves, readProof, treeFor, type LeafMode } from "@/lib/tools/merkle";

const EXAMPLE = "first entry\nsecond entry\nthird entry";

const shorten = (value: string): string => (value.length > 60 ? `${value.slice(0, 57)}…` : value);

/** Check one item against a root somebody else published. */
const ProofChecker = () => {
  const [leaf, setLeaf] = React.useState("");
  const [index, setIndex] = React.useState("0");
  const [count, setCount] = React.useState("");
  const [proof, setProof] = React.useState("");
  const [root, setRoot] = React.useState("");

  const leafHex = parseExpectedSha256(leaf);
  const rootHex = parseExpectedSha256(root);
  const ready = leafHex !== null && rootHex !== null && index !== "" && count !== "";
  const included = ready && verifyMerkleInclusion(leafHex, Number(index), readProof(proof), rootHex, Number(count));

  return (
    <details className="rounded-md border border-border p-4">
      <summary className="cursor-pointer text-sm font-medium text-foreground">Check a proof someone gave you</summary>
      <div className="mt-4 space-y-4">
        <Input label="SHA-256 of the item" value={leaf} onChange={(e) => setLeaf(e.target.value)} className="font-mono" autoComplete="off" spellCheck={false} fullWidth />
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Position (first is 0)" type="number" min={0} value={index} onChange={(e) => setIndex(e.target.value)} fullWidth />
          <Input label="Items in the list" type="number" min={1} value={count} onChange={(e) => setCount(e.target.value)} fullWidth />
        </div>
        <ToolTextArea label="Proof hashes" rows={3} value={proof} onValue={setProof} />
        <Input label="Merkle root" value={root} onChange={(e) => setRoot(e.target.value)} className="font-mono" autoComplete="off" spellCheck={false} fullWidth />
        <p aria-live="polite" className={ready ? (included ? "text-sm font-medium text-success" : "text-sm font-medium text-danger") : "text-sm text-muted"}>
          {!ready
            ? "Fill in every field to check."
            : included
              ? "Included. This item is in the list the root was made from."
              : "Not included. The item, position, count, proof, or root does not fit the others."}
        </p>
      </div>
    </details>
  );
};

/** Build a Merkle root and per-item proofs with the protocol's own code. */
const MerkleTreeTool = () => {
  const [text, setText] = React.useState(EXAMPLE);
  const [mode, setMode] = React.useState<LeafMode>("text");
  const [selected, setSelected] = React.useState(0);
  const deferred = React.useDeferredValue(text);
  const input = React.useMemo(() => readLeaves(deferred, mode), [deferred, mode]);
  const tree = React.useMemo(() => treeFor(input), [input]);
  const onUse = useToolUse("merkle_tree");

  const index = Math.min(selected, input.leaves.length - 1);
  const proof = tree ? tree.proofFor(index) : [];
  const error =
    input.leaves.length > MAX_LEAVES
      ? `This page handles up to ${MAX_LEAVES.toLocaleString("en-US")} items. Use the SDK for longer lists.`
      : input.invalid.length > 0
        ? `Line ${input.invalid[0]} does not start with a SHA-256 value (64 characters, 0 to 9 and a to f).`
        : null;

  return (
    <section aria-label="Merkle tree calculator" className="space-y-5 rounded-lg border border-border bg-surface p-5 md:p-6">
      <Select
        label="Each line is"
        value={mode}
        onChange={(event) => {
          setMode(event.target.value as LeafMode);
          onUse();
        }}
      >
        <option value="text">Text to hash first</option>
        <option value="digest">A SHA-256 value, or a SHA256SUMS line</option>
      </Select>
      <ToolTextArea
        label="Items, one per line"
        rows={6}
        value={text}
        error={error}
        onValue={(value) => {
          setText(value);
          onUse();
        }}
      />
      {tree ? (
        <>
          <ToolOutput
            label="Merkle root"
            value={tree.root}
            note={`${tree.leafCount.toLocaleString("en-US")} ${tree.leafCount === 1 ? "item" : "items"}. Keep this count with the root: a proof cannot be checked without it.`}
          />
          <Select label="Show the proof for" value={index} onChange={(event) => setSelected(Number(event.target.value))} fullWidth>
            {input.lines.map((line, i) => (
              <option key={i} value={i}>
                {i}: {shorten(line)}
              </option>
            ))}
          </Select>
          <ToolOutput label="SHA-256 of this item" value={input.leaves[index]} />
          {proof.length > 0 ? (
            <ToolOutput label={`Proof, ${proof.length} ${proof.length === 1 ? "hash" : "hashes"}`} value={proof.join("\n")} />
          ) : (
            <p className="text-sm text-muted">A list of one item needs no proof hashes.</p>
          )}
        </>
      ) : null}
      <ProofChecker />
    </section>
  );
};

export default MerkleTreeTool;
