import { useEffect, useRef } from "react";

export function useGiveWay(open: boolean, taken: boolean, close: () => void): void {
  const hadOther = useRef(taken);
  useEffect(() => {
    if (open && taken && !hadOther.current) close();
    hadOther.current = taken;
  }, [open, taken, close]);
}
