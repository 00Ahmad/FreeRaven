import { createContext, useContext, useMemo, useState } from "react";

/** Which card head in each department Tab lands on: the one last focused there, else the first drawn. */
export interface CardFocus {
  tabbable: (botId: string) => boolean;
  focused: (botId: string) => void;
}

export const CardFocusContext = createContext<CardFocus | null>(null);
export const useCardFocus = (): CardFocus | null => useContext(CardFocusContext);

export function useCardFocusStops(departments: ReadonlyArray<{ cards: ReadonlyArray<{ botId: string }> }>, drawn: ReadonlySet<string> | null): CardFocus {
  const [last, setLast] = useState<string | null>(null);
  return useMemo(() => {
    const stops = new Set<string>();
    const home = new Map<string, string[]>();
    for (const department of departments) {
      const ids = department.cards.map((card) => card.botId).filter((id) => drawn === null || drawn.has(id));
      for (const id of ids) home.set(id, ids);
      if (ids.length) stops.add(last !== null && ids.includes(last) ? last : ids[0]!);
    }
    return { tabbable: (botId) => stops.has(botId), focused: (botId) => { if (home.has(botId)) setLast(botId); } };
  }, [departments, drawn, last]);
}

const STEP_KEYS = new Set(["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Home", "End"]);

/** The card head an arrow key, Home or End moves to from `from`, in the order its department draws them. */
export function cardStep(from: HTMLElement, key: string): HTMLElement | undefined {
  if (!STEP_KEYS.has(key)) return undefined;
  const heads = [...from.closest("[data-team-key]")?.querySelectorAll<HTMLElement>("[data-bot-id]") ?? []];
  const index = heads.indexOf(from);
  if (index < 0) return undefined;
  if (key === "Home") return heads[0];
  if (key === "End") return heads.at(-1);
  const rtl = getComputedStyle(from).direction === "rtl";
  const forward = key === "ArrowDown" || key === (rtl ? "ArrowLeft" : "ArrowRight");
  return heads[Math.min(heads.length - 1, Math.max(0, index + (forward ? 1 : -1)))];
}
