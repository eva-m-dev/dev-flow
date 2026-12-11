"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ResourceError, ResourceLoading } from "@/components/resources/resource-states";
import { displayDate } from "@/lib/resource-validation";
import { errorMessage } from "@/services/auth-api";
import { useAddCommentMutation, useTaskCommentsQuery } from "@/services/api";

export function TaskComments({ taskId, projectId }: { taskId: string; projectId: string }) {
  const { currentData, error, refetch } = useTaskCommentsQuery(taskId);
  const [content, setContent] = useState("");
  const [failure, setFailure] = useState<string>();
  const [add, { isLoading }] = useAddCommentMutation();
  async function submit(event: React.FormEvent) {
    event.preventDefault(); setFailure(undefined);
    try { await add({ taskId, projectId, content: content.trim() }).unwrap(); setContent(""); }
    catch (reason) { setFailure(errorMessage(reason)); }
  }
  return <section className="space-y-4 rounded-xl border p-5">
    <h2 className="font-semibold">Comments</h2>
    {error ? <ResourceError error={error} retry={refetch} /> : !currentData ? <ResourceLoading label="comments" /> : currentData.length === 0 ? <p className="text-sm text-muted-foreground">No comments yet.</p> :
      <ul className="space-y-4">{currentData.map((comment) => <li key={comment.id}><p className="text-sm font-medium">{comment.author.name} <span className="ml-2 text-xs font-normal text-muted-foreground">{displayDate(comment.createdAt)}</span></p><p className="mt-1 whitespace-pre-wrap break-words text-sm">{comment.content}</p></li>)}</ul>}
    <form onSubmit={submit} className="space-y-2"><label className="text-sm" htmlFor="comment-content">Add a comment</label><Textarea id="comment-content" value={content} maxLength={10000} required onChange={(event) => setContent(event.target.value)} /><Button type="submit" disabled={isLoading || !content.trim()}>{isLoading ? "Posting..." : "Post comment"}</Button></form>
    {failure && <p role="alert" className="text-sm text-destructive">{failure}</p>}
  </section>;
}
