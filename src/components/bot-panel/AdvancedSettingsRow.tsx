import { SlidersHorizontal } from "lucide-react";

import { t } from "@/lib/i18n";
import { setAdvancedMode, useAdvancedMode } from "@/lib/interface-mode";
import { SIMPLE_ONLY } from "@/lib/simple-only";
import { NavRow } from "./rows";
import { useStoreDispatch } from "@/state/store-select";

/** Simple mode leaves out Sending on your behalf and per-app Access; this row says they exist and opens them in Advanced mode. */
export function AdvancedSettingsRow() {
  const dispatch = useStoreDispatch();
  const advanced = useAdvancedMode();
  if (SIMPLE_ONLY || advanced) return null;
  const open = () => {
    setAdvancedMode(true);
    dispatch({ type: "toggleSettings", open: true, section: "permissions" });
  };
  return <NavRow data-panel-row="advanced" icon={SlidersHorizontal} title={t("botPanel.advanced.title")} tooltip={t("botPanel.advanced.hint")} onClick={open} />;
}
