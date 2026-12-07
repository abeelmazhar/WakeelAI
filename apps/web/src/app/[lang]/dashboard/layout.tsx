/**
 * Day 5: every page under /{lang}/dashboard gets the same frame
 * (sidebar, mobile menu, language switch, logout) from DashboardShell.
 * A Next.js layout stays mounted while you move between its pages.
 */
import { DashboardShell } from "@/components/dashboard/DashboardShell";

export default function DashboardLayout({ children }: LayoutProps<"/[lang]/dashboard">) {
  return <DashboardShell>{children}</DashboardShell>;
}
