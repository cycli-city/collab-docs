"use client";

import { motion, useReducedMotion } from "motion/react";

/** A headline that arrives word by word, each easing from a soft blur into focus. */
export function TextReveal({ text, className }: { text: string; className?: string }) {
  const still = useReducedMotion() ?? false;
  const words = text.split(" ");
  return (
    <h1 className={className} aria-label={text}>
      {words.map((word, i) => (
        <motion.span
          key={`${word}-${i}`}
          aria-hidden
          data-reveal
          className="inline-block whitespace-pre"
          initial={still ? false : { opacity: 0, y: 18, filter: "blur(10px)" }}
          animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
          transition={{ duration: 0.8, delay: 0.08 * i, ease: [0.16, 1, 0.3, 1] }}
        >
          {word}
          {i < words.length - 1 ? " " : ""}
        </motion.span>
      ))}
    </h1>
  );
}
