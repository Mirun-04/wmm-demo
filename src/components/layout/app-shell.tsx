"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ArrowRight,
  Bell,
  Camera,
  CheckSquare,
  ChevronDown,
  LogOut,
  MessageSquarePlus,
  MoreHorizontal,
  Plus,
  Search,
  User,
  X,
} from "lucide-react";
import {
  MEGA_MENU_SECTIONS,
  MOBILE_PRIMARY_TABS,
  type MegaMenuSection,
} from "@/components/layout/mega-nav-config";
import { CommandPalette } from "@/components/shared/command-palette";
import { DemoBar } from "@/components/layout/demo-bar";
import { ThemeToggle } from "@/components/theme-toggle";
import { isTaskOverdue } from "@/lib/task-utils";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import {
  selectEffectiveRole,
  useWmmStore,
} from "@/mock/store";
import { calculatePortfolioFinancials, formatINR } from "@/mock/financials";
import {
  canAccessAdmin,
  canReviewClosureRequests,
  canViewFinancials,
} from "@/lib/rbac";
import { toastError, toastSimulatedEmail, toastSuccess } from "@/components/shared/toast-helpers";
import { cn } from "@/lib/utils";
import { ALLOWED_UPLOAD_EXTENSIONS, MAX_UPLOAD_BYTES } from "@/lib/constants";

function isRouteActive(pathname: string, href: string) {
  const baseHref = href.split("?")[0];
  if (baseHref === "/home") return pathname === "/home" || pathname === "/";
  if (baseHref.startsWith("/admin")) return pathname.startsWith("/admin");
  return pathname === baseHref || pathname.startsWith(`${baseHref}/`);
}

function getFeaturedToneClass(tone?: MegaMenuSection["featured"]["statusTone"]) {
  if (tone === "overdue") return "text-status-overdue-text";
  if (tone === "attention") return "text-status-attention-text";
  if (tone === "ontrack") return "text-status-ontrack-text";
  return "text-accent-text";
}

const MegaMenuPanel = React.memo(function MegaMenuPanel({
  section,
  onNavigate,
  metricValue,
  metricCaption,
}: {
  section: MegaMenuSection;
  onNavigate: () => void;
  metricValue: string;
  metricCaption: string;
}) {
  const [selectedCategory, setSelectedCategory] = React.useState<string>("All");
  const hideCategories = section.id === "tasks" || section.id === "admin";

  return (
    <div className="surface-raised mx-auto w-full max-w-[1040px] overflow-hidden">
      <div className="grid grid-cols-12 gap-5 p-5">
        {/* Left sub-category list (removed on Tasks and Admin menus) */}
        {!hideCategories && (
          <div className="col-span-2 flex flex-col gap-1 border-r border-border pr-4">
            <p className="mb-1.5 px-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              {section.label}
            </p>
            {["All", ...section.categories].map((category) => {
              const active = selectedCategory === category;
              return (
                <button
                  key={category}
                  type="button"
                  onClick={() => setSelectedCategory(category)}
                  className={cn(
                    "soft-press w-full rounded-control border px-2.5 py-2 text-left text-xs font-medium",
                    active
                      ? "surface-inset-sm border-accent text-accent-text"
                      : "border-transparent text-muted-foreground hover:text-foreground"
                  )}
                >
                  {category}
                </button>
              );
            })}
          </div>
        )}

        {/* Two link columns with icon tiles & one-line descriptions */}
        <div
          className={cn(
            "grid grid-cols-2 content-start gap-2.5",
            hideCategories ? "col-span-9" : "col-span-7"
          )}
        >
          {section.links.map((item) => {
            const Icon = item.icon;
            const dimmed =
              !hideCategories &&
              selectedCategory !== "All" &&
              item.category !== selectedCategory;

            return (
              <Link
                key={item.title}
                href={item.href}
                prefetch
                onClick={onNavigate}
                className={cn(
                  "soft-press flex items-start gap-3 rounded-control border border-transparent p-2.5 hover:border-border hover:bg-background/60",
                  dimmed && "opacity-40"
                )}
              >
                <span className="surface-raised-sm flex h-9 w-9 shrink-0 items-center justify-center text-accent-text">
                  <Icon className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                </span>
                <span className="min-w-0">
                  <span className="block font-heading text-sm font-semibold text-foreground">
                    {item.title}
                  </span>
                  <span className="mt-0.5 block text-xs leading-snug text-muted-foreground">
                    {item.description}
                  </span>
                </span>
              </Link>
            );
          })}
        </div>

        {/* One featured card */}
        <div className="col-span-3 flex flex-col">
          <div className="surface-inset flex h-full flex-col justify-between p-4">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                {section.featured.eyebrow}
              </p>
              <p
                className={cn(
                  "tabular-nums-inr mt-2 text-2xl font-bold leading-tight",
                  getFeaturedToneClass(section.featured.statusTone)
                )}
              >
                {metricValue}
              </p>
              <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                {metricCaption}
              </p>
            </div>
            <Link
              href={section.featured.href}
              onClick={onNavigate}
              className="mt-4 inline-flex w-fit items-center gap-1.5 text-xs font-semibold text-accent-text hover:underline"
            >
              <span>{section.featured.cta}</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </div>

      {/* Quick-link row */}
      <div className="flex items-center justify-between gap-4 border-t border-border px-5 py-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-4">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            Quick links
          </span>
          {section.quickLinks.map((ql) => (
            <Link
              key={ql.label}
              href={ql.href}
              onClick={onNavigate}
              className="font-medium text-foreground hover:text-accent-text"
            >
              {ql.label}
            </Link>
          ))}
        </div>
        <Link
          href={section.href}
          onClick={onNavigate}
          className="inline-flex shrink-0 items-center gap-1 font-medium text-muted-foreground hover:text-accent-text"
        >
          <span>Open {section.label}</span>
          <ArrowRight className="h-3 w-3" aria-hidden="true" />
        </Link>
      </div>
    </div>
  );
});

const MENU_OPEN_DELAY_MS = 20;
const MENU_CLOSE_DELAY_MS = 120;
const MENU_HIDE_MS = 110;

interface TopHeaderProps {
  pathname: string;
  visibleSections: MegaMenuSection[];
  metricsBySection: Record<string, { value: string; caption: string }>;
  unreadCount: number;
  notifications: ReturnType<typeof useWmmStore.getState>["notifications"];
  effectiveUser: ReturnType<typeof useWmmStore.getState>["users"][number];
  role: string;
  onOpenPalette: () => void;
  onMarkAllRead: () => void;
  onMarkRead: (id: string) => void;
  onSignOut: () => void;
}

const TopHeader = React.memo(function TopHeader({
  pathname,
  visibleSections,
  metricsBySection,
  unreadCount,
  notifications,
  effectiveUser,
  role,
  onOpenPalette,
  onMarkAllRead,
  onMarkRead,
  onSignOut,
}: TopHeaderProps) {
  const [openMenuId, setOpenMenuId] = React.useState<string | null>(null);
  const [panelMountedVisible, setPanelMountedVisible] = React.useState(false);
  const [bellOpen, setBellOpen] = React.useState(false);
  const [avatarOpen, setAvatarOpen] = React.useState(false);

  const headerRef = React.useRef<HTMLElement>(null);
  const menuPanelRef = React.useRef<HTMLDivElement>(null);
  const bellRef = React.useRef<HTMLDivElement>(null);
  const avatarRef = React.useRef<HTMLDivElement>(null);
  const navItemRefs = React.useRef<(HTMLElement | null)[]>([]);
  const openTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const closeTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const hideTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const openedByHoverRef = React.useRef(false);
  const lastPointerTypeRef = React.useRef<string>("mouse");
  const openMenuIdRef = React.useRef<string | null>(null);
  openMenuIdRef.current = openMenuId;

  const clearMenuTimers = React.useCallback(() => {
    if (openTimerRef.current) {
      clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    if (hideTimerRef.current) {
      clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
  }, []);

  const showMenu = React.useCallback((id: string, byHover: boolean) => {
    if (openTimerRef.current) {
      clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    if (hideTimerRef.current) {
      clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
    setBellOpen(false);
    setAvatarOpen(false);
    openedByHoverRef.current = byHover;
    setPanelMountedVisible(true);
    setOpenMenuId(id);
  }, []);

  const closeMenuAnimated = React.useCallback(() => {
    if (openTimerRef.current) {
      clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    openedByHoverRef.current = false;
    setOpenMenuId(null);
    if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    hideTimerRef.current = setTimeout(() => {
      setPanelMountedVisible(false);
      hideTimerRef.current = null;
    }, MENU_HIDE_MS);
  }, []);

  const closeMenuImmediate = React.useCallback(() => {
    clearMenuTimers();
    openedByHoverRef.current = false;
    setOpenMenuId(null);
    setPanelMountedVisible(false);
  }, [clearMenuTimers]);

  const scheduleOpenMenu = React.useCallback(
    (id: string) => {
      if (closeTimerRef.current) {
        clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
      if (hideTimerRef.current) {
        clearTimeout(hideTimerRef.current);
        hideTimerRef.current = null;
      }
      // Instant swap when a panel is already open
      if (openMenuIdRef.current !== null) {
        showMenu(id, true);
        return;
      }
      if (openTimerRef.current) clearTimeout(openTimerRef.current);
      openTimerRef.current = setTimeout(() => {
        openTimerRef.current = null;
        showMenu(id, true);
      }, MENU_OPEN_DELAY_MS);
    },
    [showMenu]
  );

  const scheduleCloseMenu = React.useCallback(() => {
    if (openTimerRef.current) {
      clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    closeTimerRef.current = setTimeout(() => {
      closeTimerRef.current = null;
      closeMenuAnimated();
    }, MENU_CLOSE_DELAY_MS);
  }, [closeMenuAnimated]);

  const cancelCloseMenu = React.useCallback(() => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    if (hideTimerRef.current) {
      clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
  }, []);

  React.useEffect(() => () => clearMenuTimers(), [clearMenuTimers]);

  // Close menus on route change
  React.useEffect(() => {
    closeMenuImmediate();
    setBellOpen(false);
    setAvatarOpen(false);
  }, [pathname, closeMenuImmediate]);

  // Outside click / Escape closes mega-menus, bell, avatar
  React.useEffect(() => {
    if (!openMenuId && !bellOpen && !avatarOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (openMenuId && !headerRef.current?.contains(target)) {
        closeMenuAnimated();
      }
      if (bellOpen && !bellRef.current?.contains(target)) {
        setBellOpen(false);
      }
      if (avatarOpen && !avatarRef.current?.contains(target)) {
        setAvatarOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (openMenuId) {
          const prevId = openMenuId;
          const hadFocusInside = headerRef.current?.contains(document.activeElement);
          closeMenuAnimated();
          if (hadFocusInside) {
            const idx = visibleSections.findIndex((s) => s.id === prevId);
            if (idx >= 0) {
              navItemRefs.current[idx + 1]?.focus();
            }
          }
        }
        setBellOpen(false);
        setAvatarOpen(false);
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [openMenuId, bellOpen, avatarOpen, closeMenuAnimated, visibleSections]);

  const isAnyMenuOpen = openMenuId !== null;

  return (
    <header ref={headerRef} className="sticky top-0 z-50 bg-background px-3 pb-1 pt-2.5 md:px-4 md:pt-3">
      <div className="surface-raised mx-auto flex h-14 max-w-[1408px] items-center justify-between gap-2 px-3 md:h-[58px] md:gap-3 md:px-4">
        {/* Logo */}
        <Link
          href="/home"
          aria-label="WMM Event Platform Home"
          className="soft-press flex shrink-0 items-center gap-2.5 rounded-control px-1 py-1"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-sm border border-accent bg-accent font-heading text-xs font-bold text-accent-foreground shadow-[var(--shadow-accent)]">
            W
          </span>
          <span className="font-heading text-sm font-bold tracking-tight text-foreground md:text-[15px]">
            WMM
          </span>
        </Link>

        {/* Desktop Center Nav (hover + click/touch/keyboard mega-menus) */}
        <nav
          aria-label="Primary navigation"
          onPointerEnter={(e) => {
            if (e.pointerType === "mouse" && openMenuIdRef.current) {
              cancelCloseMenu();
            }
          }}
          onPointerLeave={(e) => {
            if (e.pointerType === "mouse") {
              scheduleCloseMenu();
            }
          }}
          className="hidden min-w-0 flex-1 items-center justify-center gap-1 md:flex"
        >
          <Link
            ref={(el) => {
              navItemRefs.current[0] = el;
            }}
            href="/home"
            aria-current={isRouteActive(pathname, "/home") ? "page" : undefined}
            onPointerUp={(e) => {
              if (e.pointerType === "mouse") e.currentTarget.blur();
            }}
            onKeyDown={(e) => {
              const total = visibleSections.length + 1;
              if (e.key === "ArrowRight") {
                e.preventDefault();
                navItemRefs.current[1 % total]?.focus();
              } else if (e.key === "ArrowLeft") {
                e.preventDefault();
                navItemRefs.current[total - 1]?.focus();
              }
            }}
            className={cn(
              "soft-press inline-flex h-9 items-center justify-center whitespace-nowrap rounded-control border px-2.5 text-xs font-medium lg:text-[13px]",
              isRouteActive(pathname, "/home")
                ? "bg-accent text-accent-foreground border-accent shadow-[var(--shadow-accent)]"
                : "border-transparent text-foreground hover:bg-background/60"
            )}
          >
            Home
          </Link>

          {visibleSections.map((section, idx) => {
            const active = isRouteActive(pathname, section.href);
            const isOpen = openMenuId === section.id;
            const refIndex = idx + 1;
            return (
              <button
                key={section.id}
                ref={(el) => {
                  navItemRefs.current[refIndex] = el;
                }}
                type="button"
                aria-haspopup="true"
                aria-expanded={isOpen}
                aria-current={active ? "page" : undefined}
                onPointerEnter={(e) => {
                  if (e.pointerType === "mouse") {
                    scheduleOpenMenu(section.id);
                  }
                }}
                onPointerDown={(e) => {
                  lastPointerTypeRef.current = e.pointerType;
                }}
                onPointerUp={(e) => {
                  if (e.pointerType === "mouse") e.currentTarget.blur();
                }}
                onClick={(e) => {
                  const isKeyboard = e.detail === 0;
                  const isMouse = !isKeyboard && lastPointerTypeRef.current === "mouse";
                  if (isMouse && isOpen && openedByHoverRef.current) {
                    return;
                  }
                  if (isOpen) {
                    closeMenuAnimated();
                  } else {
                    showMenu(section.id, false);
                  }
                }}
                onKeyDown={(e) => {
                  const total = visibleSections.length + 1;
                  if (e.key === "ArrowRight") {
                    e.preventDefault();
                    navItemRefs.current[(refIndex + 1) % total]?.focus();
                  } else if (e.key === "ArrowLeft") {
                    e.preventDefault();
                    navItemRefs.current[(refIndex - 1 + total) % total]?.focus();
                  } else if (e.key === "ArrowDown") {
                    e.preventDefault();
                    showMenu(section.id, false);
                    requestAnimationFrame(() => {
                      const firstLink = menuPanelRef.current?.querySelector<HTMLElement>(
                        "div.block a, div.block button"
                      );
                      firstLink?.focus();
                    });
                  }
                }}
                className={cn(
                  "soft-press inline-flex h-9 items-center justify-center gap-1 whitespace-nowrap rounded-control border px-2.5 text-xs font-medium lg:text-[13px]",
                  active
                    ? "bg-accent text-accent-foreground border-accent shadow-[var(--shadow-accent)]"
                    : isOpen
                    ? "surface-inset-sm text-accent-text"
                    : "border-transparent text-foreground hover:bg-background/60"
                )}
              >
                <span>{section.label}</span>
                <ChevronDown
                  className={cn(
                    "h-3.5 w-3.5 shrink-0 transition-transform duration-[110ms] ease-out",
                    isOpen && "rotate-180"
                  )}
                  aria-hidden="true"
                />
              </button>
            );
          })}
        </nav>

        {/* Desktop Right Controls: Search Ctrl K, Bell, Theme, Avatar */}
        <div className="hidden shrink-0 items-center gap-2 md:flex">
          <button
            type="button"
            onClick={onOpenPalette}
            aria-label="Search events, tasks, vendors (Ctrl K)"
            className="surface-inset-sm soft-press flex h-9 items-center justify-between gap-2 px-2.5 text-xs text-muted-foreground hover:text-foreground xl:w-[220px] xl:px-3"
          >
            <span className="flex min-w-0 items-center gap-2">
              <Search className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="hidden truncate xl:inline">Search...</span>
            </span>
            <kbd className="surface-raised-sm hidden shrink-0 rounded-sm px-1.5 py-0.5 font-sans text-[10px] font-medium text-foreground xl:inline-block">
              Ctrl K
            </kbd>
          </button>

          {/* Bell dropdown */}
          <div ref={bellRef} className="relative">
            <button
              type="button"
              aria-label={`Notifications (${unreadCount} unread)`}
              aria-expanded={bellOpen}
              onClick={() => {
                setBellOpen((o) => !o);
                setAvatarOpen(false);
                closeMenuAnimated();
              }}
              className="surface-raised-sm soft-press relative flex h-9 w-9 items-center justify-center text-foreground"
            >
              <Bell className="h-4 w-4" aria-hidden="true" />
              {unreadCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-status-overdue px-1 text-[10px] font-bold text-[#F6F5F1]">
                  {unreadCount}
                </span>
              )}
            </button>

            {bellOpen && (
              <div className="surface-raised absolute right-0 top-full z-50 mt-2 w-[320px] overflow-hidden">
                <div className="flex items-center justify-between border-b border-border px-3.5 py-2.5">
                  <span className="font-heading text-sm font-semibold text-foreground">
                    Notifications
                  </span>
                  <button
                    type="button"
                    onClick={onMarkAllRead}
                    className="text-[11px] font-medium text-accent-text hover:underline"
                  >
                    Mark all read
                  </button>
                </div>
                <div className="max-h-72 overflow-y-auto divide-y divide-border">
                  {notifications.length === 0 ? (
                    <p className="px-3.5 py-6 text-center text-xs text-muted-foreground">
                      No notifications yet.
                    </p>
                  ) : (
                    notifications.slice(0, 6).map((item) => (
                      <Link
                        key={item.id}
                        href={item.href}
                        onClick={() => {
                          onMarkRead(item.id);
                          setBellOpen(false);
                        }}
                        className={cn(
                          "block px-3.5 py-2.5 text-left hover:bg-background/60",
                          !item.read && "bg-background/35"
                        )}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-xs font-semibold text-foreground">
                            {item.title}
                          </p>
                          {!item.read && (
                            <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-accent" aria-hidden="true" />
                          )}
                        </div>
                        <p className="mt-0.5 line-clamp-2 text-[11px] text-muted-foreground">
                          {item.body}
                        </p>
                      </Link>
                    ))
                  )}
                </div>
                <div className="border-t border-border px-3.5 py-2 text-right">
                  <Link
                    href="/notifications"
                    onClick={() => setBellOpen(false)}
                    className="text-xs font-semibold text-accent-text hover:underline"
                  >
                    View all notifications
                  </Link>
                </div>
              </div>
            )}
          </div>

          <ThemeToggle />

          {/* Avatar menu */}
          <div ref={avatarRef} className="relative">
            <button
              type="button"
              aria-expanded={avatarOpen}
              aria-label={`Account menu for ${effectiveUser.full_name}`}
              onClick={() => {
                setAvatarOpen((o) => !o);
                setBellOpen(false);
                closeMenuAnimated();
              }}
              className="soft-chip soft-press flex h-9 items-center gap-2 border border-border bg-card px-2 py-1 xl:pr-3"
            >
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-accent bg-accent font-heading text-[10px] font-bold text-accent-foreground">
                {effectiveUser.initials}
              </span>
              <span className="hidden whitespace-nowrap text-xs font-medium text-foreground xl:inline">
                {effectiveUser.full_name}
              </span>
            </button>

            {avatarOpen && (
              <div className="surface-raised absolute right-0 top-full z-50 mt-2 w-56 overflow-hidden p-2">
                <div className="border-b border-border px-2.5 pb-2 pt-1">
                  <p className="truncate font-heading text-sm font-semibold text-foreground">
                    {effectiveUser.full_name}
                  </p>
                  <p className="truncate text-[11px] text-muted-foreground">
                    {effectiveUser.email}
                  </p>
                  <p className="mt-1 text-[11px] font-medium text-accent-text">
                    {role}
                  </p>
                </div>
                <div className="mt-1.5 space-y-1">
                  {canReviewClosureRequests(role) && !canAccessAdmin(role) && (
                    <Link
                      href="/admin/approvals"
                      onClick={() => setAvatarOpen(false)}
                      className="flex w-full items-center gap-2 rounded-control px-2.5 py-2 text-xs font-medium text-foreground hover:bg-background/70"
                    >
                      <CheckSquare className="h-3.5 w-3.5 text-accent-text" aria-hidden="true" />
                      <span>Approvals</span>
                    </Link>
                  )}
                  <Link
                    href="/profile"
                    onClick={() => setAvatarOpen(false)}
                    className="flex w-full items-center gap-2 rounded-control px-2.5 py-2 text-xs font-medium text-foreground hover:bg-background/70"
                  >
                    <User className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                    <span>Profile</span>
                  </Link>
                  <button
                    type="button"
                    onClick={() => {
                      setAvatarOpen(false);
                      onSignOut();
                    }}
                    className="flex w-full items-center gap-2 rounded-control px-2.5 py-2 text-xs font-medium text-status-overdue-text hover:bg-background/70"
                  >
                    <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Sign out</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Mobile slim top bar (<768px): search, bell, theme (44px tap targets) */}
        <div className="flex shrink-0 items-center gap-1.5 md:hidden">
          <button
            type="button"
            onClick={onOpenPalette}
            aria-label="Open search"
            className="surface-raised-sm soft-press flex h-11 w-11 items-center justify-center text-foreground"
          >
            <Search className="h-4 w-4" aria-hidden="true" />
          </button>
          <Link
            href="/notifications"
            aria-label={`Notifications (${unreadCount} unread)`}
            className="surface-raised-sm soft-press relative flex h-11 w-11 items-center justify-center text-foreground"
          >
            <Bell className="h-4 w-4" aria-hidden="true" />
            {unreadCount > 0 && (
              <span className="absolute right-1.5 top-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-status-overdue px-1 text-[10px] font-bold text-[#F6F5F1]">
                {unreadCount}
              </span>
            )}
          </Link>
          <ThemeToggle />
        </div>
      </div>

      {/* Desktop overlay mega-menu panels — out of normal document flow, pre-mounted */}
      <div
        ref={menuPanelRef}
        aria-hidden={!isAnyMenuOpen}
        onPointerEnter={(e) => {
          if (e.pointerType === "mouse" && openMenuIdRef.current !== null) {
            cancelCloseMenu();
          }
        }}
        onPointerLeave={(e) => {
          if (e.pointerType === "mouse") {
            scheduleCloseMenu();
          }
        }}
        style={{ willChange: panelMountedVisible ? "opacity, transform" : "auto" }}
        className={cn(
          "absolute left-0 right-0 top-full z-50 hidden px-4 pt-2 transition-[opacity,transform] duration-[110ms] ease-out md:block",
          isAnyMenuOpen
            ? "visible pointer-events-auto opacity-100 translate-y-0"
            : panelMountedVisible
            ? "visible pointer-events-none opacity-0 -translate-y-1"
            : "invisible pointer-events-none opacity-0 -translate-y-1"
        )}
      >
        {visibleSections.map((section) => {
          const active = openMenuId === section.id;
          const metric = metricsBySection[section.id] ?? { value: "", caption: "" };
          return (
            <div key={section.id} className={active ? "block" : "hidden"}>
              <MegaMenuPanel
                section={section}
                onNavigate={closeMenuImmediate}
                metricValue={metric.value}
                metricCaption={metric.caption}
              />
            </div>
          );
        })}
      </div>
    </header>
  );
});

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  // Raw slice selectors so unrelated store edits (filters/search/drafts) never re-render AppShell
  const hasHydrated = useWmmStore((s) => s.hasHydrated);
  const isAuthenticated = useWmmStore((s) => s.isAuthenticated);
  const currentUserId = useWmmStore((s) => s.currentUserId);
  const role = useWmmStore(selectEffectiveRole);
  const users = useWmmStore((s) => s.users);
  const rawEvents = useWmmStore((s) => s.events);
  const rawTasks = useWmmStore((s) => s.tasks);
  const budgetLines = useWmmStore((s) => s.budgetLines);
  const vendors = useWmmStore((s) => s.vendors);
  const documents = useWmmStore((s) => s.documents);
  const notifications = useWmmStore((s) => s.notifications);
  const conflictResolutions = useWmmStore((s) => s.conflictResolutions);
  const markAllNotificationsRead = useWmmStore((s) => s.markAllNotificationsRead);
  const markNotificationRead = useWmmStore((s) => s.markNotificationRead);
  const signOut = useWmmStore((s) => s.signOut);
  const logQuickTaskUpdate = useWmmStore((s) => s.logQuickTaskUpdate);
  const addQuickComment = useWmmStore((s) => s.addQuickComment);
  const addDocument = useWmmStore((s) => s.addDocument);

  const effectiveUser = React.useMemo(
    () => users.find((u) => u.id === currentUserId) ?? users[0],
    [users, currentUserId]
  );

  const visibleEvents = React.useMemo(
    () =>
      role === "Approver"
        ? rawEvents.filter((e) => e.assigned_approver_ids.includes(effectiveUser.id))
        : rawEvents,
    [role, rawEvents, effectiveUser.id]
  );

  const visibleTasks = React.useMemo(() => {
    if (role !== "Approver") return rawTasks;
    const ids = new Set(visibleEvents.map((e) => e.id));
    return rawTasks.filter((t) => t.owner_id === effectiveUser.id || ids.has(t.event_id));
  }, [role, rawTasks, visibleEvents, effectiveUser.id]);

  const conflictCount = React.useMemo(() => {
    const active = rawEvents.filter(
      (e) => e.stage !== "Completed" && e.stage !== "Cancelled" && e.stage !== "On Hold"
    );
    const keepSet = new Set(
      conflictResolutions.filter((r) => r.keep_both).map((r) => r.conflict_key)
    );
    let count = 0;
    for (let i = 0; i < active.length; i++) {
      for (let j = i + 1; j < active.length; j++) {
        const a = active[i];
        const b = active[j];
        if (!a.start_date || !a.end_date || !b.start_date || !b.end_date) continue;
        if (a.end_date < b.start_date || b.end_date < a.start_date) continue;
        if (a.ops_producer_id === b.ops_producer_id) {
          const key = `ops:${a.ops_producer_id}:${[a.id, b.id].sort().join(":")}`;
          if (!keepSet.has(key)) count += 1;
        }
        const sharedVendors = a.vendor_ids.filter((vid) => b.vendor_ids.includes(vid));
        for (const vid of sharedVendors) {
          const key = `vnd:${vid}:${[a.id, b.id].sort().join(":")}`;
          if (!keepSet.has(key)) count += 1;
        }
      }
    }
    return count;
  }, [rawEvents, conflictResolutions]);

  const [paletteOpen, setPaletteOpen] = React.useState(false);
  const [moreOpen, setMoreOpen] = React.useState(false);
  const [fabOpen, setFabOpen] = React.useState(false);
  const [fabAction, setFabAction] = React.useState<
    null | "task-update" | "upload-po" | "comment"
  >(null);

  // Quick modal form state
  const [selectedTaskId, setSelectedTaskId] = React.useState("");
  const [quickNote, setQuickNote] = React.useState("");
  const [selectedEventId, setSelectedEventId] = React.useState("");
  const [uploadTitle, setUploadTitle] = React.useState("");
  const [uploadFileName, setUploadFileName] = React.useState("");
  const [uploadFileSize, setUploadFileSize] = React.useState(0);

  // Redirect unauthenticated users to /login once hydrated
  React.useEffect(() => {
    if (hasHydrated && !isAuthenticated) {
      router.replace("/login");
    }
  }, [hasHydrated, isAuthenticated, router]);

  // Close mobile sheets on route change
  React.useEffect(() => {
    setMoreOpen(false);
    setFabOpen(false);
  }, [pathname]);

  const visibleSections = React.useMemo(
    () =>
      MEGA_MENU_SECTIONS.filter(
        (section) => !section.adminOnly || canAccessAdmin(role)
      ),
    [role]
  );

  const unreadCount = React.useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  // Dynamic featured metrics computed from the SAME store (single source of truth)
  const getFeaturedMetric = React.useCallback(
    (section: MegaMenuSection): { value: string; caption: string } => {
      const showFin = canViewFinancials(role);
      switch (section.featured.metricKey) {
        case "events-risk": {
          const atRisk = visibleEvents.filter((e) => e.risk_flag || e.health === "Overdue").length;
          return {
            value: `${atRisk} events at risk`,
            caption: `${conflictCount} active schedule conflicts detected across events.`,
          };
        }
        case "tasks-overdue": {
          const blockedOrOverdue = visibleTasks.filter(
            (t) => t.status === "Blocked" || isTaskOverdue(t)
          ).length;
          return {
            value: `${blockedOrOverdue} overdue / blocked`,
            caption: `Out of ${visibleTasks.length} visible tasks across workstreams.`,
          };
        }
        case "gross-profit": {
          if (!showFin) {
            return {
              value: "Restricted",
              caption: "Financial values are removed for Approver role.",
            };
          }
          const rollUp = calculatePortfolioFinancials(
            visibleEvents.map((e) => e.id),
            budgetLines
          );
          return {
            value: formatINR(rollUp.gross_profit_inr),
            caption: `${rollUp.margin_pct.toFixed(2)}% portfolio margin across ${visibleEvents.length} events.`,
          };
        }
        case "vendors-alert": {
          const missing = vendors.filter((v) =>
            ["Pending", "Expired"].includes(v.contract_nda_status)
          ).length;
          return {
            value: `${missing} agreement alerts`,
            caption: `Pending or expired Contract / NDA out of ${vendors.length} vendors.`,
          };
        }
        case "docs-count":
          return {
            value: `${documents.length} vault files`,
            caption: "Linked directly to event_code across POs, SOWs, and invoices.",
          };
        case "users-count": {
          const active = users.filter((u) => u.status === "Active").length;
          return {
            value: `${active} active users`,
            caption: `${users.length} total accounts across workspace roles.`,
          };
        }
      }
    },
    [role, visibleEvents, visibleTasks, conflictCount, budgetLines, vendors, documents.length, users]
  );

  const metricsBySection = React.useMemo(() => {
    const map: Record<string, { value: string; caption: string }> = {};
    for (const section of visibleSections) {
      map[section.id] = getFeaturedMetric(section);
    }
    return map;
  }, [visibleSections, getFeaturedMetric]);

  const handleOpenPalette = React.useCallback(() => setPaletteOpen(true), []);
  const handleMarkAllRead = React.useCallback(() => markAllNotificationsRead(), [markAllNotificationsRead]);
  const handleMarkRead = React.useCallback((id: string) => markNotificationRead(id), [markNotificationRead]);
  const handleSignOut = React.useCallback(() => {
    signOut();
    router.push("/login");
  }, [signOut, router]);

  const isMoreRouteActive = visibleSections
    .filter((s) => !["events", "tasks", "budget"].includes(s.id))
    .some((s) => isRouteActive(pathname, s.href));

  const openQuickModal = (kind: "task-update" | "upload-po" | "comment") => {
    setFabOpen(false);
    setSelectedTaskId(visibleTasks[0]?.id ?? "");
    setSelectedEventId(visibleEvents[0]?.id ?? "");
    setQuickNote("");
    setUploadTitle("");
    setUploadFileName("");
    setUploadFileSize(0);
    setFabAction(kind);
  };

  const handleQuickFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const ext = `.${file.name.split(".").pop()?.toLowerCase() ?? ""}`;
    if (!ALLOWED_UPLOAD_EXTENSIONS.includes(ext as (typeof ALLOWED_UPLOAD_EXTENSIONS)[number])) {
      toastError("Unsupported file type", {
        description: "Upload PDF, DOCX, XLSX, or PNG files only.",
      });
      e.target.value = "";
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      toastError("File exceeds 25 MB limit", {
        description: "Choose a smaller receipt or PO file.",
      });
      e.target.value = "";
      return;
    }
    setUploadFileName(file.name);
    setUploadFileSize(file.size);
    if (!uploadTitle) setUploadTitle(file.name.replace(/\.[^.]+$/, ""));
  };

  const submitQuickModal = () => {
    if (fabAction === "task-update") {
      if (!selectedTaskId || !quickNote.trim()) {
        toastError("Add an update note first");
        return;
      }
      logQuickTaskUpdate(selectedTaskId, quickNote);
      toastSuccess("Task update logged");
      setFabAction(null);
      return;
    }
    if (fabAction === "comment") {
      if (!selectedTaskId || !quickNote.trim()) {
        toastError("Write a comment first");
        return;
      }
      addQuickComment(selectedTaskId, quickNote);
      if (quickNote.includes("@")) {
        toastSimulatedEmail("Mention notification dispatched to tagged teammate.");
      } else {
        toastSuccess("Comment posted");
      }
      setFabAction(null);
      return;
    }
    if (fabAction === "upload-po") {
      const event = visibleEvents.find((ev) => ev.id === selectedEventId);
      if (!event || !uploadTitle.trim() || !uploadFileName) {
        toastError("Select an event, title, and valid file");
        return;
      }
      const extUpper = (uploadFileName.split(".").pop()?.toUpperCase() ?? "PDF") as
        | "PDF"
        | "DOCX"
        | "XLSX"
        | "PNG";
      addDocument({
        event_id: event.id,
        event_code: event.event_code,
        title: uploadTitle.trim(),
        doc_type: "Client PO",
        file_name: uploadFileName,
        file_ext: extUpper,
        file_size_bytes: uploadFileSize || 240000,
        uploaded_by_id: effectiveUser.id,
        notes: "Uploaded via mobile quick action.",
        preview_summary: `Uploaded ${uploadFileName} for ${event.event_code}.`,
      });
      toastSuccess("Document uploaded", `${uploadFileName} linked to ${event.event_code}.`);
      setFabAction(null);
    }
  };

  if (!hasHydrated) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-background p-6">
        <div className="surface-raised px-6 py-4 text-sm text-muted-foreground">
          Loading WMM Platform...
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-background p-6">
        <div className="surface-raised px-6 py-4 text-sm text-muted-foreground">
          Redirecting to sign in...
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-dvh w-full flex-col bg-background text-foreground">
      {/* Memoized Floating Raised Header (panel state never re-renders page content) */}
      <TopHeader
        pathname={pathname}
        visibleSections={visibleSections}
        metricsBySection={metricsBySection}
        unreadCount={unreadCount}
        notifications={notifications}
        effectiveUser={effectiveUser}
        role={role}
        onOpenPalette={handleOpenPalette}
        onMarkAllRead={handleMarkAllRead}
        onMarkRead={handleMarkRead}
        onSignOut={handleSignOut}
      />

      {/* Main Content */}
      <main className="mx-auto w-full max-w-[1408px] min-w-0 flex-1 px-3 py-6 pb-32 md:px-5 md:py-7 md:pb-14">
        {children}
      </main>

      {/* Mobile Floating (+) Quick Action Button */}
      <div className="fixed bottom-[76px] right-3 z-30 md:hidden">
        <button
          type="button"
          onClick={() => setFabOpen(true)}
          aria-label="Quick actions"
          className="soft-press flex h-12 w-12 items-center justify-center rounded-full border border-accent bg-accent text-accent-foreground shadow-[var(--shadow-raised)]"
        >
          <Plus className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      {/* Mobile Fixed Bottom Tab Bar */}
      <nav
        aria-label="Mobile navigation"
        className="surface-raised fixed inset-x-2 bottom-2 z-30 grid grid-cols-5 gap-1 p-1.5 md:hidden"
      >
        {MOBILE_PRIMARY_TABS.map((item) => {
          const Icon = item.icon;
          const active = isRouteActive(pathname, item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "soft-press flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-control border text-[11px] font-medium",
                active
                  ? "border-accent bg-accent text-accent-foreground shadow-[var(--shadow-accent)]"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              )}
            >
              <Icon className="h-[18px] w-[18px]" strokeWidth={1.75} aria-hidden="true" />
              <span>{item.label}</span>
            </Link>
          );
        })}

        <Sheet open={moreOpen} onOpenChange={setMoreOpen}>
          <SheetTrigger asChild>
            <button
              type="button"
              aria-label="More navigation menu"
              className={cn(
                "soft-press flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-control border text-[11px] font-medium",
                isMoreRouteActive || moreOpen
                  ? "surface-inset-sm border-accent text-accent-text"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              )}
            >
              <MoreHorizontal className="h-[18px] w-[18px]" strokeWidth={1.75} aria-hidden="true" />
              <span>More</span>
            </button>
          </SheetTrigger>
          <SheetContent>
            <SheetHeader>
              <SheetTitle>More</SheetTitle>
              <SheetDescription>
                {effectiveUser.full_name} · {role}
              </SheetDescription>
            </SheetHeader>
            <div className="mt-4 grid gap-2">
              {visibleSections
                .filter((s) => ["vendors", "documents", "admin"].includes(s.id))
                .map((section) => {
                  const Icon = section.icon;
                  return (
                    <Link
                      key={section.id}
                      href={section.href}
                      onClick={() => setMoreOpen(false)}
                      className="surface-raised-sm soft-press flex min-h-[52px] items-center justify-between gap-3 px-3.5 py-2.5 text-sm font-medium text-foreground"
                    >
                      <span className="flex items-center gap-3">
                        <Icon className="h-4 w-4 text-accent-text" aria-hidden="true" />
                        <span>{section.label}</span>
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {getFeaturedMetric(section).value}
                      </span>
                    </Link>
                  );
                })}
              <Link
                href="/profile"
                onClick={() => setMoreOpen(false)}
                className="surface-raised-sm soft-press flex min-h-[52px] items-center justify-between gap-3 px-3.5 py-2.5 text-sm font-medium text-foreground"
              >
                <span className="flex items-center gap-3">
                  <User className="h-4 w-4 text-accent-text" aria-hidden="true" />
                  <span>Profile</span>
                </span>
                <span className="text-xs text-muted-foreground">{role}</span>
              </Link>
              <button
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  signOut();
                  router.push("/login");
                }}
                className="surface-raised-sm soft-press flex min-h-[48px] items-center gap-3 px-3.5 py-2.5 text-sm font-medium text-status-overdue-text"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                <span>Sign out</span>
              </button>
            </div>
          </SheetContent>
        </Sheet>
      </nav>

      {/* Mobile FAB Actions Sheet */}
      <Sheet open={fabOpen} onOpenChange={setFabOpen}>
        <SheetContent>
          <SheetHeader>
            <SheetTitle>Quick action</SheetTitle>
            <SheetDescription>Log progress without leaving this screen.</SheetDescription>
          </SheetHeader>
          <div className="mt-4 grid gap-2.5">
            <button
              type="button"
              onClick={() => openQuickModal("task-update")}
              className="surface-raised-sm soft-press flex min-h-[52px] items-center gap-3 px-4 text-left text-sm font-medium text-foreground"
            >
              <CheckSquare className="h-4 w-4 text-accent-text" aria-hidden="true" />
              <span>Log a task update</span>
            </button>
            <button
              type="button"
              onClick={() => openQuickModal("upload-po")}
              className="surface-raised-sm soft-press flex min-h-[52px] items-center gap-3 px-4 text-left text-sm font-medium text-foreground"
            >
              <Camera className="h-4 w-4 text-accent-text" aria-hidden="true" />
              <span>Upload receipt / PO photo</span>
            </button>
            <button
              type="button"
              onClick={() => openQuickModal("comment")}
              className="surface-raised-sm soft-press flex min-h-[52px] items-center gap-3 px-4 text-left text-sm font-medium text-foreground"
            >
              <MessageSquarePlus className="h-4 w-4 text-accent-text" aria-hidden="true" />
              <span>Post a comment</span>
            </button>
          </div>
        </SheetContent>
      </Sheet>

      {/* Quick Action Modal */}
      <Dialog open={fabAction !== null} onOpenChange={(o) => !o && setFabAction(null)}>
        <DialogContent className="max-w-[440px]">
          <DialogHeader>
            <DialogTitle>
              {fabAction === "task-update"
                ? "Log a task update"
                : fabAction === "upload-po"
                ? "Upload receipt / PO photo"
                : "Post a comment"}
            </DialogTitle>
            <DialogDescription>
              Saved directly to the shared prototype store.
            </DialogDescription>
          </DialogHeader>

          {fabAction === "upload-po" ? (
            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  Event
                </label>
                <select
                  value={selectedEventId}
                  onChange={(e) => setSelectedEventId(e.target.value)}
                  className="surface-inset-sm h-10 w-full px-3 text-xs text-foreground"
                >
                  {visibleEvents.map((ev) => (
                    <option key={ev.id} value={ev.id}>
                      {ev.event_code} · {ev.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  Title
                </label>
                <input
                  value={uploadTitle}
                  onChange={(e) => setUploadTitle(e.target.value)}
                  placeholder="Receipt or PO label"
                  className="surface-inset-sm h-10 w-full px-3 text-xs text-foreground"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  File (PDF, DOCX, XLSX, PNG up to 25 MB)
                </label>
                <input
                  type="file"
                  accept=".pdf,.docx,.xlsx,.png"
                  onChange={handleQuickFileChange}
                  className="surface-inset-sm w-full px-3 py-2 text-xs text-foreground"
                />
                {uploadFileName && (
                  <p className="mt-1 flex items-center gap-1 text-[11px] text-status-ontrack-text">
                    <span>Selected: {uploadFileName}</span>
                    <button
                      type="button"
                      onClick={() => {
                        setUploadFileName("");
                        setUploadFileSize(0);
                      }}
                    >
                      <X className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </p>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  Task
                </label>
                <select
                  value={selectedTaskId}
                  onChange={(e) => setSelectedTaskId(e.target.value)}
                  className="surface-inset-sm h-10 w-full px-3 text-xs text-foreground"
                >
                  {visibleTasks.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.event_code} · {t.title}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  {fabAction === "comment" ? "Comment (use @Full Name to mention)" : "Update note"}
                </label>
                <textarea
                  rows={3}
                  value={quickNote}
                  onChange={(e) => setQuickNote(e.target.value)}
                  placeholder={
                    fabAction === "comment"
                      ? "Share an update or mention @Meera Iyer..."
                      : "Progress summary..."
                  }
                  className="surface-inset-sm w-full p-3 text-xs text-foreground"
                />
              </div>
            </div>
          )}

          <DialogFooter className="gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setFabAction(null)}>
              Cancel
            </Button>
            <Button type="button" onClick={submitQuickModal}>
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Bottom-left Demo Bar */}
      <DemoBar />

      {/* Global Command Palette */}
      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} />
    </div>
  );
}
