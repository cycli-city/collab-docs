import type { Extensions } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";

import { CommentMark } from "./comment-mark";

/**
 * The document schema. The browser editor, the server's save check, the importers and the
 * Markdown export all build on this one list, so they can never disagree about what a
 * document may contain.
 */
export const documentExtensions: Extensions = [
  StarterKit.configure({
    heading: { levels: [1, 2, 3] },
    link: {
      openOnClick: false,
      autolink: true,
      defaultProtocol: "https",
      protocols: ["http", "https", "mailto"],
      HTMLAttributes: { rel: "noopener noreferrer nofollow", target: "_blank" },
    },
    // Visual-only behaviour that has no meaning on the server.
    dropcursor: false,
    gapcursor: false,
  }),
  CommentMark,
];

export const SAFE_LINK_PROTOCOLS = ["http:", "https:", "mailto:"] as const;
