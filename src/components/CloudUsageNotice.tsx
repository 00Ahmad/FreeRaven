import { useEffect } from "react";
import { createPortal } from "react-dom";
import { useInboxSupport } from "@/state/inbox";
import { setNoticeWaiting, useNoticeSlot } from "@/state/inbox-notices";
import { useCloudUsageCard } from "./CloudUsageMeter";

export const CLOUD_USAGE_NOTICE = "cloud-usage";

export function CloudUsageNotice() {
  const { card, dialog } = useCloudUsageCard();
  const slot = useNoticeSlot();
  const inbox = useInboxSupport() === "yes";
  const waiting = inbox && card !== null;
  useEffect(() => { setNoticeWaiting(waiting, CLOUD_USAGE_NOTICE); }, [waiting]);
  useEffect(() => () => setNoticeWaiting(false, CLOUD_USAGE_NOTICE), []);
  if (!inbox) return <>{card}{dialog}</>;
  return <>{card && slot && createPortal(card, slot)}{dialog}</>;
}
