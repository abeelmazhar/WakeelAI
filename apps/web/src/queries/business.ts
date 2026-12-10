"use client";
/**
 * Business settings (GET/PUT /api/business) and the logo (PUT/DELETE /api/business/logo).
 * After a change, the cached business is replaced with what the API saved,
 * and "me" is refreshed because the sidebar shows the business name and logo.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { BusinessProfile, BusinessSettingsInput } from "@wakeel/shared";
import { api } from "@/lib/api";
import { keys } from "./keys";

type BusinessResponse = { business: BusinessProfile };

export function useBusiness() {
  return useQuery({ queryKey: keys.business, queryFn: () => api<BusinessResponse>("/api/business"), select: (r) => r.business });
}

function useBusinessMutation<T>(request: (input: T) => Promise<BusinessResponse>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: request,
    onSuccess: (saved) => {
      qc.setQueryData(keys.business, saved);
      void qc.invalidateQueries({ queryKey: keys.me });
    },
  });
}

export const useSaveBusiness = () =>
  useBusinessMutation((body: BusinessSettingsInput) => api<BusinessResponse>("/api/business", { method: "PUT", body }));

/** A file → upload it; null → remove the logo. */
export const useLogo = () =>
  useBusinessMutation((file: File | null) =>
    file ? api<BusinessResponse>("/api/business/logo", { method: "PUT", body: file }) : api<BusinessResponse>("/api/business/logo", { method: "DELETE" }),
  );
