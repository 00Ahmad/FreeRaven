import { useEffect, useRef, useState, type ReactNode } from "react";

import { t } from "@/lib/i18n";
import { useDepartmentManageCheck, useDepartmentOpenCheck } from "@/lib/use-department-lead";
import { useOwnerOrAdmin } from "@/lib/use-owner-or-admin";
import { api, type Bot } from "@/state/store";
import { useStoreDispatch, useStoreSelector } from "@/state/store-select";
import { openDepartmentRoom } from "../DefaultGroupRow";
import { DepartmentDefaultsDialog } from "../DepartmentDefaultsDialog";
import { DepartmentDialogs, type DepartmentDialog } from "../DepartmentDialogs";
import { DepartmentInfoCard } from "../DepartmentInfoCard";
import { DepartmentPeopleDialog } from "../DepartmentPeopleDialog";
import { SectionContextDialog } from "../SectionContextDialog";
import type { DepartmentActions } from "../SidebarTeamMenu";
import { TeamDialog } from "../TeamDialog";
import { TeamMemoryDialog } from "../TeamMemoryDialog";
import { TOAST_MS, useReviewToast } from "../office/use-review";

type Department = { key: string; name: string };
type Open =
  | { kind: "info" | "instructions" | "memory"; department: Department }
  | { kind: "people" | "defaults"; key: string }
  | { kind: "team"; section?: string; rename?: boolean };

const sectionOf = (bot: Bot) => bot.section?.trim() ?? "";

/** What the server would refuse a delete for now: work still running there, or a second Chief for General. */
function refusedNow(bots: readonly Bot[], key: string): boolean {
  const members = bots.filter((bot) => sectionOf(bot) === key);
  return members.some((bot) => bot.busy || bot.tasks?.some((task) => task.busy))
    || (members.some((bot) => bot.chiefOfStaff) && bots.some((bot) => sectionOf(bot) === "" && bot.chiefOfStaff));
}

/** A department's info card and every dialog it leads to. Deleting one hides it at once and sends the delete when its
 * Undo expires, the page goes away or another delete starts; `deleting` is the department hidden meanwhile. */
export function useDepartmentDialogs({ remoteClient, onError }: { remoteClient: boolean; onError: (message: string) => void }): {
  openInfo: (key: string, name: string) => void;
  createTeam: () => void;
  dialogs: ReactNode;
  deleting: string | null;
} {
  const dispatch = useStoreDispatch();
  const groups = useStoreSelector((state) => state.groups);
  const bots = useStoreSelector((state) => state.bots);
  const botsRef = useRef(bots);
  botsRef.current = bots;
  const [, showToast] = useReviewToast();
  const [deleting, setDeleting] = useState<string | null>(null);
  const commit = useRef<(() => void) | null>(null);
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
      onDelete: then(manage && key !== "", () => startDelete(key)),
      onGroupChat: then(!remoteClient && key !== "" && canOpenDepartment(key), () => void openDepartmentRoom(dispatch, key, groups)),
      onShare: then(manage && key !== "", () => setShared({ kind: "template", section: key })),
      onSetForAll: then(!remoteClient && admin === true && key !== "", () => setShared({ kind: "settings", section: key })),
    };
  };
  const remove = (key: string) => {
    void api(`/api/sidebar-sections?section=${encodeURIComponent(key)}`, { method: "DELETE" })
      .then(({ sections }) => {
        for (const bot of botsRef.current) if (sectionOf(bot) === key) dispatch({ type: "botPatched", bot: { ...bot, section: undefined } });
        dispatch({ type: "sections", sections });
      })
      .catch((cause: unknown) => onError(cause instanceof Error ? cause.message : String(cause)))
      .finally(() => setDeleting((shown) => (shown === key ? null : shown)));
  };
  const startDelete = (key: string) => {
    commit.current?.();
    setDeleting(key);
    if (refusedNow(botsRef.current, key)) return remove(key);
    let settled = false;
    const settle = (send: boolean) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      commit.current = null;
      if (send) remove(key);
      else setDeleting((shown) => (shown === key ? null : shown));
    };
    const timer = window.setTimeout(() => settle(true), TOAST_MS);
    commit.current = () => settle(true);
    showToast({ text: t("team.deletedToast", { name: key }), undo: () => settle(false) });
  };
  useEffect(() => {
    const flush = () => commit.current?.();
    window.addEventListener("pagehide", flush);
    return () => { window.removeEventListener("pagehide", flush); flush(); };
  }, []);

  return {
    openInfo: (key, name) => setOpen({ kind: "info", department: { key, name } }),
    createTeam: () => setOpen({ kind: "team" }),
    deleting,
    dialogs: (
      <>
        {open?.kind === "info" && <DepartmentInfoCard name={open.department.name} section={open.department.key} actions={actionsOf(open.department)} onClose={close} />}
        {open?.kind === "instructions" && <SectionContextDialog section={open.department.key} label={open.department.name} onClose={close} />}
        {open?.kind === "memory" && <TeamMemoryDialog key={open.department.key} section={open.department.key} label={open.department.name} onClose={close} />}
        {open?.kind === "team" && <TeamDialog section={open.section} rename={open.rename} onClose={close} />}
        {open?.kind === "people" && <DepartmentPeopleDialog section={open.key} onClose={close} />}
        {open?.kind === "defaults" && <DepartmentDefaultsDialog key={open.key} section={open.key} onClose={() => setOpen((current) => (current === open ? null : current))} />}
        <DepartmentDialogs open={shared} onClose={() => setShared(null)} />
      </>
    ),
  };
}
