import * as React from "react";
import Link from "next/link";

/** `[name, path]` pairs, root first: the same input as `breadcrumbList()`. */
export type Crumbs = readonly (readonly [name: string, path: string])[];

/** Visible trail matching the page's `BreadcrumbList`; the last item is the page itself. */
const Breadcrumbs = ({ items }: { items: Crumbs }) => (
  <nav aria-label="Breadcrumb">
    <ol className="flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-xs text-muted">
      {items.map(([name, path], i) => (
        <li key={path} className="flex items-center gap-2">
          {i > 0 ? <span aria-hidden>/</span> : null}
          {i === items.length - 1 ? (
            <span aria-current="page" className="text-foreground">{name}</span>
          ) : (
            <Link href={path} className="transition-colors duration-base hover:text-primary">
              {name}
            </Link>
          )}
        </li>
      ))}
    </ol>
  </nav>
);

export default Breadcrumbs;
