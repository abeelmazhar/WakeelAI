"use client";
/**
 * TanStack Query: one shared cache for every API call in the browser.
 *
 * Why: before this, every page did its own useEffect + useState(loading/
 * error/data). Now a page just says `const team = useTeam()` and gets
 * { data, isPending, error } for free. Two components asking for the same
 * data (the sidebar and a page both need "me") send ONE request, and data
 * you already loaded shows instantly when you come back to a page.
 *
 * The hooks themselves live in src/queries/ (one file per feature).
 */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { ApiError } from "./api";

/** Retry only when trying again can help: network or server errors, once. A 400/401/403/404 won't change. */
function shouldRetry(failureCount: number, error: unknown): boolean {
  if (error instanceof ApiError && error.status >= 400 && error.status < 500) return false;
  return failureCount < 1;
}

export function QueryProvider({ children }: { children: ReactNode }) {
  // useState (not a module-level variable): each browser tab gets its own cache,
  // and the server never shares one between users.
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 30_000, // data younger than 30 s is shown without a new request
            refetchOnWindowFocus: false,
            retry: shouldRetry,
          },
          mutations: { retry: false }, // never send a POST/PUT/DELETE twice by itself
        },
      }),
  );
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
