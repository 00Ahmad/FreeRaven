export const CALL_BUTTON = "flex h-8 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-[13px] font-medium transition-colors motion-reduce:transition-none";

export const CALL_BAR = "pointer-events-auto mx-5 mb-2 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl border border-success/40 bg-panel px-3 py-2 text-[13px] text-ink";

export interface CallShortcut {
  aria: string;
  text: string;
}

export const titled = (label: string, shortcut?: CallShortcut): string => (shortcut ? `${label} (${shortcut.text})` : label);
