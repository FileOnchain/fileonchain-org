"use client";

import * as React from "react";
import {
  motion,
  useInView,
  useReducedMotion,
  type HTMLMotionProps,
  type Variants,
} from "motion/react";
import { cn } from "@/lib/cn";

/* --------------------------------------------------------------------------
 * ScrollReveal, small wrapper that lifts children into view as the user
 * scrolls to them. One-shot by default.
 *
 * The server always renders the visible state, so copy never depends on
 * JavaScript. After hydration, sections still below the fold are hidden in
 * the same frame (nobody can see that) and play their entrance when they
 * arrive. Sections already on screen, and visitors who prefer reduced
 * motion, are left alone.
 * ------------------------------------------------------------------------ */

const EASE_OUT = [0.16, 1, 0.3, 1] as const;

const containerVariants: Variants = {
  hidden: {},
  show: {
    transition: {
      staggerChildren: 0.06,
      delayChildren: 0.04,
    },
  },
};

const itemVariants: Variants = {
  hidden: { opacity: 0, y: 28, transition: { duration: 0 } },
  show: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.7, ease: EASE_OUT },
  },
};

interface ScrollRevealProps extends Omit<HTMLMotionProps<"div">, "children"> {
  /** Render as a section (block). Defaults to div. */
  as?: "section" | "div" | "article" | "header" | "footer";
  /** Items inside will stagger in. Set false for single-shot reveals. */
  stagger?: boolean;
  /** Amount of element visible before triggering (0..1). */
  amount?: number;
  /** Render once and stay (default true). */
  once?: boolean;
  className?: string;
  children?: React.ReactNode;
}

export const ScrollReveal = ({
  as = "div",
  stagger = false,
  amount = 0.25,
  once = true,
  className,
  children,
  ...rest
}: ScrollRevealProps) => {
  const Comp = motion[as] as typeof motion.div;
  const ref = React.useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once, amount });
  const reducedMotion = useReducedMotion();
  const [armed, setArmed] = React.useState(false);

  React.useEffect(() => {
    const top = ref.current?.getBoundingClientRect().top ?? 0;
    if (!reducedMotion && top > window.innerHeight) setArmed(true);
  }, [reducedMotion]);

  return (
    <Comp
      ref={ref}
      initial={false}
      animate={armed && !inView ? "hidden" : "show"}
      variants={stagger ? containerVariants : itemVariants}
      className={cn(className)}
      {...rest}
    >
      {stagger ? <RevealItems>{children}</RevealItems> : children}
    </Comp>
  );
};

interface RevealItemProps extends HTMLMotionProps<"div"> {
  className?: string;
}

const RevealItem = ({ className, children, ...rest }: RevealItemProps) => (
  <motion.div variants={itemVariants} className={cn(className)} {...rest}>
    {children}
  </motion.div>
);

/** Internal helper that recursively wraps top-level children in RevealItem. */
const RevealItems = ({ children }: { children: React.ReactNode }) => {
  const items = React.Children.toArray(children);
  return (
    <>
      {items.map((child, i) => (
        <RevealItem key={(child as React.ReactElement)?.key ?? i}>{child}</RevealItem>
      ))}
    </>
  );
};

export default ScrollReveal;
