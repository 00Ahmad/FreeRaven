import { useCallback, useSyncExternalStore } from "react";

export type FoldingCard = "plan" | "helpers";

export type FoldChoice = boolean | undefined;

export const cardFoldKey = (card: FoldingCard) => `fr-folded-${card}-card`;
const LIMIT = 200;
const listeners = new Set<() => void>();
const caches = new Map<FoldingCard, { raw: string | null; choices: ReadonlyMap<string, boolean> }>();

function storage(): Storage | undefined {
  try {
    return globalThis.localStorage;
  } catch {
    return undefined;
  }
}

function choicesOf(raw: string | null): Map<string, boolean> {
  const choices = new Map<string, boolean>();
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return choices;
    for (const pair of parsed) {
      if (Array.isArray(pair) && typeof pair[0] === "string" && typeof pair[1] === "boolean") choices.set(pair[0], pair[1]);
    }
  } catch {
  }
  return choices;
}

function readChoices(card: FoldingCard): ReadonlyMap<string, boolean> {
  let raw: string | null = null;
  try {
    raw = storage()?.getItem(cardFoldKey(card)) ?? null;
  } catch {
    return caches.get(card)?.choices ?? new Map();
  }
  const cached = caches.get(card);
  if (cached && cached.raw === raw) return cached.choices;
  const choices = choicesOf(raw);
  caches.set(card, { raw, choices });
  return choices;
}

export function cardFoldChoice(card: FoldingCard, threadId: string): FoldChoice {
  return readChoices(card).get(threadId);
}

export function setCardFolded(card: FoldingCard, threadId: string, folded: boolean): void {
  const pairs = [...readChoices(card)].filter(([id]) => id !== threadId);
  pairs.push([threadId, folded]);
  const kept = pairs.slice(-LIMIT);
  const raw = JSON.stringify(kept);
  caches.set(card, { raw, choices: new Map(kept) });
  try {
    storage()?.setItem(cardFoldKey(card), raw);
  } catch {
  }
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useCardFolded(card: FoldingCard, threadId: string, foldedByDefault = false): [boolean, (folded: boolean) => void] {
  const choice = useSyncExternalStore(subscribe, () => cardFoldChoice(card, threadId), () => undefined);
  const fold = useCallback((folded: boolean) => setCardFolded(card, threadId, folded), [card, threadId]);
  return [choice ?? foldedByDefault, fold];
}
