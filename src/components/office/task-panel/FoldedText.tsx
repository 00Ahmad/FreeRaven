import { useId, useState } from "react";

import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";

const LONG_TEXT = 280;
const LONG_LINES = 6;

export function FoldedText({ text }: { text: string }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const long = text.length > LONG_TEXT || text.split("\n").length > LONG_LINES;
  return (
    <div>
      <p id={id} dir="auto" className={cn("whitespace-pre-wrap break-words text-[13px] leading-[18px] text-ink-secondary", long && !open && "line-clamp-4")}>{text}</p>
      {long && (
        <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen((was) => !was)} className="mt-1 text-[12px] font-medium leading-4 text-accent-text hover:underline">
          {t(open ? "chat.showLess" : "botPanel.showMore")}
        </button>
      )}
    </div>
  );
}
