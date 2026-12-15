import type { CSSProperties, HTMLAttributes, ReactNode } from "react";

import { brand } from "@/lib/brand";
import { cn } from "@/lib/cn";

export const SETUP_MARK_SIZE = 56;
const APP_ICON = "/app-icon.svg";

export const SETUP_TITLE = "text-[22px] font-semibold tracking-[-0.01em] text-ink [text-wrap:balance]";
export const SETUP_BODY = "text-[14px] leading-relaxed text-ink-secondary [text-wrap:pretty]";
export const SETUP_BUTTON = "w-full rounded-full bg-accent px-4 py-2 text-[14px] font-medium text-accent-ink disabled:opacity-50";
export const SETUP_SECONDARY = "w-full rounded-full border border-hairline bg-control px-4 py-2 text-[14px] font-medium text-ink hover:bg-raised-hover disabled:opacity-50";
export const SETUP_QUIET ="rounded-md px-2 py-1 text-[13px] text-ink-secondary transition-colors hover:text-ink disabled:opacity-50 motion-reduce:transition-none";
export const SETUP_ACTIONS = "flex w-full max-w-[400px] flex-col items-center gap-2";
export const SETUP_DIALOG = "ui-modal animate-pop-in relative w-[min(400px,calc(100vw-32px))] px-6 pb-6 pt-7 text-ink motion-reduce:animate-none";

/** The app's mark over a setup page: the brand's logo, else FreeRaven's icon. It reads no store, so the pages that run
 * before the app (sign-in, home, the error page) can show it. */
export function SetupMark() {
  return <img src={brand().logo ?? APP_ICON} alt="" width={SETUP_MARK_SIZE} height={SETUP_MARK_SIZE} className="shrink-0 object-contain" />;
}

export function SetupColumn({ children, mark = <SetupMark />, wide = false, className, style }: {
  children: ReactNode; mark?: ReactNode; wide?: boolean; className?: string; style?: CSSProperties;
}) {
  return (
    <div className={cn("flex w-full flex-col items-center gap-6", wide ? "max-w-[560px]" : "max-w-[400px]", className)} style={style}>
      {mark}
      <div className="flex w-full flex-col items-center">{children}</div>
    </div>
  );
}

const DRAG = { WebkitAppRegion: "drag" } as CSSProperties;
const NO_DRAG = { WebkitAppRegion: "no-drag" } as CSSProperties;

/** A page of its own in the first run's look: centred, the app's mark on top, then one narrow column. `dragsWindow`:
 * the page stands in for a frameless window's title bar (Electron's app-region), its column stays clickable. */
export function SetupPage({ children, className, dragsWindow = false, ...main }: Omit<HTMLAttributes<HTMLElement>, "style"> & { dragsWindow?: boolean }) {
  return (
    <main {...main} style={dragsWindow ? DRAG : undefined} className={cn("flex min-h-screen flex-col items-center justify-center bg-app px-6 py-12 text-center text-ink", className)}>
      <SetupColumn style={dragsWindow ? NO_DRAG : undefined}>{children}</SetupColumn>
    </main>
  );
}
