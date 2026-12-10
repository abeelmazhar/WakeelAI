"use client";
/**
 * Day 11: the website widget's settings (GET/PUT /api/business/widget) and
 * a new key (POST /api/business/widget/new-key, owners only).
 * The first GET also creates the business's widget key.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { WidgetSettingsInput, WidgetSettingsResponse } from "@wakeel/shared";
import { api } from "@/lib/api";
import { keys } from "./keys";

const URL = "/api/business/widget";

export function useWidgetSettings() {
  return useQuery({ queryKey: keys.widget, queryFn: () => api<WidgetSettingsResponse>(URL), select: (r) => r.widget });
}

function useWidgetMutation<T>(request: (input: T) => Promise<WidgetSettingsResponse>) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: request, onSuccess: (saved) => qc.setQueryData(keys.widget, saved) });
}

export const useSaveWidget = () => useWidgetMutation((body: WidgetSettingsInput) => api<WidgetSettingsResponse>(URL, { method: "PUT", body }));
export const useNewWidgetKey = () => useWidgetMutation(() => api<WidgetSettingsResponse>(`${URL}/new-key`, { method: "POST" }));
