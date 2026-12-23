"use client";

import * as React from "react";
import {
  Bookmark,
  ChevronDown,
  ChevronUp,
  Filter,
  Search,
  Trash2,
  X,
} from "lucide-react";
import {
  CLIENTS,
  DATE_RANGE_PRESETS,
  EVENT_FORMATS,
  FILTER_QUICK_PILLS,
  PAYMENT_STATUSES,
  PRIORITIES,
} from "@/lib/constants";
import {
  countActiveFilters,
  EMPTY_FILTER_STATE,
  useWmmStore,
} from "@/mock/store";
import type {
  EventFormat,
  FilterQuickPill,
  FilterState,
  PaymentStatus,
  Priority,
} from "@/types";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { InfoTip } from "./info-tip";
import { toastSuccess, toastUndo } from "./toast-helpers";
import { cn } from "@/lib/utils";

export interface FilterBarProps {
  scope: "events" | "tasks" | "budget" | "vendors" | "documents";
  stageOrStatusOptions: readonly string[];
  stageOrStatusLabel?: string;
  resultCount: number;
  /** Optional subset of quick filter pills (defaults to all 6). */
  quickPills?: readonly FilterQuickPill[];
  /** Computes live preview count inside the Filters drawer from the unsaved draft. */
  getDraftCount?: (draft: FilterState) => number;
  viewSwitcher?: React.ReactNode;
  onOpenCommandPalette?: () => void;
  searchPlaceholder?: string;
}

function CollapsibleSection({
  title,
  count,
  infoId,
  defaultOpen = true,
  children,
}: {
  title: string;
  count: number;
  infoId?: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = React.useState(defaultOpen);
  return (
    <div className="border-b border-border py-3 last:border-b-0">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-2 text-left"
      >
        <span className="flex items-center gap-1.5 font-heading text-xs font-semibold uppercase tracking-wider text-foreground">
          <span>{title}</span>
          {count > 0 && (
            <span className="rounded-full bg-accent px-1.5 py-0.5 font-sans text-[10px] font-bold text-accent-foreground">
              {count}
            </span>
          )}
          {infoId && <InfoTip id={infoId} />}
        </span>
        {open ? (
          <ChevronUp className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
        ) : (
          <ChevronDown className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
        )}
      </button>
      {open && <div className="mt-2.5">{children}</div>}
    </div>
  );
}

function toggleArrayValue<T extends string>(list: T[], value: T): T[] {
  return list.includes(value)
    ? list.filter((item) => item !== value)
    : [...list, value];
}

export function FilterBar({
  scope,
  stageOrStatusOptions,
  stageOrStatusLabel = "Stage / Status",
  resultCount,
  quickPills = FILTER_QUICK_PILLS,
  getDraftCount,
  viewSwitcher,
  onOpenCommandPalette,
  searchPlaceholder = "Search...",
}: FilterBarProps) {
  const filters = useWmmStore((s) => s.filtersByScope[scope]);
  const setScopeFilter = useWmmStore((s) => s.setScopeFilter);
  const clearScopeFilters = useWmmStore((s) => s.clearScopeFilters);
  const allSavedViews = useWmmStore((s) => s.savedFilterViews);
  const savedViews = React.useMemo(
    () => allSavedViews.filter((v) => v.scope === scope),
    [allSavedViews, scope]
  );
  const saveFilterView = useWmmStore((s) => s.saveFilterView);
  const deleteSavedFilterView = useWmmStore((s) => s.deleteSavedFilterView);
  const users = useWmmStore((s) => s.users);

  const [drawerOpen, setDrawerOpen] = React.useState(false);
  const [savedOpen, setSavedOpen] = React.useState(false);
  const [draft, setDraft] = React.useState<FilterState>(filters);
  const [optionSearch, setOptionSearch] = React.useState("");
  const [saveName, setSaveName] = React.useState("");
  const [showSaveInput, setShowSaveInput] = React.useState(false);
  const savedMenuRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (drawerOpen) {
      setDraft(filters);
      setOptionSearch("");
      setShowSaveInput(false);
      setSaveName("");
    }
  }, [drawerOpen, filters]);

  React.useEffect(() => {
    if (!savedOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!savedMenuRef.current?.contains(e.target as Node)) {
        setSavedOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSavedOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [savedOpen]);

  const activeCount = countActiveFilters(filters);
  const draftResultCount = React.useMemo(
    () => (getDraftCount ? getDraftCount(draft) : resultCount),
    [getDraftCount, draft, resultCount]
  );

  // Build removable chips for active filters
  const chips: { key: string; label: string; onRemove: () => void }[] = [];
  if (filters.quickPill !== "All") {
    chips.push({
      key: "quickPill",
      label: filters.quickPill,
      onRemove: () => setScopeFilter(scope, { quickPill: "All" }),
    });
  }
  filters.formats.forEach((f) =>
    chips.push({
      key: `fmt-${f}`,
      label: `Format: ${f}`,
      onRemove: () =>
        setScopeFilter(scope, { formats: filters.formats.filter((x) => x !== f) }),
    })
  );
  filters.stagesOrStatuses.forEach((st) =>
    chips.push({
      key: `st-${st}`,
      label: st,
      onRemove: () =>
        setScopeFilter(scope, {
          stagesOrStatuses: filters.stagesOrStatuses.filter((x) => x !== st),
        }),
    })
  );
  filters.priorities.forEach((p) =>
    chips.push({
      key: `pri-${p}`,
      label: `Priority: ${p}`,
      onRemove: () =>
        setScopeFilter(scope, {
          priorities: filters.priorities.filter((x) => x !== p),
        }),
    })
  );
  filters.owners.forEach((oid) => {
    const owner = users.find((u) => u.id === oid);
    chips.push({
      key: `own-${oid}`,
      label: `Owner: ${owner?.full_name ?? oid}`,
      onRemove: () =>
        setScopeFilter(scope, {
          owners: filters.owners.filter((x) => x !== oid),
        }),
    });
  });
  filters.clients.forEach((c) =>
    chips.push({
      key: `cli-${c}`,
      label: `Client: ${c}`,
      onRemove: () =>
        setScopeFilter(scope, {
          clients: filters.clients.filter((x) => x !== c),
        }),
    })
  );
  filters.paymentStatuses.forEach((ps) =>
    chips.push({
      key: `pay-${ps}`,
      label: `Payment: ${ps}`,
      onRemove: () =>
        setScopeFilter(scope, {
          paymentStatuses: filters.paymentStatuses.filter((x) => x !== ps),
        }),
    })
  );
  if (filters.datePreset !== "all") {
    const presetLabel =
      DATE_RANGE_PRESETS.find((d) => d.id === filters.datePreset)?.label ??
      filters.datePreset;
    chips.push({
      key: "datePreset",
      label: `Date: ${presetLabel}`,
      onRemove: () => setScopeFilter(scope, { datePreset: "all" }),
    });
  }
  if (filters.dateFrom || filters.dateTo) {
    chips.push({
      key: "dateRange",
      label: `Dates: ${filters.dateFrom || "Any"} → ${filters.dateTo || "Any"}`,
      onRemove: () => setScopeFilter(scope, { dateFrom: "", dateTo: "" }),
    });
  }

  const normalizedOptSearch = optionSearch.trim().toLowerCase();
  const matchesSearch = (label: string) =>
    !normalizedOptSearch || label.toLowerCase().includes(normalizedOptSearch);

  const handleSaveView = () => {
    const clean = saveName.trim();
    if (!clean) return;
    saveFilterView(scope, clean, draft);
    setSaveName("");
    setShowSaveInput(false);
    toastSuccess("Filter view saved", `“${clean}” is available under Saved views.`);
  };

  return (
    <div className="space-y-2">
      {/* Row 1: 36px controls, 8px grid */}
      <div className="flex flex-wrap items-center gap-2">
        {/* Search (wide, Ctrl K hint) */}
        <div className="surface-inset-sm flex h-9 min-w-[200px] flex-1 items-center gap-2 px-3">
          <Search className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
          <input
            type="search"
            value={filters.search}
            onChange={(e) => setScopeFilter(scope, { search: e.target.value })}
            placeholder={searchPlaceholder}
            aria-label={searchPlaceholder}
            className="w-full min-w-0 bg-transparent text-xs text-foreground placeholder:text-muted-foreground focus:outline-none"
          />
          {onOpenCommandPalette && (
            <button
              type="button"
              onClick={onOpenCommandPalette}
              title="Open command palette (Ctrl/Cmd+K)"
              className="surface-raised-sm hidden shrink-0 rounded-sm px-1.5 py-0.5 font-sans text-[10px] font-medium text-muted-foreground hover:text-foreground sm:inline-block"
            >
              Ctrl K
            </button>
          )}
        </div>

        {/* Quick pills segmented group (hidden when empty array passed) */}
        {quickPills.length > 0 && (
          <div
            role="group"
            aria-label="Quick filters"
            className="surface-inset-sm flex max-w-full items-center gap-0.5 overflow-x-auto p-0.5"
          >
            {quickPills.map((pill) => {
              const active = filters.quickPill === pill;
              const infoId =
                pill === "Next 30 Days"
                  ? "next-30-days"
                  : pill === "Pending PO"
                  ? "pending-po"
                  : undefined;
              return (
                <span key={pill} className="inline-flex shrink-0 items-center">
                  <button
                    type="button"
                    aria-pressed={active}
                    onClick={() =>
                      setScopeFilter(scope, {
                        quickPill: pill as FilterQuickPill,
                      })
                    }
                    className={cn(
                      "soft-press h-8 whitespace-nowrap rounded-sm px-2.5 text-xs font-medium",
                      active
                        ? "bg-accent text-accent-foreground shadow-[var(--shadow-accent)]"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    {pill}
                  </button>
                  {infoId && <InfoTip id={infoId} className="hidden xl:inline-flex" />}
                </span>
              );
            })}
          </div>
        )}

        {/* Filters button with active count badge */}
        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          className="surface-raised-sm soft-press inline-flex h-9 shrink-0 items-center gap-1.5 px-3 text-xs font-medium text-foreground"
        >
          <Filter className="h-3.5 w-3.5 text-accent-text" aria-hidden="true" />
          <span>Filters</span>
          {activeCount > 0 && (
            <span className="inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-accent px-1 text-[10px] font-bold text-accent-foreground">
              {activeCount}
            </span>
          )}
        </button>

        {/* Saved views dropdown */}
        <div ref={savedMenuRef} className="relative shrink-0">
          <button
            type="button"
            aria-expanded={savedOpen}
            onClick={() => setSavedOpen((o) => !o)}
            className="surface-raised-sm soft-press inline-flex h-9 items-center gap-1.5 px-3 text-xs font-medium text-foreground"
          >
            <Bookmark className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
            <span className="hidden sm:inline">Saved views</span>
            <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
          </button>

          {savedOpen && (
            <div className="surface-raised absolute right-0 top-full z-40 mt-2 w-64 p-2">
              <div className="mb-1.5 flex items-center justify-between px-2">
                <span className="font-heading text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Saved filter views
                </span>
                <InfoTip id="save-filter-view" align="right" />
              </div>
              {savedViews.length === 0 ? (
                <p className="px-2 py-3 text-xs text-muted-foreground">
                  No saved views yet. Open Filters to save one.
                </p>
              ) : (
                <ul className="space-y-1">
                  {savedViews.map((view) => (
                    <li key={view.id} className="flex items-center justify-between gap-1 rounded-sm px-2 py-1.5 hover:bg-background/70">
                      <button
                        type="button"
                        onClick={() => {
                          setScopeFilter(scope, view.filters);
                          setSavedOpen(false);
                          toastSuccess("Saved view applied", view.name);
                        }}
                        className="min-w-0 flex-1 truncate text-left text-xs font-medium text-foreground"
                      >
                        {view.name}
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete saved view ${view.name}`}
                        onClick={() => {
                          const removed = view;
                          deleteSavedFilterView(view.id);
                          toastUndo("Saved view removed", () => {
                            saveFilterView(removed.scope, removed.name, removed.filters);
                          });
                        }}
                        className="rounded p-1 text-muted-foreground hover:text-status-overdue-text"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>

        {/* Right-aligned optional view switcher */}
        {viewSwitcher && <div className="ml-auto shrink-0">{viewSwitcher}</div>}
      </div>

      {/* Row 2: Active filter removable chips + Clear all */}
      {chips.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          {chips.map((chip) => (
            <button
              key={chip.key}
              type="button"
              onClick={chip.onRemove}
              aria-label={`Remove filter ${chip.label}`}
              className="soft-chip inline-flex h-7 items-center gap-1.5 border border-border bg-card px-2.5 text-[11px] font-medium text-foreground hover:border-accent"
            >
              <span>{chip.label}</span>
              <X className="h-3 w-3 text-muted-foreground" aria-hidden="true" />
            </button>
          ))}
          <button
            type="button"
            onClick={() => clearScopeFilters(scope)}
            className="px-2 text-xs font-medium text-accent-text hover:underline"
          >
            Clear all
          </button>
        </div>
      )}

      {/* Filters Drawer (bottom sheet on mobile via Sheet component) */}
      <Sheet open={drawerOpen} onOpenChange={setDrawerOpen}>
        <SheetContent className="flex max-h-[88dvh] flex-col overflow-hidden md:inset-y-0 md:bottom-0 md:left-auto md:right-0 md:top-0 md:h-full md:max-h-none md:w-[440px] md:max-w-[92vw] md:rounded-l-panel md:rounded-r-none md:border-b-0 md:border-r-0">
          <SheetHeader className="shrink-0 border-b border-border pb-3 pr-8">
            <SheetTitle className="flex items-center justify-between gap-2">
              <span>Filters</span>
              <span className="rounded-full border border-border bg-background px-2.5 py-0.5 font-sans text-xs font-medium text-muted-foreground">
                {draftResultCount} results
              </span>
            </SheetTitle>
            <SheetDescription>
              Narrow this view using grouped criteria. Changes apply across lists, Kanban, and charts.
            </SheetDescription>
          </SheetHeader>

          {/* Search box for long option lists */}
          <div className="shrink-0 py-3">
            <div className="surface-inset-sm flex h-9 items-center gap-2 px-3">
              <Search className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
              <input
                type="search"
                value={optionSearch}
                onChange={(e) => setOptionSearch(e.target.value)}
                placeholder="Search filter options..."
                aria-label="Search filter options"
                className="w-full bg-transparent text-xs text-foreground placeholder:text-muted-foreground focus:outline-none"
              />
            </div>
          </div>

          {/* Scrollable grouped sections */}
          <div className="min-h-0 flex-1 overflow-y-auto pr-1">
            <CollapsibleSection title="Format" count={draft.formats.length} infoId="format">
              <div className="grid grid-cols-2 gap-2">
                {EVENT_FORMATS.filter(matchesSearch).map((fmt) => {
                  const checked = draft.formats.includes(fmt);
                  return (
                    <label
                      key={fmt}
                      className={cn(
                        "flex min-h-[38px] cursor-pointer items-center gap-2 rounded-control border px-2.5 py-1.5 text-xs font-medium",
                        checked
                          ? "surface-inset-sm border-accent text-accent-text"
                          : "border-border bg-background/50 text-foreground"
                      )}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setDraft({
                            ...draft,
                            formats: toggleArrayValue<EventFormat>(draft.formats, fmt),
                          })
                        }
                        className="accent-[#C49672]"
                      />
                      <span>{fmt}</span>
                    </label>
                  );
                })}
              </div>
            </CollapsibleSection>

            <CollapsibleSection
              title={stageOrStatusLabel}
              count={draft.stagesOrStatuses.length}
              infoId="stage"
            >
              <div className="grid grid-cols-2 gap-2">
                {stageOrStatusOptions.filter(matchesSearch).map((opt) => {
                  const checked = draft.stagesOrStatuses.includes(opt);
                  return (
                    <label
                      key={opt}
                      className={cn(
                        "flex min-h-[38px] cursor-pointer items-center gap-2 rounded-control border px-2.5 py-1.5 text-xs font-medium",
                        checked
                          ? "surface-inset-sm border-accent text-accent-text"
                          : "border-border bg-background/50 text-foreground"
                      )}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setDraft({
                            ...draft,
                            stagesOrStatuses: toggleArrayValue(draft.stagesOrStatuses, opt),
                          })
                        }
                        className="accent-[#C49672]"
                      />
                      <span className="truncate">{opt}</span>
                    </label>
                  );
                })}
              </div>
            </CollapsibleSection>

            <CollapsibleSection title="Priority" count={draft.priorities.length} infoId="priority">
              <div className="grid grid-cols-2 gap-2">
                {PRIORITIES.filter(matchesSearch).map((pri) => {
                  const checked = draft.priorities.includes(pri);
                  return (
                    <label
                      key={pri}
                      className={cn(
                        "flex min-h-[38px] cursor-pointer items-center gap-2 rounded-control border px-2.5 py-1.5 text-xs font-medium",
                        checked
                          ? "surface-inset-sm border-accent text-accent-text"
                          : "border-border bg-background/50 text-foreground"
                      )}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setDraft({
                            ...draft,
                            priorities: toggleArrayValue<Priority>(draft.priorities, pri),
                          })
                        }
                        className="accent-[#C49672]"
                      />
                      <span>{pri}</span>
                    </label>
                  );
                })}
              </div>
            </CollapsibleSection>

            <CollapsibleSection title="Owner" count={draft.owners.length} defaultOpen={false}>
              <div className="grid grid-cols-2 gap-2">
                {users
                  .filter((u) => u.status !== "Deactivated" && matchesSearch(u.full_name))
                  .map((user) => {
                    const checked = draft.owners.includes(user.id);
                    return (
                      <label
                        key={user.id}
                        className={cn(
                          "flex min-h-[38px] cursor-pointer items-center gap-2 rounded-control border px-2.5 py-1.5 text-xs font-medium",
                          checked
                            ? "surface-inset-sm border-accent text-accent-text"
                            : "border-border bg-background/50 text-foreground"
                        )}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setDraft({
                              ...draft,
                              owners: toggleArrayValue(draft.owners, user.id),
                            })
                          }
                          className="accent-[#C49672]"
                        />
                        <span className="truncate">{user.full_name}</span>
                      </label>
                    );
                  })}
              </div>
            </CollapsibleSection>

            <CollapsibleSection title="Client" count={draft.clients.length} defaultOpen={false}>
              <div className="grid grid-cols-2 gap-2">
                {CLIENTS.filter(matchesSearch).map((client) => {
                  const checked = draft.clients.includes(client);
                  return (
                    <label
                      key={client}
                      className={cn(
                        "flex min-h-[38px] cursor-pointer items-center gap-2 rounded-control border px-2.5 py-1.5 text-xs font-medium",
                        checked
                          ? "surface-inset-sm border-accent text-accent-text"
                          : "border-border bg-background/50 text-foreground"
                      )}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setDraft({
                            ...draft,
                            clients: toggleArrayValue(draft.clients, client),
                          })
                        }
                        className="accent-[#C49672]"
                      />
                      <span className="truncate">{client}</span>
                    </label>
                  );
                })}
              </div>
            </CollapsibleSection>

            <CollapsibleSection
              title="Payment Status"
              count={draft.paymentStatuses.length}
              infoId="payment-status"
              defaultOpen={false}
            >
              <div className="grid grid-cols-2 gap-2">
                {PAYMENT_STATUSES.filter(matchesSearch).map((ps) => {
                  const checked = draft.paymentStatuses.includes(ps);
                  return (
                    <label
                      key={ps}
                      className={cn(
                        "flex min-h-[38px] cursor-pointer items-center gap-2 rounded-control border px-2.5 py-1.5 text-xs font-medium",
                        checked
                          ? "surface-inset-sm border-accent text-accent-text"
                          : "border-border bg-background/50 text-foreground"
                      )}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setDraft({
                            ...draft,
                            paymentStatuses: toggleArrayValue<PaymentStatus>(
                              draft.paymentStatuses,
                              ps
                            ),
                          })
                        }
                        className="accent-[#C49672]"
                      />
                      <span className="truncate">{ps}</span>
                    </label>
                  );
                })}
              </div>
            </CollapsibleSection>

            <CollapsibleSection
              title="Date Range"
              count={
                (draft.datePreset !== "all" ? 1 : 0) +
                (draft.dateFrom ? 1 : 0) +
                (draft.dateTo ? 1 : 0)
              }
              defaultOpen={false}
            >
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-2">
                  {DATE_RANGE_PRESETS.map((preset) => {
                    const active = draft.datePreset === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() =>
                          setDraft({ ...draft, datePreset: preset.id })
                        }
                        className={cn(
                          "soft-press h-9 rounded-control border px-2.5 text-xs font-medium",
                          active
                            ? "surface-inset-sm border-accent text-accent-text"
                            : "border-border bg-background/50 text-foreground"
                        )}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="mb-1 block text-[11px] text-muted-foreground">
                      From
                    </label>
                    <input
                      type="date"
                      value={draft.dateFrom}
                      onChange={(e) =>
                        setDraft({ ...draft, dateFrom: e.target.value })
                      }
                      className="surface-inset-sm h-9 w-full px-2.5 text-xs text-foreground"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] text-muted-foreground">
                      To
                    </label>
                    <input
                      type="date"
                      value={draft.dateTo}
                      onChange={(e) =>
                        setDraft({ ...draft, dateTo: e.target.value })
                      }
                      className="surface-inset-sm h-9 w-full px-2.5 text-xs text-foreground"
                    />
                  </div>
                </div>
              </div>
            </CollapsibleSection>
          </div>

          {/* Sticky footer: Clear all, Save filter view, Apply (n results) */}
          <div className="shrink-0 space-y-2 border-t border-border pt-3">
            {showSaveInput && (
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={saveName}
                  onChange={(e) => setSaveName(e.target.value)}
                  placeholder="View name (e.g. At-risk Mumbai)"
                  className="surface-inset-sm h-9 flex-1 px-3 text-xs text-foreground placeholder:text-muted-foreground"
                />
                <button
                  type="button"
                  onClick={handleSaveView}
                  className="soft-press h-9 rounded-control bg-accent px-3 text-xs font-semibold text-accent-foreground shadow-[var(--shadow-accent)]"
                >
                  Save
                </button>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setDraft({ ...EMPTY_FILTER_STATE })}
                  className="text-xs font-medium text-muted-foreground hover:text-foreground"
                >
                  Clear all
                </button>
                <button
                  type="button"
                  onClick={() => setShowSaveInput((v) => !v)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-accent-text hover:underline"
                >
                  <Bookmark className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Save filter view</span>
                </button>
              </div>
              <button
                type="button"
                onClick={() => {
                  setScopeFilter(scope, draft);
                  setDrawerOpen(false);
                  toastSuccess(
                    "Filters applied",
                    `Showing ${draftResultCount} matching results.`
                  );
                }}
                className="soft-press h-9 rounded-control border border-accent bg-accent px-4 text-xs font-semibold text-accent-foreground shadow-[var(--shadow-accent)]"
              >
                Apply ({draftResultCount} results)
              </button>
            </div>
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}
