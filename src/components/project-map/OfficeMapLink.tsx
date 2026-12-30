import type { ReactNode } from "react";

import { openOfficeLink, parseOfficeLinkUrl } from "@/lib/office/office-link";
import { useStoreDispatch } from "@/state/store-select";
import { LINK_CLASS } from "../ChatLinks";

/** A project map link in a message. */
export function OfficeMapLink({ href, children }: { href: string; children?: ReactNode }) {
  const dispatch = useStoreDispatch();
  const link = parseOfficeLinkUrl(href);
  if (!link) return <span className="break-words">{children}</span>;
  return <button type="button" data-office-link className={`${LINK_CLASS} cursor-pointer text-start`} onClick={() => openOfficeLink(link, () => dispatch({ type: "showProjectMap" }))}>{children}</button>;
}
