"use client";
/**
 * Who is logged in (GET /api/auth/me), login, register and logout.
 *
 * Login/register/logout CLEAR the whole cache first: the next person on this
 * computer must never see the previous account's team or documents.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { LoginInput, MeResponse, RegisterInput } from "@wakeel/shared";
import { api } from "@/lib/api";
import { keys } from "./keys";

export function useMeQuery() {
  return useQuery({ queryKey: keys.me, queryFn: () => api<MeResponse>("/api/auth/me") });
}

/** Who is logged in, and their business. null while it's still loading. */
export function useMe(): MeResponse | null {
  return useMeQuery().data ?? null;
}

/** Can this person change things? Reviewers only read. */
export function useCanEdit(): boolean {
  const role = useMe()?.user.role;
  return role === "owner" || role === "manager";
}

function useSignIn<T>(path: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: T) => api<MeResponse>(path, { method: "POST", body }),
    onSuccess: (me) => {
      qc.clear();
      qc.setQueryData(keys.me, me); // the dashboard opens without asking "who am I" again
    },
  });
}

export const useLogin = () => useSignIn<LoginInput>("/api/auth/login");
export const useRegister = () => useSignIn<RegisterInput>("/api/auth/register");

export function useLogout() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api("/api/auth/logout", { method: "POST" }),
    onSettled: () => qc.clear(), // even if the request failed, forget this account here
  });
}
