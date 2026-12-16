"use client";
/**
 * Day 14: the Agent Builder settings (GET/PUT /api/agent/settings).
 * Saving puts the answer straight into the cache, so the test chat header,
 * the widget preview and the page all show the new name at once.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { AgentSettingsInput, AgentSettingsResponse } from "@wakeel/shared";
import { api } from "@/lib/api";
import { keys } from "./keys";

const URL = "/api/agent/settings";

export function useAgentSettings() {
  return useQuery({ queryKey: keys.agent, queryFn: () => api<AgentSettingsResponse>(URL), select: (r) => r.agent });
}

export function useSaveAgentSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: AgentSettingsInput) => api<AgentSettingsResponse>(URL, { method: "PUT", body }),
    onSuccess: (saved) => qc.setQueryData(keys.agent, saved),
  });
}
