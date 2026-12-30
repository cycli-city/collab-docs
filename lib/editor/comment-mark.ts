import { Mark, mergeAttributes } from "@tiptap/core";

/**
 * Where a comment thread is attached. The anchor is a mark inside the document itself, so it
 * moves with the text through edits, other people's saves, history and restores. Deleting the
 * text deletes the anchor; the thread stays, shown as detached.
 */
export const CommentMark = Mark.create({
  name: "comment",
  // Typing at either edge of a commented phrase doesn't stretch the comment over new text.
  inclusive: false,
  // Several threads can cover the same words.
  excludes: "",
  addAttributes() {
    return {
      threadId: {
        default: null,
        parseHTML: (element) => element.getAttribute("data-thread-id"),
        renderHTML: (attributes) => ({ "data-thread-id": attributes.threadId as string }),
      },
    };
  },
  parseHTML() {
    return [{ tag: "span[data-thread-id]" }];
  },
  renderHTML({ HTMLAttributes }) {
    return ["span", mergeAttributes({ class: "comment-anchor" }, HTMLAttributes), 0];
  },
});
