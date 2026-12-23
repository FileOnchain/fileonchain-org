import * as React from "react";
import Link from "next/link";
import type { LearnDoc } from "@/lib/learn/parse";

/** Glossary terms a page uses, linked to their definitions. */
const TermLinks = ({ terms }: { terms: readonly LearnDoc[] }) =>
  terms.length === 0 ? null : (
    <section className="mt-12">
      <h2 className="text-sm font-semibold text-foreground">Terms used on this page</h2>
      <ul className="mt-3 flex flex-wrap gap-2">
        {terms.map((term) => (
          <li key={term.slug}>
            <Link
              href={term.path}
              title={term.answer}
              className="inline-block rounded-md border border-border bg-surface px-2.5 py-1 text-sm text-muted transition-colors duration-base hover:border-primary/50 hover:text-foreground"
            >
              {term.title}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );

export default TermLinks;
