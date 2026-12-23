"use client";

import { useEffect, useState } from "react";

import { AccountArea } from "@/components/AccountArea";
import { SiteEvents } from "@/components/SiteEvents";
import { uiStringsFor, formatMessage } from "@/lib/ui-strings";
import type { SiteConfig } from "@/lib/site-config";

type FooterGroup = {
  title?: string;
  name?: string;
  links?: { label: string; href: string }[];
  items?: { label: string; href: string }[];
};

export function SiteHeader({ config, path = "/" }: { config: SiteConfig; path?: string }) {
  const t = uiStringsFor(config.language);
  const [menuOpen, setMenuOpen] = useState(false);
  const logoSrc =
    typeof config.brandLogo === "string" && config.brandLogo ? config.brandLogo : "/brand/logo.svg";

  // Escape closes the phone menu, so a keyboard visitor is never trapped in it.
  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [menuOpen]);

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
          {config.nav.map((item) => (
            <a
              key={item.href}
              href={item.href}
              aria-current={item.href === path ? "page" : undefined}
              className={item.href === "/" ? "nav-home" : undefined}
            >
              {item.label}
            </a>
          ))}
        </nav>
        <div className="header-end">
          <AccountArea pricingHref="/pricing/" />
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
                aria-current={item.href === path ? "page" : undefined}
                onClick={() => setMenuOpen(false)}
              >
                {item.label}
              </a>
            ))}
          </nav>
          <AccountArea layout="list" pricingHref="/pricing/" />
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
