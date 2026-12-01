import type { FileUIPart } from "ai";

const pending = new Map<string, FileUIPart[]>();

export function setPendingAttachments(threadId: string, files: FileUIPart[]) {
  if (files.length) pending.set(threadId, files);
}

export function takePendingAttachments(threadId: string): FileUIPart[] {
  const files = pending.get(threadId) ?? [];
  pending.delete(threadId);
  return files;
}