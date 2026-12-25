import { useEffect, useState } from "react";

/** The longest the departments stay hidden while the saved layout and what stands beside them are still on their way. */
const SETTLE_LIMIT_MS = 1_500;

/** True from the moment everything the first look needs has arrived, or after the limit; it never goes back. */
export function useSettled(arrived: boolean): boolean {
  const [settled, setSettled] = useState(false);
  if (arrived && !settled) setSettled(true);
  useEffect(() => {
    const timer = window.setTimeout(() => setSettled(true), SETTLE_LIMIT_MS);
    return () => window.clearTimeout(timer);
  }, []);
  return settled || arrived;
}
