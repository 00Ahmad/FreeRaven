import { useRef, type ComponentPropsWithoutRef } from "react";

import { cn } from "@/lib/cn";
import { useSidePanelLeave } from "../bot-panel/side-panel";

export function BesideAside({ className, children, ...rest }: ComponentPropsWithoutRef<"aside">) {
  const aside = useRef<HTMLElement>(null);
  useSidePanelLeave(aside);
  return (
    <aside ref={aside} {...rest}
      className={cn("animate-sheet-in md:animate-panel-beside-in flex h-full min-w-0 shrink-0 flex-col border-s-[0.5px] border-edge bg-panel [--side-panel-w:min(440px,45vw)] rtl:[--side-panel-toward:-1] motion-reduce:animate-none max-md:absolute max-md:inset-0 max-md:z-40 md:w-(--side-panel-w)", className)}>
      {children}
    </aside>
  );
}
