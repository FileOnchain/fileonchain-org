import * as React from "react";
import Link from "next/link";
import type { RelatedLink } from "@/lib/learn/load";

/** Onward links at the end of a guide, comparison, definition, or tool. */
const RelatedLinks = ({ links, title = "Related" }: { links: readonly RelatedLink[]; title?: string }) =>
  links.length === 0 ? null : (
    <section className="mt-14 border-t border-border pt-8">
      <h2 className="text-lg font-semibold text-foreground">{title}</h2>
      <ul className="mt-4 grid gap-x-8 gap-y-5 sm:grid-cols-2">
        {links.map((link) => (
          <li key={link.href}>
            <Link
              href={link.href}
              className="font-medium text-foreground underline decoration-primary/40 underline-offset-4 hover:text-primary"
            >
              {link.title}
            </Link>
            <p className="mt-1 line-clamp-3 text-sm leading-relaxed text-muted">{link.description}</p>
          </li>
        ))}
      </ul>
    </section>
  );

export default RelatedLinks;
