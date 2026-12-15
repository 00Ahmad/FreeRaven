import { ChevronRight, Code2, Library } from "lucide-react";

import { t } from "@/lib/i18n";
import { useAdvancedMode } from "@/lib/interface-mode";
import { showToolsOverlay, type ToolsOverlay } from "@/lib/tools-overlay";

const TOOLS: ReadonlyArray<{ id: Extract<ToolsOverlay, "library" | "vscode">; icon: typeof Library }> = [
  { id: "library", icon: Library },
  { id: "vscode", icon: Code2 },
];

/** The Apps page's last group: the builders' tools from the sidebar, each opening where it opens there, above the MCP servers. */
export function AppsForDevelopers({ onLeave }: { onLeave: () => void }) {
  const advanced = useAdvancedMode();
  return (
    <section data-apps-developers="" aria-label={t("apps.category.developerTools")} className="mb-4">
      <h2 className="mb-1.5 px-2 text-[14px] font-semibold leading-7 text-ink">{t("apps.category.developerTools")}</h2>
      {advanced && (
        <div className="flex flex-col">
          {TOOLS.map(({ id, icon: Icon }) => (
            <button key={id} type="button" data-apps-developer-tool={id} onClick={() => { onLeave(); showToolsOverlay(id); }}
              className="flex min-h-10 items-center gap-3 rounded-lg px-2 text-left text-[14px] text-ink hover:bg-raised">
              <Icon size={16} aria-hidden="true" className="shrink-0 text-ink-secondary" />
              <span className="min-w-0 flex-1 truncate">{t(`sidebar.nav.${id}`)}</span>
              <ChevronRight size={14} aria-hidden="true" className="shrink-0 text-ink-tertiary rtl:-scale-x-100" />
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
