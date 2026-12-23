/**
 * Every cache key in one place. A key is the "name" of a piece of data in
 * the TanStack Query cache. Keys are arrays, so ["knowledge", "documents"]
 * also matches ["knowledge", "documents", id]: invalidating the first
 * refreshes the list AND every open document.
 */
export const keys = {
  health: ["health"] as const,
  me: ["me"] as const,
  team: ["team"] as const,
  business: ["business"] as const,
  widget: ["business", "widget"] as const,
  documents: ["knowledge", "documents"] as const,
  document: (id: string) => ["knowledge", "documents", id] as const,
  chunks: (id: string) => ["knowledge", "documents", id, "chunks"] as const,
  faqs: ["knowledge", "faqs"] as const,
  agent: ["agent", "settings"] as const, // Day 14
  services: ["bookings", "services"] as const, // Day 15
  bookings: ["bookings", "list"] as const,
  bookingList: (scope: string) => ["bookings", "list", scope] as const,
  invoices: ["invoices"] as const, // Day 17
  leads: ["leads"] as const,
  approvals: ["approvals"] as const, // Day 19
  approvalList: (filter: string) => ["approvals", filter] as const,
  conversations: ["conversations"] as const, // Day 12
  conversationList: (filter: string) => ["conversations", "list", filter] as const,
  conversation: (id: string) => ["conversations", id] as const,
};
