/**
 * Day 14: the agent's avatar icons, as SVG path data (24×24, stroke).
 * One copy for the dashboard AND the website widget, so they look the same.
 * No zod here: the widget imports this file alone (@wakeel/shared/avatars).
 */
export const AVATAR_PATHS: Record<"bot" | "headset" | "sparkle" | "smile", string> = {
  bot: "M12 4v3M7 7h10a3 3 0 0 1 3 3v6a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3v-6a3 3 0 0 1 3-3zM9.5 12.5v1M14.5 12.5v1M2 12v2M22 12v2",
  headset: "M4 15v-3a8 8 0 0 1 16 0v3M4 15a2 2 0 0 0 2 2h1v-5H6a2 2 0 0 0-2 2zM20 15a2 2 0 0 1-2 2h-1v-5h1a2 2 0 0 1 2 2zM18 17v.5a3.5 3.5 0 0 1-3.5 3.5H12",
  sparkle: "M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9zM19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z",
  smile: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM8.5 14.5s1.3 1.8 3.5 1.8 3.5-1.8 3.5-1.8M9 9.5v.5M15 9.5v.5",
};

/** The letter shown for the "initial" avatar: the first letter of the name (Arabic too). */
export const avatarInitial = (name: string) => Array.from(name.trim())[0]?.toUpperCase() ?? "?";
