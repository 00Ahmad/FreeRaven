import { cn } from "@/lib/cn";
import { chooseOffice } from "@/lib/office/view-choice";

export function OpenDetails({ id, task, label, open, className }: { id: string; task: string; label?: string; open: boolean; className?: string }) {
  return (
    <button type="button" data-open-details={id} aria-label={label} aria-current={open || undefined} title={task} onClick={() => chooseOffice({ taskId: id })}
      className={cn("block max-w-full text-start after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-focus", className)}>
      <span dir="auto" className="block truncate">{task}</span>
    </button>
  );
}

export const ABOVE_DETAILS = "relative z-[1]";
