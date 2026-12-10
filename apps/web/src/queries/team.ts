"use client";
/** The people in my business (GET /api/team) and adding one (POST /api/team, owners only). */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { AddMemberInput, PublicUser } from "@wakeel/shared";
import { api } from "@/lib/api";
import { keys } from "./keys";

type TeamResponse = { members: PublicUser[] };

export function useTeam() {
  return useQuery({ queryKey: keys.team, queryFn: () => api<TeamResponse>("/api/team"), select: (r) => r.members });
}

export function useAddMember() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: AddMemberInput) => api<{ member: PublicUser }>("/api/team", { method: "POST", body }),
    // Put the new person straight into the cached list: no second request.
    onSuccess: ({ member }) => qc.setQueryData<TeamResponse>(keys.team, (old) => old && { members: [...old.members, member] }),
  });
}
