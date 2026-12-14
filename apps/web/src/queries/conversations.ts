"use client";
/**
 * Day 12: the Inbox. Saved website conversations.
 *
 *  - useConversations(filter): the list, page by page ("Load more"). TanStack
 *    Query's useInfiniteQuery keeps all loaded pages together and asks the API
 *    for the next one with the cursor the last page returned.
 *  - useConversation(id): one conversation with its messages.
 *  - useMarkRead(): "the team has seen it" (POST …/read).
 *
 * Both lists and the open conversation refresh every 15 s while the page is
 * open, so new chats from the website appear without a reload. (Polling is
 * the simple version; a live push channel can replace it later.)
 */
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ConversationFilter, ConversationResponse, ConversationsResponse } from "@wakeel/shared";
import { api } from "@/lib/api";
import { keys } from "./keys";

const REFRESH_MS = 15_000;

export function useConversations(filter: ConversationFilter) {
  return useInfiniteQuery({
    queryKey: keys.conversationList(filter),
    queryFn: ({ pageParam }) => api<ConversationsResponse>(`/api/conversations?${new URLSearchParams({ filter, ...(pageParam && { cursor: pageParam }) })}`),
    initialPageParam: "",
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    refetchInterval: REFRESH_MS,
  });
}

export function useConversation(id: string | null) {
  return useQuery({
    queryKey: keys.conversation(id ?? ""),
    queryFn: () => api<ConversationResponse>(`/api/conversations/${id}`),
    select: (r) => r.conversation,
    enabled: !!id,
    refetchInterval: REFRESH_MS,
  });
}

export function useMarkRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api<void>(`/api/conversations/${id}/read`, { method: "POST" }),
    // Refresh the lists (unread dots + counter) and the open conversation.
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.conversations }),
  });
}
