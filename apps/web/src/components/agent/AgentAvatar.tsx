/**
 * Day 14: the agent's picture, as the owner chose it on the Agents page:
 * the business logo, the first letter of the agent's name, or an icon.
 * The icons come from @wakeel/shared/avatars, the same paths the website
 * widget draws, so the dashboard and the widget look alike.
 */
import { AVATAR_PATHS, avatarInitial, type AgentAvatar as Avatar } from "@wakeel/shared";

export function AgentAvatar({ avatar, name, logoUrl, size = 32, className = "" }: { avatar: Avatar; name: string; logoUrl: string | null; size?: number; className?: string }) {
  const box = `grid shrink-0 place-items-center overflow-hidden rounded-xl bg-brand-600 text-white ${className}`;
  const style = { width: size, height: size };

  if (avatar === "logo" && logoUrl) {
    return (
      <span className={`${box} bg-white ring-1 ring-line`} style={style}>
        {/* eslint-disable-next-line @next/next/no-img-element -- small CDN logo */}
        <img src={logoUrl} alt="" className="h-full w-full object-contain p-0.5" />
      </span>
    );
  }
  if (avatar === "initial") {
    return (
      <span className={`${box} font-bold`} style={{ ...style, fontSize: size * 0.45 }}>
        {avatarInitial(name)}
      </span>
    );
  }
  // "logo" without an uploaded logo falls back to the bot icon.
  const d = AVATAR_PATHS[avatar === "logo" ? "bot" : avatar];
  return (
    <span className={box} style={style}>
      <svg viewBox="0 0 24 24" width={size * 0.58} height={size * 0.58} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d={d} />
      </svg>
    </span>
  );
}
