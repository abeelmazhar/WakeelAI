"use client";
/** The home page's "Is the API up?" card (GET /api/health), with how long it took. */
import { useQuery } from "@tanstack/react-query";
import type { HealthResponse } from "@wakeel/shared";
import { keys } from "./keys";

async function checkHealth(): Promise<{ health: HealthResponse; ms: number }> {
  const started = performance.now();
  // Not api(): a 503 ("degraded") still has the JSON body we want to show.
  const res = await fetch("/api/health", { cache: "no-store" });
  const health = (await res.json()) as HealthResponse;
  return { health, ms: Math.round(performance.now() - started) };
}

export function useHealth() {
  return useQuery({ queryKey: keys.health, queryFn: checkHealth, staleTime: 0, retry: false });
}
