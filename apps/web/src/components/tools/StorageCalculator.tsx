"use client";

import * as React from "react";
import Link from "next/link";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { chunksFor, familyPath, storageRows } from "@/lib/networks/pages";

const UNITS = { KB: 1024, MB: 1024 ** 2, GB: 1024 ** 3 } as const;
type Unit = keyof typeof UNITS;

const ROWS = storageRows();

/** Chunks per network family for a file size, from the SDK's own limits. */
const StorageCalculator = () => {
  const [amount, setAmount] = React.useState("1");
  const [unit, setUnit] = React.useState<Unit>("MB");
  const value = Number(amount);
  const bytes = Number.isFinite(value) && value > 0 ? Math.ceil(value * UNITS[unit]) : null;

  return (
    <section aria-label="Onchain storage calculator" className="rounded-lg border border-border bg-surface p-5 md:p-6">
      <div className="flex items-start gap-3">
        <Input
          label="File size"
          type="number"
          inputMode="decimal"
          min={0}
          step="any"
          value={amount}
          onChange={(event) => setAmount(event.target.value)}
          error={bytes === null ? "Enter a size above zero." : undefined}
        />
        <Select label="Unit" value={unit} onChange={(event) => setUnit(event.target.value as Unit)}>
          {Object.keys(UNITS).map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </Select>
      </div>
      <div className="mt-5 overflow-x-auto">
        <table className="w-full min-w-[30rem] text-left text-sm">
          <caption className="sr-only">Chunks needed on each network family</caption>
          <thead>
            <tr className="border-b border-border text-muted">
              <th scope="col" className="py-2 pr-4 font-medium">Network family</th>
              <th scope="col" className="py-2 pr-4 text-right font-medium">Chunks needed</th>
              <th scope="col" className="py-2 pr-4 text-right font-medium">File bytes per chunk</th>
              <th scope="col" className="py-2 font-medium">Uploads today</th>
            </tr>
          </thead>
          <tbody>
            {ROWS.map((row) => {
              const chunks = bytes === null ? null : chunksFor(row.family, bytes);
              return (
                <tr key={row.family} className="border-b border-border/60 last:border-b-0">
                  <th scope="row" className="py-2 pr-4 font-medium text-foreground">
                    <Link href={familyPath(row.family)} className="hover:text-primary hover:underline underline-offset-4">
                      {row.name}
                    </Link>
                  </th>
                  <td className="py-2 pr-4 text-right tabular-nums text-foreground">
                    {row.chunkBytes === null ? "Hash only" : (chunks?.toLocaleString("en-US") ?? "")}
                  </td>
                  <td className="py-2 pr-4 text-right tabular-nums text-muted">
                    {row.chunkBytes === null ? "None" : row.chunkBytes.toLocaleString("en-US")}
                  </td>
                  <td className="py-2 text-muted">{row.open ? "Open" : "Not yet"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
};

export default StorageCalculator;
