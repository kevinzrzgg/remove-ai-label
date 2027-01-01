"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";

import { BuyClick } from "@/components/BuyClick";
import { SiteEvents } from "@/components/SiteEvents";
import { AccountArea } from "@/components/AccountArea";
import { uiStringsFor, formatMessage } from "@/lib/ui-strings";
import type { SiteConfig } from "@/lib/site-config";

type FooterGroup = {
  title?: string;
  name?: string;
  links?: { label: string; href: string }[];
  items?: { label: string; href: string }[];
};

/** A static export serves /pricing/ and /pricing/ interchangeably; the nav
 * highlights by the path without its trailing slash (root stays "/"). */
function normalizePath(path: string | null | undefined): string {
  const p = path || "/";
  return p !== "/" && p.endsWith("/") ? p.slice(0, -1) : p;
}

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
  const [moreOpen, setMoreOpen] = useState(false);
  const navMore = (config.navMore ?? []) as { label: string; href: string }[];
  const logoSrc =
    typeof config.brandLogo === "string" && config.brandLogo ? config.brandLogo : "/brand/logo.svg";

  // Escape closes any open menu, so a keyboard visitor is never trapped in one.
  useEffect(() => {
    if (!menuOpen && !moreOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMenuOpen(false);
        setMoreOpen(false);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [menuOpen, moreOpen]);

  return (
    <header className="site-header">
      <BuyClick />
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
          {config.nav.map((item) => (
            <a
              key={item.href}
              href={item.href}
              aria-current={normalizePath(item.href) === current ? "page" : undefined}
              className={item.href === "/" ? "nav-home" : undefined}
            >
              {item.label}
            </a>
          ))}
          {navMore.length ? (
            <div className="nav-more">
              <button
                type="button"
                className="nav-more-btn"
                aria-expanded={moreOpen}
                aria-haspopup="true"
                onClick={() => setMoreOpen((open) => !open)}
              >
                {t.navMoreLabel}
                <span aria-hidden="true" className="nav-caret" />
              </button>
              {moreOpen ? (
                <div className="nav-more-menu">
                  {navMore.map((item) => (
                    <a
                      key={item.href}
                      href={item.href}
                      aria-current={normalizePath(item.href) === current ? "page" : undefined}
                      onClick={() => setMoreOpen(false)}
                    >
                      {item.label}
                    </a>
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}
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
            {config.nav.map((item) => (
              <a
                key={item.href}
                href={item.href}
                aria-current={normalizePath(item.href) === current ? "page" : undefined}
                onClick={() => setMenuOpen(false)}
              >
                {item.label}
              </a>
            ))}
            {navMore.map((item) => (
              <a
                key={item.href}
                href={item.href}
                aria-current={normalizePath(item.href) === current ? "page" : undefined}
                onClick={() => setMenuOpen(false)}
              >
                {item.label}
              </a>
            ))}
          </nav>
        </div>
      ) : null}
    </header>
  );
}

export function SiteFooter({ config }: { config: SiteConfig }) {
  const t = uiStringsFor(config.language);
  const groups = (config.footerGroups ?? []) as FooterGroup[];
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
        <p className="footer-contact">
          {t.contactEmailLabel}:{" "}
          <a href={`mailto:${t.contactEmailValue}`}>{t.contactEmailValue}</a>
        </p>
        {config.footerNote ? <p className="footer-note">{config.footerNote}</p> : null}
        <p className="footer-rights">{formatMessage(t.rightsLine, { year: String(new Date().getFullYear()) })}</p>
      </div>
    </footer>
  );
}
