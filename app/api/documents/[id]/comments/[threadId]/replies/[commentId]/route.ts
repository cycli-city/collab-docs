import { deleteComment } from "@/lib/server/comments";
import { api, noContent } from "@/lib/server/http";

/** Deletes one of your own comments; the thread goes too when it was the last one. */
export const DELETE = api<{ id: string; threadId: string; commentId: string }>(async ({ db, user, params }) => {
  await deleteComment(db, user.id, params.id, params.threadId, params.commentId);
  return noContent();
});
