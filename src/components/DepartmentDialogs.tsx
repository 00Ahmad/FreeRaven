import { DepartmentDefaultsDialog, SectionContextDialog, ShareTemplateDialog, TeamMemoryDialog, TeamSettingsDialog } from "./lazy-screens";

export type DepartmentDialog =
  | { kind: "instructions" | "memory"; section: string; label: string }
  | { kind: "defaults" | "settings" | "template"; section: string };

export function DepartmentDialogs({ open, onClose }: { open: DepartmentDialog | null; onClose: () => void }) {
  if (!open) return null;
  switch (open.kind) {
    case "instructions": return <SectionContextDialog section={open.section} label={open.label} onClose={onClose} />;
    case "memory": return <TeamMemoryDialog key={open.section} section={open.section} label={open.label} onClose={onClose} />;
    case "defaults": return <DepartmentDefaultsDialog key={open.section} section={open.section} onClose={onClose} />;
    case "settings": return <TeamSettingsDialog team={open.section} onClose={onClose} />;
    case "template": return <ShareTemplateDialog target={{ department: open.section }} onClose={onClose} />;
  }
}
