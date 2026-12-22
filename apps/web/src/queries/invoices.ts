"use client";
/**
 * Day 17: invoices (issued by the agent, read-only here) and leads (saved by
 * the agent; the team marks them as contacted).
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { InvoicesResponse, LeadResponse, LeadsResponse, LeadStatus } from "@wakeel/shared";
import { api } from "@/lib/api";
import { keys } from "./keys";

export function useInvoices() {
  // New invoices arrive from customers' chats: refresh every minute while the page is open.
  return useQuery({ queryKey: keys.invoices, queryFn: () => api<InvoicesResponse>("/api/invoices"), refetchInterval: 60_000 });
}

export function useLeads() {
  return useQuery({ queryKey: keys.leads, queryFn: () => api<LeadsResponse>("/api/leads"), select: (r) => r.leads, refetchInterval: 60_000 });
}

export function useSetLeadStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: LeadStatus }) => api<LeadResponse>(`/api/leads/${id}`, { method: "PATCH", body: { status } }),
    onSuccess: ({ lead }) => qc.setQueryData<LeadsResponse>(keys.leads, (old) => old && { leads: old.leads.map((l) => (l.id === lead.id ? lead : l)) }),
  });
}
