"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";

import { SiteEvents } from "@/components/SiteEvents";
import { AccountArea } from "@/components/AccountArea";
import { uiStringsFor, formatMessage } from "@/lib/ui-strings";
import type { SiteConfig } from "@/lib/site-config";

/** A static export serves /pricing/ and /pricing/ interchangeably; the nav
 * highlights by the path without its trailing slash (root stays "/"). */
function normalizePath(path: string | null | undefined): string {
  const p = path || "/";
  return p !== "/" && p.endsWith("/") ? p.slice(0, -1) : p;
}

/** The owner asked for a slim header: brand left, the pages that matter
 * (Pricing) plus one secondary menu (Guides), sign-in on the right; every
 * inner page is reachable from the footer groups. */
export function SiteHeader({
  config,
  currentPath,
  path,
}: {
  config: SiteConfig;
  currentPath?: string;
  path?: string;
}) {
  const t = uiStringsFor(config.language);
  const pathname = usePathname();
  const current = normalizePath(currentPath ?? path ?? pathname ?? "/");
  const [menuOpen, setMenuOpen] = useState(false);
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const logoSrc =
    typeof config.brandLogo === "string" && config.brandLogo ? config.brandLogo : "/brand/logo.svg";

  const navItems: { label: string; href: string }[] = config.nav;
  const navGroups: { label: string; items: { label: string; href: string }[] }[] =
    (config.navGroups ?? []) as { label: string; items: { label: string; href: string }[] }[];
  const itemsFor = (label: string): { label: string; href: string }[] =>
    navGroups.find((group) => group.label === label)?.items ?? [];

  // Escape closes the phone menu and any open dropdown, so a keyboard
  // visitor is never trapped in one.
  useEffect(() => {
    if (!menuOpen && !openMenu) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMenuOpen(false);
        setOpenMenu(null);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [menuOpen, openMenu]);

  const ariaFor = (href: string) =>
    normalizePath(href) === current ? "page" : undefined;

  const caret = (
    <svg viewBox="0 0 12 12" aria-hidden="true" focusable="false">
      <path
        d="M2.5 4.5 6 8l3.5-3.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );

  return (
    <header className="site-header">
      <SiteEvents />
      <a className="skip" href="#main">
        {t.skipToContent}
      </a>
      <div className="wrap row">
        <a className="brand" href="/" aria-label={t.brandHomeAria}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={logoSrc} alt="" width={30} height={30} />
          <span>Remove AI Label</span>
        </a>
        <nav className="nav-links" aria-label={t.navAria}>
          {navItems.map((item) => {
            const sub = itemsFor(item.label);
            if (sub.length === 0) {
              return (
                <a
                  key={item.href}
                  href={item.href}
                  aria-current={ariaFor(item.href)}
                  className={item.href === "/" ? "nav-home" : undefined}
                >
                  {item.label}
                </a>
              );
            }
            const open = openMenu === item.label;
            return (
              <div key={item.href} className={`nav-item${open ? " open" : ""}`}>
                <button
                  type="button"
                  className="nav-drop"
                  aria-expanded={open}
                  aria-haspopup="true"
                  onClick={() => setOpenMenu(open ? null : item.label)}
                >
                  {item.label}
                  {caret}
                </button>
                <div className="nav-menu">
                  {sub.map((link) => (
                    <a key={link.href} href={link.href} aria-current={ariaFor(link.href)}>
                      {link.label}
                    </a>
                  ))}
                </div>
              </div>
            );
          })}
        </nav>
        <div className="header-end">
          <AccountArea />
          <button
            type="button"
            className="menu-btn"
            aria-expanded={menuOpen}
            aria-controls="site-menu"
            onClick={() => setMenuOpen((open) => !open)}
          >
            <span aria-hidden="true" className="menu-glyph" />
            <span className="menu-word">{menuOpen ? t.menuClose : t.menu}</span>
          </button>
        </div>
      </div>
      {menuOpen ? (
        <div className="mobile-menu" id="site-menu">
          <nav aria-label={t.navAria}>
            {navItems.flatMap((item) => {
              const main = (
                <a
                  key={item.href}
                  href={item.href}
                  aria-current={ariaFor(item.href)}
                  onClick={() => setMenuOpen(false)}
                >
                  {item.label}
                </a>
              );
              const kids = itemsFor(item.label).map((link) => (
                <a
                  key={link.href}
                  className="menu-sub"
                  href={link.href}
                  aria-current={ariaFor(link.href)}
                  onClick={() => setMenuOpen(false)}
                >
                  {link.label}
                </a>
              ));
              return [main, ...kids];
            })}
          </nav>
          <div className="account-list">
            <AccountArea layout="list" />
          </div>
        </div>
      ) : null}
    </header>
  );
}

export function SiteFooter({ config }: { config: SiteConfig }) {
  const t = uiStringsFor(config.language);
  const groups: {
    title?: string;
    name?: string;
    links?: { label: string; href: string }[];
    items?: { label: string; href: string }[];
  }[] = (config.footerGroups ?? []) as {
    title?: string;
    name?: string;
    links?: { label: string; href: string }[];
    items?: { label: string; href: string }[];
  }[];
  return (
    <footer className="site-footer">
      <div className="wrap">
        <div className="footer-grid">
          {groups.map((group, i) => {
            const title = group.title ?? group.name ?? "";
            const links = group.links ?? group.items ?? [];
            return (
              <nav className="footer-group" key={`${title}-${i}`} aria-label={title}>
                <h2>{title}</h2>
                <ul>
                  {links.map((link) => (
                    <li key={link.href}>
                      <a href={link.href}>{link.label}</a>
                    </li>
                  ))}
                </ul>
              </nav>
            );
          })}
        </div>
        <p className="footer-mail">
          {t.contactEmailLabel}:{" "}
          <a href={`mailto:${t.contactEmailValue}`}>{t.contactEmailValue}</a>
        </p>
        {config.footerNote ? <p className="footer-note">{config.footerNote}</p> : null}
        <p className="footer-rights">{formatMessage(t.rightsLine, { year: String(new Date().getFullYear()) })}</p>
      </div>
    </footer>
  );
}
