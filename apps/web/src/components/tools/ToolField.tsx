"use client";

import * as React from "react";
import CopyButton from "@/components/ui/CopyButton";
import { type AnalyticsEvents, trackEvent } from "@/lib/analytics";
import { cn } from "@/lib/cn";

/** Fires `tool_use` once per mount, on the first edit rather than on load. */
export const useToolUse = (tool: AnalyticsEvents["tool_use"]["tool"]): (() => void) => {
  const sent = React.useRef(false);
  return () => {
    if (sent.current) return;
    sent.current = true;
    trackEvent("tool_use", { tool });
  };
};

interface ToolTextAreaProps extends Omit<React.TextareaHTMLAttributes<HTMLTextAreaElement>, "onChange"> {
  label: string;
  error?: string | null;
  onValue: (value: string) => void;
}

/** Labelled monospace text area with its error announced to screen readers. */
export const ToolTextArea = ({ label, error, onValue, className, ...rest }: ToolTextAreaProps) => {
  const id = React.useId();
  return (
    <div>
      <label htmlFor={id} className="text-sm font-medium text-foreground">
        {label}
      </label>
      <textarea
        id={id}
        spellCheck={false}
        autoComplete="off"
        aria-invalid={error ? "true" : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        onChange={(event) => onValue(event.target.value)}
        className={cn(
          "mt-1.5 w-full resize-y rounded-md border bg-surface p-3 font-mono text-sm text-foreground placeholder:text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
          error ? "border-danger" : "border-border",
          className,
        )}
        {...rest}
      />
      {error ? (
        <p id={`${id}-error`} role="alert" className="mt-1.5 text-sm text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
};

/** One computed value with a copy button; `value` may be long. */
export const ToolOutput = ({ label, value, note }: { label: string; value: string; note?: React.ReactNode }) => (
  <div>
    <p className="text-sm font-medium text-foreground">{label}</p>
    <div className="mt-1.5 flex items-start gap-2">
      <code className="max-h-72 min-w-0 flex-1 overflow-y-auto whitespace-pre-wrap break-all rounded-md bg-surface-elevated px-3 py-2 font-mono text-sm text-foreground">
        {value}
      </code>
      <CopyButton value={value} ariaLabel={`Copy ${label}`} />
    </div>
    {note ? <p className="mt-1.5 text-sm text-muted">{note}</p> : null}
  </div>
);
