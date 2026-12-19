"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ChevronDown, Menu, X } from "lucide-react";
import { MenuItem } from "@/lib/nav-menu/navigation";

interface NavbarProps {
  items: MenuItem[];
}

type OpenMenus = Record<string, boolean>;

function getBranchIds(item: MenuItem): string[] {
  return [item.id, ...(item.children || []).flatMap(getBranchIds)];
}

// ============================================
// DESKTOP MENU
// ============================================

interface DesktopMenuItemProps {
  item: MenuItem;
  level?: number;
  alignRight?: boolean;
  openMenus: OpenMenus;
  setOpenMenus: React.Dispatch<React.SetStateAction<OpenMenus>>;
}

function DesktopMenuItem({
  item,
  level = 0,
  alignRight = false,
  openMenus,
  setOpenMenus,
}: DesktopMenuItemProps) {
  if (!item.visible) return null;

  const children = (item.children || []).filter((child) => child.visible);
  const hasChildren = children.length > 0;
  const isOpen = !!openMenus[item.id];
  const submenuId = `desktop-submenu-${item.id}`;

  const openBranch = () => {
    if (hasChildren && !item.disabled) {
      setOpenMenus((prev) => ({ ...prev, [item.id]: true }));
    }
  };

  const closeBranch = () => {
    const ids = getBranchIds(item);
    setOpenMenus((prev) => {
      const next = { ...prev };
      ids.forEach((id) => delete next[id]);
      return next;
    });
  };

  const toggleBranch = () => {
    if (!hasChildren || item.disabled) return;
    if (isOpen) {
      closeBranch();
    } else {
      openBranch();
    }
  };

 const itemClass =
  level === 0
    ? "flex h-full items-center justify-center gap-2 whitespace-nowrap px-4 text-[15px] font-semibold leading-none text-white transition-colors duration-200 hover:bg-[#1C2766] hover:text-white"
    : "flex w-full items-center justify-between gap-3 whitespace-normal rounded-md px-4 py-3 text-left text-sm text-slate-200 transition-colors duration-150 hover:bg-[#1C2766] hover:text-white";
  const submenuPositionClass =
    level === 0
      ? `top-full ${alignRight ? "right-0" : "left-0"}`
      : `top-0 ${alignRight ? "right-full mr-1" : "left-full ml-1"}`;

  return (
    <li
      className={`relative ${
  level === 0
    ? "flex h-full shrink-0 items-center"
    : "w-full"
}`}
      onMouseEnter={openBranch}
      onMouseLeave={closeBranch}
    >
      {hasChildren ? (
        <button
          type="button"
          disabled={item.disabled}
          aria-expanded={isOpen}
          aria-haspopup="true"
          aria-controls={submenuId}
          onClick={toggleBranch}
          className={`${itemClass} ${
            item.disabled ? "cursor-not-allowed opacity-50" : "cursor-pointer"
          }`}
        >
          <span className="min-w-0">{item.label}</span>
          <ChevronDown
            aria-hidden="true"
            className={`h-[14px] w-[14px] shrink-0 transition-transform duration-200 ${
              level === 0
                ? isOpen
                  ? "rotate-180"
                  : ""
                : alignRight
                  ? "rotate-90"
                  : "-rotate-90"
            }`}
          />
        </button>
      ) : item.href && !item.disabled ? (
        <Link
          href={item.href}
          target={item.target}
          rel={item.target === "_blank" ? "noopener noreferrer" : undefined}
          className={`${itemClass} ${level === 0 ? "h-full" : ""}`}
        >
          <span className="min-w-0">{item.label}</span>
        </Link>
      ) : (
        <span
          aria-disabled="true"
          className={`${itemClass} cursor-not-allowed opacity-50`}
        >
          {item.label}
        </span>
      )}

      {hasChildren && (
        <ul
          id={submenuId}
          aria-label={`${item.label} submenu`}
          className={`absolute z-[60] ${submenuPositionClass} w-[280px] max-w-[85vw] rounded-lg border border-white/15 bg-[#101b50] p-1.5 shadow-2xl shadow-black/40 transition-all duration-150 ${
            isOpen
              ? "visible translate-y-0 opacity-100"
              : "pointer-events-none invisible -translate-y-1 opacity-0"
          }`}
        >
          {children.map((child) => (
            <DesktopMenuItem
              key={child.id}
              item={child}
              level={level + 1}
              alignRight={alignRight}
              openMenus={openMenus}
              setOpenMenus={setOpenMenus}
            />
          ))}
        </ul>
      )}
    </li>
  );
}

// ============================================
// MOBILE MENU
// ============================================

interface MobileMenuItemProps {
  item: MenuItem;
  openSubmenus: OpenMenus;
  toggleSubmenu: (id: string) => void;
  closeMenu: () => void;
  level?: number;
}

function MobileMenuItem({
  item,
  openSubmenus,
  toggleSubmenu,
  closeMenu,
  level = 0,
}: MobileMenuItemProps) {
  if (!item.visible) return null;

  const children = (item.children || []).filter((child) => child.visible);
  const hasChildren = children.length > 0;
  const isExpanded = !!openSubmenus[item.id];
  const indentStyle = { paddingLeft: `${16 + level * 14}px` };

  return (
    <li className="min-w-0">
      {hasChildren ? (
        <>
          <button
            type="button"
            disabled={item.disabled}
            aria-expanded={isExpanded}
            aria-haspopup="true"
            onClick={() => toggleSubmenu(item.id)}
            style={indentStyle}
            className={`flex w-full items-center justify-between gap-3 rounded-lg py-3 pr-4 text-left text-[15px] font-medium leading-snug transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-amber-300 ${
              isExpanded
                ? "bg-white/10 text-amber-300"
                : "text-slate-100 hover:bg-white/10 hover:text-white"
            } ${item.disabled ? "cursor-not-allowed opacity-50" : ""}`}
          >
            <span>{item.label}</span>
            <ChevronDown
              aria-hidden="true"
              className={`h-4 w-4 shrink-0 transition-transform duration-200 ${
                isExpanded ? "rotate-180" : ""
              }`}
            />
          </button>

          <div
            className={`grid transition-[grid-template-rows,opacity] duration-200 ease-out ${
              isExpanded
                ? "grid-rows-[1fr] opacity-100"
                : "grid-rows-[0fr] opacity-0"
            }`}
          >
            <div className="overflow-hidden">
              <ul className="ml-3 mt-1 space-y-1 border-l border-white/15 py-1">
                {children.map((child) => (
                  <MobileMenuItem
                    key={child.id}
                    item={child}
                    openSubmenus={openSubmenus}
                    toggleSubmenu={toggleSubmenu}
                    closeMenu={closeMenu}
                    level={level + 1}
                  />
                ))}
              </ul>
            </div>
          </div>
        </>
      ) : item.href && !item.disabled ? (
        <Link
          href={item.href}
          target={item.target}
          rel={item.target === "_blank" ? "noopener noreferrer" : undefined}
          onClick={closeMenu}
          style={indentStyle}
          className="block rounded-lg py-3 pr-4 text-[15px] leading-snug text-slate-200 transition-colors hover:bg-white/10 hover:text-amber-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-amber-300"
        >
          {item.label}
        </Link>
      ) : (
        <span
          aria-disabled="true"
          style={indentStyle}
          className="block cursor-not-allowed py-3 pr-4 text-[15px] leading-snug text-slate-400"
        >
          {item.label}
        </span>
      )}
    </li>
  );
}

// ============================================
// MAIN NAVBAR
// ============================================

export default function NavbarClient({ items }: NavbarProps) {
  const [openDesktopMenus, setOpenDesktopMenus] = useState<OpenMenus>({});
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const [openMobileSubmenus, setOpenMobileSubmenus] = useState<OpenMenus>({});

  const navRef = useRef<HTMLElement>(null);
  const mobileButtonRef = useRef<HTMLButtonElement>(null);
  const wasMobileOpenRef = useRef(false);

  const visibleItems = items.filter((item) => item.visible);

  const toggleMobileSubmenu = (id: string) => {
    setOpenMobileSubmenus((prev) => ({
      ...prev,
      [id]: !prev[id],
    }));
  };

  const closeMobileMenu = () => {
    setIsMobileOpen(false);
  };

  // Close menus when clicking outside or pressing Escape.
  useEffect(() => {
    const handlePointerDown = (event: PointerEvent) => {
      if (navRef.current && !navRef.current.contains(event.target as Node)) {
        setOpenDesktopMenus({});
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpenDesktopMenus({});
        setIsMobileOpen(false);
      }
    };

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  // Prevent background scrolling while the mobile drawer is open.
  useEffect(() => {
    if (!isMobileOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [isMobileOpen]);

  // Return focus to the menu button only after closing the mobile drawer.
  useEffect(() => {
    if (wasMobileOpenRef.current && !isMobileOpen) {
      mobileButtonRef.current?.focus();
    }
    wasMobileOpenRef.current = isMobileOpen;
  }, [isMobileOpen]);

  return (
    <nav
      ref={navRef}
      aria-label="Main navigation"
      className="relative z-40 w-full border-b border-white/10 bg-[#0B1348] text-white shadow-lg"
    >
      {/* DESKTOP NAVIGATION */}
    <div className="hidden h-[54px] w-full px-3 lg:block">
  <ul className="flex h-full w-full items-stretch justify-between gap-1">
          {visibleItems.map((item, index) => (
            <DesktopMenuItem
              key={item.id}
              item={item}
              alignRight={
                visibleItems.length > 3 && index >= visibleItems.length - 2
              }
              openMenus={openDesktopMenus}
              setOpenMenus={setOpenDesktopMenus}
            />
          ))}
        </ul>
      </div>

      {/* MOBILE HEADER */}
      <div className="flex h-14 items-center justify-between px-4 lg:hidden">
        <span className="text-base font-semibold tracking-wide text-white">
          Navigation
        </span>

        <button
          ref={mobileButtonRef}
          type="button"
          onClick={() => setIsMobileOpen(true)}
          aria-label="Open navigation menu"
          aria-expanded={isMobileOpen}
          aria-controls="mobile-navigation"
          className="rounded-lg p-2 text-white transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
        >
          <Menu className="h-6 w-6" />
        </button>
      </div>

      {/* MOBILE OVERLAY */}
      <div
        aria-hidden="true"
        onClick={closeMobileMenu}
        className={`fixed inset-0 z-[70] bg-black/60 backdrop-blur-[2px] transition-opacity duration-300 lg:hidden ${
          isMobileOpen
            ? "pointer-events-auto opacity-100"
            : "pointer-events-none opacity-0"
        }`}
      />

      {/* MOBILE DRAWER */}
      <aside
        id="mobile-navigation"
        aria-label="Mobile navigation"
        aria-hidden={!isMobileOpen}
        inert={!isMobileOpen}
        className={`fixed left-0 top-0 z-[80] flex h-[100dvh] w-[340px] max-w-[88vw] flex-col border-r border-white/10 bg-[#0B1348] shadow-2xl transition-transform duration-300 ease-in-out lg:hidden ${
          isMobileOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        {/* DRAWER HEADER */}
        <div className="flex h-16 shrink-0 items-center justify-between border-b border-white/10 px-5">
          <div>
            <p className="text-base font-semibold text-white">Navigation</p>
            <p className="mt-0.5 text-xs text-slate-300">
              Explore our website
            </p>
          </div>

          <button
            type="button"
            onClick={closeMobileMenu}
            aria-label="Close navigation menu"
            className="rounded-lg p-2 text-slate-200 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* DRAWER CONTENT */}
        <div className="flex-1 overflow-y-auto overscroll-contain px-3 py-4">
          <ul className="space-y-1">
            {visibleItems.map((item) => (
              <MobileMenuItem
                key={item.id}
                item={item}
                openSubmenus={openMobileSubmenus}
                toggleSubmenu={toggleMobileSubmenu}
                closeMenu={closeMobileMenu}
              />
            ))}
          </ul>
        </div>

        {/* DRAWER FOOTER */}
        <div className="shrink-0 border-t border-white/10 px-5 py-3">
          <p className="text-center text-xs font-medium text-slate-300">
            IPEC College
          </p>
        </div>
      </aside>
    </nav>
  );
}