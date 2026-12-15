import type { ReactNode, Ref } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/cn";
import { SETUP_BODY, SETUP_TITLE } from "./setup-look";

export const AI_CARD = "w-full rounded-2xl border border-hairline/50 bg-card p-4 text-left";
export const AI_LIST = "w-full divide-y divide-hairline/40 overflow-hidden rounded-2xl border border-hairline/50 bg-card text-left";

export function ConnectAiHeading({ as: Tag = "h1", id, title, subtitle, headingRef, className }: {
  as?: "h1" | "h2"; id?: string; title: ReactNode; subtitle?: ReactNode; headingRef?: Ref<HTMLHeadingElement>; className?: string;
}) {
  return <header className={cn("flex flex-col items-center gap-2 text-center", className)}>
    <Tag ref={headingRef} id={id} tabIndex={headingRef ? -1 : undefined}
      className={`max-w-[560px] outline-none ${SETUP_TITLE}`}>{title}</Tag>
    {subtitle && <p className={`max-w-[440px] ${SETUP_BODY}`}>{subtitle}</p>}
  </header>;
}

export function OtherWaysToggle({ open, onToggle, label, className, marks }: {
  open: boolean; onToggle: () => void; label: string; className?: string; marks?: Record<`data-${string}`, string>;
}) {
  return <button type="button" data-other-ways="" {...marks} aria-expanded={open} onClick={onToggle}
    className={cn("flex items-center gap-1.5 rounded-md px-1.5 py-1 text-[13px] font-medium text-ink-secondary transition-colors hover:text-ink motion-reduce:transition-none", className)}>
    {label}
    <ChevronDown size={14} aria-hidden="true" className={cn("transition-transform duration-200 motion-reduce:transition-none", open && "rotate-180")} />
  </button>;
}
