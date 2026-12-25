import { useState, type ReactNode } from "react";

import { t } from "@/lib/i18n";
import { useDepartmentManageCheck, useDepartmentOpenCheck } from "@/lib/use-department-lead";
import { useOwnerOrAdmin } from "@/lib/use-owner-or-admin";
import { api } from "@/state/store";
import { useStoreDispatch, useStoreSelector } from "@/state/store-select";
import { ConfirmDialog } from "../ConfirmDialog";
import { openDepartmentRoom } from "../DefaultGroupRow";
import { DepartmentDefaultsDialog } from "../DepartmentDefaultsDialog";
import { DepartmentDialogs, type DepartmentDialog } from "../DepartmentDialogs";
import { DepartmentInfoCard } from "../DepartmentInfoCard";
import { DepartmentPeopleDialog } from "../DepartmentPeopleDialog";
import { SectionContextDialog } from "../SectionContextDialog";
import type { DepartmentActions } from "../SidebarTeamMenu";
import { TeamDialog } from "../TeamDialog";
import { TeamMemoryDialog } from "../TeamMemoryDialog";

type Department = { key: string; name: string };
type Open =
  | { kind: "info" | "instructions" | "memory"; department: Department }
  | { kind: "people" | "defaults" | "delete"; key: string }
  | { kind: "team"; section?: string; rename?: boolean };

/** A department's info card and every dialog it leads to. */
export function useDepartmentDialogs({ remoteClient, onError }: { remoteClient: boolean; onError: (message: string) => void }): {
  openInfo: (key: string, name: string) => void;
  createTeam: () => void;
  dialogs: ReactNode;
} {
  const dispatch = useStoreDispatch();
  const groups = useStoreSelector((state) => state.groups);
  const admin = useOwnerOrAdmin(), canManageSection = useDepartmentManageCheck(), canOpenDepartment = useDepartmentOpenCheck();
  const [open, setOpen] = useState<Open | null>(null);
  const [shared, setShared] = useState<DepartmentDialog | null>(null);
  const close = () => setOpen(null);

  const actionsOf = (department: Department): DepartmentActions => {
    const { key, name } = department;
    const manage = !remoteClient && admin !== false;
    const lead = manage || (!remoteClient && Boolean(key) && canManageSection(key));
    const then = (allowed: boolean, next: Open | (() => void)) => allowed
      ? () => { if (typeof next === "function") { close(); next(); } else setOpen(next); }
      : undefined;
    return {
      department: key || undefined,
      onRead: close,
      onAddBots: then(lead, { kind: "team", section: key }),
      addBotsLabel: t("team.moveTo", { name }),
      onManagePeople: then(lead && key !== "", { kind: "people", key }),
      onDefaults: then(lead && key !== "", { kind: "defaults", key }),
      onInstructions: then(lead, { kind: "instructions", department }),
      onMemory: then(manage, { kind: "memory", department }),
      onRename: then(manage && key !== "", { kind: "team", section: key, rename: true }),
      onDelete: then(manage && key !== "", { kind: "delete", key }),
      onGroupChat: then(!remoteClient && key !== "" && canOpenDepartment(key), () => void openDepartmentRoom(dispatch, key, groups)),
      onShare: then(manage && key !== "", () => setShared({ kind: "template", section: key })),
      onSetForAll: then(!remoteClient && admin === true && key !== "", () => setShared({ kind: "settings", section: key })),
    };
  };
  const remove = (key: string) => {
    close();
    void api(`/api/sidebar-sections?section=${encodeURIComponent(key)}`, { method: "DELETE" })
      .then(({ sections }) => dispatch({ type: "sections", sections }))
      .catch((cause: unknown) => onError(cause instanceof Error ? cause.message : String(cause)));
  };

  return {
    openInfo: (key, name) => setOpen({ kind: "info", department: { key, name } }),
    createTeam: () => setOpen({ kind: "team" }),
    dialogs: (
      <>
        {open?.kind === "info" && <DepartmentInfoCard name={open.department.name} section={open.department.key} actions={actionsOf(open.department)} onClose={close} />}
        {open?.kind === "instructions" && <SectionContextDialog section={open.department.key} label={open.department.name} onClose={close} />}
        {open?.kind === "memory" && <TeamMemoryDialog key={open.department.key} section={open.department.key} label={open.department.name} onClose={close} />}
        {open?.kind === "team" && <TeamDialog section={open.section} rename={open.rename} onClose={close} />}
        {open?.kind === "people" && <DepartmentPeopleDialog section={open.key} onClose={close} />}
        {open?.kind === "defaults" && <DepartmentDefaultsDialog key={open.key} section={open.key} onClose={() => setOpen((current) => (current === open ? null : current))} />}
        <DepartmentDialogs open={shared} onClose={() => setShared(null)} />
        <ConfirmDialog open={open?.kind === "delete"} title={t("team.deleteTitle", { name: open?.kind === "delete" ? open.key : "" })}
          body={t("team.deleteKeepBotsSimple")} confirmLabel={t("team.delete")} onCancel={close}
          onConfirm={() => { if (open?.kind === "delete") remove(open.key); }} />
      </>
    ),
  };
}
