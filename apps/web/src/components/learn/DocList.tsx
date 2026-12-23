import * as React from "react";
import Link from "next/link";
import type { LearnDoc } from "@/lib/learn/parse";

/** Index listing: linked title, then the page's own direct answer. */
const DocList = ({ docs }: { docs: readonly LearnDoc[] }) => (
  <ul className="mt-6 divide-y divide-border border-y border-border">
    {docs.map((doc) => (
      <li key={doc.slug} className="py-6">
        <h2 className="text-lg font-semibold tracking-tight text-foreground">
          <Link href={doc.path} className="hover:text-primary">
            {doc.title}
          </Link>
        </h2>
        <p className="mt-2 max-w-[75ch] text-sm leading-relaxed text-muted">{doc.answer}</p>
      </li>
    ))}
  </ul>
);

export default DocList;
