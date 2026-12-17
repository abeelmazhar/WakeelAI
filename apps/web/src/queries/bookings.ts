"use client";
/**
 * Day 15: services (what can be booked) and bookings (made by the agent).
 *
 * Services: saving/deleting updates the cached list directly.
 * Bookings: one list per tab (upcoming / past / cancelled). A cancel moves a
 * booking from one list to another, so we refresh all booking lists.
 */
import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import type { BookingResponse, BookingScope, BookingsResponse, Service, ServiceInput, ServiceResponse, ServicesResponse } from "@wakeel/shared";
import { api } from "@/lib/api";
import { keys } from "./keys";

const SERVICES = "/api/bookings/services";

export function useServices() {
  return useQuery({ queryKey: keys.services, queryFn: () => api<ServicesResponse>(SERVICES), select: (r) => r.services });
}

function setServices(qc: QueryClient, fn: (all: Service[]) => Service[]) {
  qc.setQueryData<ServicesResponse>(keys.services, (old) => old && { ...old, services: fn(old.services) });
}

export function useSaveService() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id?: string; input: ServiceInput }) =>
      id ? api<ServiceResponse>(`${SERVICES}/${id}`, { method: "PUT", body: input }) : api<ServiceResponse>(SERVICES, { method: "POST", body: input }),
    onSuccess: ({ service }, { id }) => setServices(qc, (all) => (id ? all.map((s) => (s.id === service.id ? service : s)) : [...all, service])),
  });
}

export function useDeleteService() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api<void>(`${SERVICES}/${id}`, { method: "DELETE" }),
    onSuccess: (_, id) => setServices(qc, (all) => all.filter((s) => s.id !== id)),
  });
}

export function useBookings(scope: BookingScope) {
  return useQuery({
    queryKey: keys.bookingList(scope),
    queryFn: () => api<BookingsResponse>(`/api/bookings?scope=${scope}`),
    select: (r) => r.bookings,
    // New bookings arrive from customers' chats: refresh every minute while the page is open.
    refetchInterval: 60_000,
  });
}

export function useCancelBooking() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api<BookingResponse>(`/api/bookings/${id}/cancel`, { method: "POST" }),
    onSettled: () => qc.invalidateQueries({ queryKey: keys.bookings }),
  });
}
