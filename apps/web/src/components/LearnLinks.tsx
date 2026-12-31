import * as React from "react";
import Link from "next/link";

/** The questions visitors arrive with, each answered by one page. */
const QUESTIONS = [
  { href: "/guides/prove-a-file-existed-on-a-date", label: "How do I prove a file existed on a certain date?" },
  { href: "/guides/store-a-file-on-chain", label: "How do I store a file on a blockchain?" },
  { href: "/guides/verify-an-evidence-package-offline", label: "Someone sent me an evidence file. How do I check it?" },
  { href: "/guides/seal-a-github-release", label: "How do I add evidence to a GitHub release?" },
  { href: "/guides/hash-signature-or-timestamp", label: "Do I need a hash, a signature, or a timestamp?" },
  { href: "/guides/why-a-sha-256-checksum-does-not-match", label: "Why does my file's checksum not match?" },
  { href: "/compare/fileonchain-vs-opentimestamps", label: "How is this different from OpenTimestamps?" },
  { href: "/compare/fileonchain-vs-ai-observability", label: "I already use LangSmith or Langfuse. Why this?" },
] as const;

const moreLink = "font-medium text-foreground underline decoration-primary/40 underline-offset-4 hover:text-primary";

const LearnLinks = () => (
  <section aria-labelledby="learn-heading" className="w-full">
    <h2 id="learn-heading" className="text-2xl font-bold tracking-tight text-foreground md:text-3xl">
      Start with your question
    </h2>
    <ul className="mt-6 grid border-t border-border md:grid-cols-2 md:gap-x-10">
      {QUESTIONS.map(({ href, label }) => (
        <li key={href} className="border-b border-border">
          <Link
            href={href}
            data-cta="learn_question"
            data-cta-location="home"
            className="block py-4 text-base text-foreground transition-colors duration-base hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            {label}
          </Link>
        </li>
      ))}
    </ul>
    <p className="mt-5 text-sm text-muted">
      More in the <Link href="/guides" className={moreLink}>guides</Link>,{" "}
      <Link href="/compare" className={moreLink}>comparisons</Link>,{" "}
      <Link href="/tools" className={moreLink}>free tools</Link>, and{" "}
      <Link href="/glossary" className={moreLink}>glossary</Link>.
    </p>
  </section>
);

export default LearnLinks;
