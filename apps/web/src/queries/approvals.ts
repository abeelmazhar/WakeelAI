"use client";
/**
 * Day 19: the Approvals queue. Requests arrive from customers' chats, so the
 * list refreshes every 30 s (the menu's count too).
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ApprovalDecision, ApprovalFilter, ApprovalResponse, ApprovalsResponse } from "@wakeel/shared";
import { api } from "@/lib/api";
import { keys } from "./keys";

export function useApprovals(filter: ApprovalFilter) {
  return useQuery({ queryKey: keys.approvalList(filter), queryFn: () => api<ApprovalsResponse>(`/api/approvals?filter=${filter}`), refetchInterval: 30_000 });
}

/** The number in the menu. */
export function usePendingApprovals(enabled: boolean) {
  return useQuery({ queryKey: keys.approvalList("pending"), queryFn: () => api<ApprovalsResponse>("/api/approvals?filter=pending"), select: (r) => r.pendingCount, refetchInterval: 30_000, enabled });
}

export function useDecide() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, decision }: { id: string } & ApprovalDecision) => api<ApprovalResponse>(`/api/approvals/${id}`, { method: "POST", body: { decision } }),
    // A decided request moves to "Decided"; an approved cancellation also changes Bookings.
    onSettled: () => Promise.all([qc.invalidateQueries({ queryKey: keys.approvals }), qc.invalidateQueries({ queryKey: keys.bookings }), qc.invalidateQueries({ queryKey: keys.conversations })]),
  });
}
