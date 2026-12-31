import { AlertTriangle, ArrowDown, ArrowUp, ChevronRight, Cloud, FileCode2, FileText, Folder, FolderOpen, Laptop, Server, Sparkles } from "lucide-react";
import { useEffect, useRef, useState, type DragEvent, type MouseEvent } from "react";

import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";
import type { Bot } from "@/state/store";
import type { WorkspaceSkillItem } from "../../../shared/workspace-skills";
import { BotAvatar } from "../Avatar";
import { Switch } from "../SettingsPrimitives";
import { isCodeFile } from "./finder-tree";
import { SkillFileTree } from "./SkillFileTree";
import {
  BOT_DRAG_MIME,
  SKILL_DRAG_MIME,
  type FinderBaseLocation,
  type FinderFolderEntry,
  type FinderLocation,
  type FinderSortDir,
  type FinderSortKey,
  isMergedBotRow,
  shortSourceLabel,
} from "./finder-model";

export interface CanvasProps {
  location: FinderLocation;
  sortKey: FinderSortKey;
  sortDir: FinderSortDir;
  folders: readonly FinderFolderEntry[];
  skills: readonly WorkspaceSkillItem[];
  skillFiles: readonly string[];
  activeSkill: WorkspaceSkillItem | null;
  selectedIds: ReadonlySet<string>;
  selectedFile: string | null;
  cutIds: ReadonlySet<string>;
  renamingId: string | null;
  bots: readonly Bot[];
  scopeLabel: (skill: WorkspaceSkillItem) => string;
  isEnabledHere: (skill: WorkspaceSkillItem) => boolean;
  onSort: (key: FinderSortKey) => void;
  onSelect: (id: string, multi: boolean, range: boolean) => void;
  onSelectFile: (path: string) => void;
  onSelectSkillFile: (skill: WorkspaceSkillItem, path: string) => void;
  onClearSelection: () => void;
  onOpenFolder: (loc: FinderBaseLocation) => void;
  onOpenSkill: (skill: WorkspaceSkillItem) => void;
  onToggleSkill: (skill: WorkspaceSkillItem) => void;
  onCommitRename: (skill: WorkspaceSkillItem, nextName: string) => void;
  onCancelRename: () => void;
  onContextMenuSkill: (skill: WorkspaceSkillItem, e: MouseEvent) => void;
  onContextMenuFolder: (folder: FinderFolderEntry, e: MouseEvent) => void;
  onContextMenuEmpty: (e: MouseEvent) => void;
  onDropOnFolder: (target: FinderBaseLocation, e: DragEvent) => void;
  onDropOnCanvas: (e: DragEvent) => void;
}

function InlineRenameInput({ initial, onCommit, onCancel }: { initial: string; onCommit: (val: string) => void; onCancel: () => void }) {
  const ref = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState(initial);
  useEffect(() => {
    ref.current?.focus();
    ref.current?.select();
  }, []);
  return (
    <input
      ref={ref}
      dir="auto"
      value={draft}
      aria-label={t("skillsFinder.renameInput")}
      onClick={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
      onChange={(e) => setDraft(e.target.value.toLowerCase().replace(/\s+/g, "-"))}
      onBlur={() => onCommit(draft.trim())}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === "Enter") { e.preventDefault(); onCommit(draft.trim()); }
        if (e.key === "Escape") { e.preventDefault(); onCancel(); }
      }}
      className="w-full rounded-[4px] border border-focus bg-inset px-1.5 py-0.5 text-[13px] text-ink outline-none"
    />
  );
}

function FolderGlyph({ folder }: { folder: FinderFolderEntry }) {
  if (folder.kind === "bot" && folder.bot) return <BotAvatar bot={folder.bot as Bot} size={17} />;
  if (folder.kind === "all-bots") return <Sparkles size={15} className="text-accent-text" aria-hidden="true" />;
  if (folder.kind === "device") {
    const Badge = folder.deviceKind === "cloud" ? Cloud : folder.deviceKind === "local" ? Laptop : Server;
    return <Badge size={15} className="text-accent-text" aria-hidden="true" />;
  }
  return <Folder size={15} className="fill-accent/20 text-accent-text/85" aria-hidden="true" />;
}

function SkillGlyph({ skill }: { skill: WorkspaceSkillItem }) {
  if (skill.files.some((f) => isCodeFile(f))) return <FileCode2 size={15} className="shrink-0 text-accent-text" aria-hidden="true" />;
  if (skill.files.length > 1) return <FolderOpen size={15} className="shrink-0 text-accent-text/85" aria-hidden="true" />;
  return <FileText size={15} className="shrink-0 text-ink-secondary" aria-hidden="true" />;
}

const MAX_FACES = 3;
// Name, then who has it (from 460px), then where it came from (from 640px), then the on/off switch.
const LIST_GRID = "grid-cols-[minmax(0,1fr)_52px] @[460px]:grid-cols-[minmax(0,1fr)_150px_52px] @[640px]:grid-cols-[minmax(0,1fr)_150px_160px_52px]";

/** Who has a skill, at a glance: up to three overlapping bot faces, then the scope in words ("3 bots", "All bots"). */
function SkillHolders({ skill, bots, label }: { skill: WorkspaceSkillItem; bots: readonly Bot[]; label: string }) {
  if (skill.origin === "computer") return null;
  const faces = skill.scope.allBots
    ? []
    : skill.scope.bots.flatMap((id) => bots.filter((b) => b.id === id)).slice(0, MAX_FACES);
  return (
    <span className="flex min-w-0 items-center gap-1.5">
      {skill.scope.allBots && <Sparkles size={14} className="shrink-0 text-accent-text" aria-hidden="true" />}
      {faces.length > 0 && (
        <span className="flex shrink-0" aria-hidden="true">
          {faces.map((bot, idx) => (
            <span key={bot.id} className={cn("rounded-full ring-2 ring-app", idx > 0 && "-ms-1.5")}>
              <BotAvatar bot={bot} size={18} />
            </span>
          ))}
        </span>
      )}
      <span className="truncate">{label}</span>
    </span>
  );
}

function FileGlyph({ path }: { path: string }) {
  return isCodeFile(path)
    ? <FileCode2 size={15} className="shrink-0 text-accent-text" aria-hidden="true" />
    : <FileText size={15} className="shrink-0 text-ink-secondary" aria-hidden="true" />;
}

export function FinderCanvas(props: CanvasProps) {
  const {
    location, sortKey, sortDir, folders, skills, skillFiles, activeSkill,
    selectedIds, selectedFile, cutIds, renamingId, bots, scopeLabel, isEnabledHere,
    onSort, onSelect, onSelectFile, onSelectSkillFile, onClearSelection, onOpenFolder, onOpenSkill,
    onToggleSkill, onCommitRename, onCancelRename, onContextMenuSkill, onContextMenuFolder,
    onContextMenuEmpty, onDropOnFolder, onDropOnCanvas,
  } = props;
  const [draggingOverCanvas, setDraggingOverCanvas] = useState(false);
  const [hoverFolderId, setHoverFolderId] = useState<string | null>(null);
  const [expandedRows, setExpandedRows] = useState<Set<string>>(() => new Set());

  const toggleExpandRow = (id: string) => {
    setExpandedRows((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const botSpecific = location.kind === "bot"
    ? skills.filter((s) => s.origin === "bot" || (!s.scope.allBots && s.scope.bots.includes(location.botId)))
    : [];
  const botShared = location.kind === "bot"
    ? skills.filter((s) => !botSpecific.some((one) => one.id === s.id))
    : [];
  const deviceSpecific = location.kind === "device"
    ? skills.filter((s) => !s.scope.allBots && Boolean(s.scope.devices?.includes(location.deviceId)))
    : [];
  const deviceShared = location.kind === "device"
    ? skills.filter((s) => !deviceSpecific.some((one) => one.id === s.id))
    : [];
  const groupedSections: Array<{ label?: string; items: readonly WorkspaceSkillItem[] }> = location.kind === "bot" && (botSpecific.length > 0 || botShared.length > 0)
    ? [
        ...(botSpecific.length > 0 ? [{ label: t("skillsFinder.section.agentSpecific"), items: botSpecific }] : []),
        ...(botShared.length > 0 ? [{ label: t("skillsFinder.section.sharedWorkspace"), items: botShared }] : []),
      ]
    : location.kind === "device" && (deviceSpecific.length > 0 || deviceShared.length > 0)
      ? [
          ...(deviceSpecific.length > 0 ? [{ label: t("skillsFinder.section.onThisDevice"), items: deviceSpecific }] : []),
          ...(deviceShared.length > 0 ? [{ label: t("skillsFinder.section.sharedWorkspace"), items: deviceShared }] : []),
        ]
      : [{ items: skills }];

  const startDragSkill = (skill: WorkspaceSkillItem, e: DragEvent) => {
    const ids = selectedIds.has(skill.id) ? [...selectedIds] : [skill.id];
    e.dataTransfer.setData(SKILL_DRAG_MIME, JSON.stringify({ ids, from: location.kind === "skill" ? location.parent : location }));
    e.dataTransfer.effectAllowed = "copyMove";
  };

  const startDragFolder = (folder: FinderFolderEntry, e: DragEvent) => {
    if (folder.kind !== "bot" || !folder.bot) return;
    e.dataTransfer.setData(BOT_DRAG_MIME, JSON.stringify({ botId: folder.bot.id, fromSection: folder.bot.section ?? "" }));
    e.dataTransfer.effectAllowed = "move";
  };

  const handleCanvasDragOver = (e: DragEvent) => {
    if (location.kind === "computer" || location.kind === "linked" || location.kind === "learned") return;
    if (e.dataTransfer.types.includes("Files")) {
      e.preventDefault();
      e.dataTransfer.dropEffect = "copy";
      setDraggingOverCanvas(true);
    }
  };

  const handleCanvasDrop = (e: DragEvent) => {
    setDraggingOverCanvas(false);
    if (e.dataTransfer.types.includes("Files")) {
      e.preventDefault();
      onDropOnCanvas(e);
    }
  };

  if (location.kind === "skill" && activeSkill) {
    return (
      <div
        data-finder-canvas="skill-files"
        className="@container relative flex min-h-0 flex-1 flex-col overflow-y-auto bg-app"
        onDragOver={handleCanvasDragOver}
        onDragLeave={() => setDraggingOverCanvas(false)}
        onDrop={handleCanvasDrop}
        onContextMenu={(e) => { if (e.target === e.currentTarget) onContextMenuEmpty(e); }}
      >
          <div className="flex flex-col divide-y divide-hairline/40">
            <div className="grid grid-cols-[minmax(0,1fr)_120px] items-center bg-panel/60 px-4 py-1.5 text-[12px] font-medium text-ink-tertiary">
              <span>{t("skillsFinder.col.name")}</span>
              <span>{t("skillsFinder.col.kind")}</span>
            </div>
            {skillFiles.map((file) => {
              const selected = selectedFile === file;
              return (
                <button
                  key={file}
                  type="button"
                  data-finder-file={file}
                  onClick={() => onSelectFile(file)}
                  className={cn(
                    "grid grid-cols-[minmax(0,1fr)_120px] items-center px-4 py-2 text-start text-[13px] transition-colors motion-reduce:transition-none",
                    selected ? "bg-accent/15 text-ink" : "text-ink hover:bg-ink/[0.04]",
                  )}
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <FileGlyph path={file} />
                    <span className="truncate">{file}</span>
                  </span>
                  <span className="text-[12px] text-ink-secondary">
                    {file === "SKILL.md" ? t("skillsFinder.fileKind.main") : t("skillsFinder.fileKind.asset")}
                  </span>
                </button>
              );
            })}
          </div>
        {draggingOverCanvas && <DropOverlay label={t("skillsFinder.dropFilesIntoSkill", { name: activeSkill.name })} />}
      </div>
    );
  }

  const isEmpty = folders.length === 0 && skills.length === 0;

  return (
    <div
      data-finder-canvas="list"
      className="@container relative flex min-h-0 flex-1 flex-col overflow-y-auto bg-app"
      onClick={(e) => { if (e.target === e.currentTarget) onClearSelection(); }}
      onContextMenu={(e) => {
        if ((e.target as HTMLElement).closest("[data-finder-row]")) return;
        onContextMenuEmpty(e);
      }}
      onDragOver={handleCanvasDragOver}
      onDragLeave={(e) => {
        if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
        setDraggingOverCanvas(false);
      }}
      onDrop={handleCanvasDrop}
    >
      {isEmpty ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 px-6 py-12 text-center">
          <FolderOpen size={28} className="text-ink-tertiary" aria-hidden="true" />
          <p className="text-[13px] text-ink-secondary">{t("skillsFinder.emptyFolder")}</p>
          <p className="text-[12px] text-ink-tertiary">{t("skillsFinder.dropHint")}</p>
        </div>
      ) : (
        <div className="flex flex-col pb-3">
          <div className={cn("sticky top-0 z-10 grid h-7 items-center gap-2 border-b border-edge bg-panel/90 px-4 text-[11px] font-medium tracking-[-0.01em] text-ink-tertiary backdrop-blur-sm", LIST_GRID)}>
            <SortHeader label={t("skillsFinder.col.name")} active={sortKey === "name"} dir={sortDir} onClick={() => onSort("name")} />
            <SortHeader
              label={t("skillsFinder.col.scope")}
              active={sortKey === "scope"}
              dir={sortDir}
              onClick={() => onSort("scope")}
              className="hidden @[460px]:flex"
            />
            <SortHeader
              label={t("skillsFinder.col.source")}
              active={sortKey === "source"}
              dir={sortDir}
              onClick={() => onSort("source")}
              className="hidden @[640px]:flex"
            />
            <span className="text-end">{t("skillsFinder.col.active")}</span>
          </div>
          <div className="flex flex-col px-2 pt-1">
            {folders.map((folder, folderIdx) => {
              const over = hoverFolderId === folder.id;
              const selected = selectedIds.has(folder.id);
              return (
                <div
                  key={folder.id}
                  data-finder-row={folder.id}
                  role="button"
                  tabIndex={0}
                  draggable={folder.kind === "bot"}
                  onDragStart={(e) => startDragFolder(folder, e)}
                  onClick={(e) => { e.stopPropagation(); onSelect(folder.id, false, false); }}
                  onDoubleClick={() => onOpenFolder(folder.location)}
                  onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); onOpenFolder(folder.location); } }}
                  onContextMenu={(e) => { e.preventDefault(); e.stopPropagation(); onContextMenuFolder(folder, e); }}
                  onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); setHoverFolderId(folder.id); }}
                  onDragLeave={() => setHoverFolderId((cur) => (cur === folder.id ? null : cur))}
                  onDrop={(e) => { e.preventDefault(); e.stopPropagation(); setHoverFolderId(null); onDropOnFolder(folder.location, e); }}
                  className={cn(
                    "grid cursor-default select-none items-center gap-2 rounded-[6px] px-2.5 py-1.5 text-[13px] tracking-[-0.01em] transition-colors motion-reduce:transition-none",
                    LIST_GRID,
                    over && "bg-accent/18 ring-2 ring-inset ring-accent",
                    !over && selected && "bg-accent/18",
                    !over && !selected && folderIdx % 2 === 1 && "bg-ink/[0.025]",
                    !over && !selected && "hover:bg-ink/[0.05]",
                  )}
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="size-4 shrink-0" aria-hidden="true" />
                    <FolderGlyph folder={folder} />
                    <span className="truncate font-medium text-ink">{folder.label}</span>
                  </div>
                  <span className="hidden text-[12px] tabular-nums text-ink-tertiary @[460px]:block">
                    {folder.count === 1 ? t("skillsFinder.itemOne") : t("skillsFinder.itemCount", { count: folder.count })}
                  </span>
                  <span className="hidden @[640px]:block" />
                  <span />
                </div>
              );
            })}
            {groupedSections.map((group, groupIdx) => (
              <div key={group.label ?? `group-${groupIdx}`} className={cn(groupIdx > 0 && "mt-2")}>
                {group.label && (
                  <div className="px-2.5 pb-1 pt-2 text-[11px] font-semibold tracking-[-0.01em] text-ink-tertiary">{group.label}</div>
                )}
                {group.items.map((skill, skillIdx) => {
                  const selected = selectedIds.has(skill.id);
                  const isCut = cutIds.has(skill.id);
                  const enabled = isEnabledHere(skill);
                  const expanded = expandedRows.has(skill.id);
                  const zebra = (folders.length + skillIdx) % 2 === 1;
                  return (
                    <div key={skill.id}>
                      <div
                        data-finder-row={skill.id}
                        role="button"
                        tabIndex={0}
                        draggable={!isMergedBotRow(skill)}
                        onDragStart={(e) => startDragSkill(skill, e)}
                        onClick={(e) => { e.stopPropagation(); onSelect(skill.id, e.metaKey || e.ctrlKey, e.shiftKey); }}
                        onDoubleClick={() => onOpenSkill(skill)}
                        onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); onOpenSkill(skill); } }}
                        onContextMenu={(e) => { e.preventDefault(); e.stopPropagation(); onContextMenuSkill(skill, e); }}
                        className={cn(
                          "grid cursor-default select-none items-center gap-2 rounded-[6px] px-2.5 py-1.5 text-[13px] tracking-[-0.01em] transition-colors motion-reduce:transition-none",
                          LIST_GRID,
                          selected && "bg-accent/18",
                          !selected && zebra && "bg-ink/[0.025]",
                          !selected && "hover:bg-ink/[0.05]",
                          isCut && "opacity-50",
                        )}
                      >
                        <div className="flex min-w-0 items-center gap-1.5">
                          <button
                            type="button"
                            aria-expanded={expanded}
                            aria-label={skill.name}
                            onClick={(e) => { e.stopPropagation(); toggleExpandRow(skill.id); }}
                            onDoubleClick={(e) => e.stopPropagation()}
                            className="flex size-4 shrink-0 items-center justify-center rounded text-ink-tertiary hover:bg-ink/[0.06] hover:text-ink"
                          >
                            <ChevronRight size={11} aria-hidden="true" className={cn("transition-transform motion-reduce:transition-none", expanded && "rotate-90")} />
                          </button>
                          <SkillGlyph skill={skill} />
                          <div className="min-w-0 flex-1 ps-0.5">
                            <div className="flex items-center gap-1.5">
                              {renamingId === skill.id ? (
                                <InlineRenameInput initial={skill.name} onCommit={(val) => onCommitRename(skill, val)} onCancel={onCancelRename} />
                              ) : (
                                <span className={cn("truncate font-medium", enabled ? "text-ink" : "text-ink-secondary")}>{skill.name}</span>
                              )}
                              {skill.warnings.length > 0 && <AlertTriangle size={12} className="shrink-0 text-warning" aria-hidden="true" />}
                            </div>
                            {skill.description && (
                              <div className="truncate text-[12px] leading-[15px] text-ink-secondary">{skill.description}</div>
                            )}
                          </div>
                        </div>
                        <span className="hidden min-w-0 text-[12px] text-ink-secondary @[460px]:block">
                          <SkillHolders skill={skill} bots={bots} label={scopeLabel(skill)} />
                        </span>
                        <span className="hidden truncate text-[12px] text-ink-tertiary @[640px]:block" title={skill.source}>
                          {shortSourceLabel(skill.source, t("skillsFinder.source.chat"))}
                        </span>
                        <div className="flex justify-end" onClick={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()}>
                          {skill.origin !== "computer" && !isMergedBotRow(skill) && (
                            <Switch
                              checked={enabled}
                              aria-label={t(enabled ? "skills.library.disable" : "skills.library.enable", { skill: skill.name })}
                              onClick={() => onToggleSkill(skill)}
                            />
                          )}
                        </div>
                      </div>
                      {expanded && (
                        <div className="ms-6 border-s border-hairline/40 py-1 pe-2 ps-2">
                          <SkillFileTree
                            files={skill.files}
                            selectedFile={selected ? selectedFile : null}
                            onSelectFile={(path) => onSelectSkillFile(skill, path)}
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      )}
      {draggingOverCanvas && <DropOverlay label={t("skillsFinder.dropHere")} />}
    </div>
  );
}

function SortHeader({ label, active, dir, onClick, className }: { label: string; active: boolean; dir: FinderSortDir; onClick: () => void; className?: string }) {
  return (
    <button type="button" onClick={onClick} className={cn("flex items-center gap-1 text-start hover:text-ink", className)}>
      <span>{label}</span>
      {active && (dir === "asc" ? <ArrowUp size={12} aria-hidden="true" /> : <ArrowDown size={12} aria-hidden="true" />)}
    </button>
  );
}

function DropOverlay({ label }: { label: string }) {
  return (
    <div className="pointer-events-none absolute inset-3 z-20 flex items-center justify-center rounded-xl border-2 border-dashed border-accent bg-accent/10 backdrop-blur-[1px]">
      <span className="rounded-full bg-card px-4 py-1.5 text-[13px] font-medium text-ink shadow-sm">{label}</span>
    </div>
  );
}
