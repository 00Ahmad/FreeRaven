import type { ComponentProps, CSSProperties, ReactNode } from "react";
import { Hand, Loader2, Minimize2, type LucideIcon } from "lucide-react";

import { cn } from "@/lib/cn";

export type ScreenToolTone = "primary" | "plain";

const TONE: Record<ScreenToolTone, string> = {
  primary: "bg-accent font-medium text-accent-ink hover:brightness-110",
  plain: "bg-control text-ink hover:bg-raised-hover",
};

type ButtonProps = Omit<ComponentProps<"button">, "children">;

export const screenToolClass = (tone: ScreenToolTone = "plain") =>
  cn("flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[12px] focus-visible:outline-2 focus-visible:outline-focus disabled:opacity-50", TONE[tone]);

export function ScreenToolButton({ tone = "plain", Icon, busy = false, label, shortOnNarrow = false, className, ...button }: ButtonProps & {
  tone?: ScreenToolTone;
  Icon: LucideIcon;
  busy?: boolean;
  label: string;
  shortOnNarrow?: boolean;
}) {
  return (
    <button type="button" {...button}
      className={cn(screenToolClass(tone), className)}>
      {busy ? <Loader2 size={14} className="animate-spin" aria-hidden="true" /> : <Icon size={14} aria-hidden="true" />}
      <span className={shortOnNarrow ? "max-sm:sr-only" : undefined}>{label}</span>
    </button>
  );
}

export function ControlButton(props: ButtonProps & { label: string; busy?: boolean }) {
  return <ScreenToolButton tone="primary" Icon={Hand} {...props} />;
}

export function ExitFullScreenButton({ label, ...button }: ButtonProps & { label: string }) {
  return <ScreenToolButton Icon={Minimize2} label={label} shortOnNarrow aria-label={label} {...button} />;
}

export function ScreenToolbar({ control, keyboard, clipboard, keys, fullScreen, rest, className, style }: {
  control?: ReactNode;
  keyboard?: ReactNode;
  clipboard?: ReactNode;
  keys?: ReactNode;
  fullScreen?: ReactNode;
  rest?: ReactNode;
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <div data-screen-toolbar="" className={cn("flex min-w-0 shrink-0 flex-wrap items-center gap-2", className)} style={style}>
      {control}
      {keyboard}
      {clipboard}
      {keys}
      {fullScreen}
      {rest}
    </div>
  );
}
