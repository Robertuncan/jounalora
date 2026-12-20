import React, { useState } from 'react';
import { Menu, X } from 'lucide-react';
import type { AppearanceSettings, Category, SitePage, SiteSettings } from '../../types';
import { safeExternalHref } from '../../lib/sanitize';

interface PublicLayoutProps {
  settings: SiteSettings;
  appearance: AppearanceSettings;
  categories: Category[];
  pages: SitePage[];
  currentPath: string;
  onNavigate: (path: string) => void;
  children: React.ReactNode;
}

const THEME_CLASSES: Record<AppearanceSettings['themeId'], { bg: string; footer: string; border: string }> = {
  broadsheet: { bg: 'bg-white text-[#171614]', footer: 'bg-[#F8F7F4]', border: 'border-[#E6E2DC]' },
  archival: { bg: 'bg-[#F7F4EE] text-[#1C1917]', footer: 'bg-[#EEE9E0]', border: 'border-[#DCD4C8]' },
  'modern-ink': { bg: 'bg-[#FAFAFA] text-[#0A0A0A]', footer: 'bg-[#F1F1F1]', border: 'border-[#E2E2E2]' },
};

export function PublicLayout({
  settings,
  appearance,
  categories,
  pages,
  currentPath,
  onNavigate,
  children,
}: PublicLayoutProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const theme = THEME_CLASSES[appearance.themeId] || THEME_CLASSES.broadsheet;

  const handleLink = (e: React.MouseEvent, path: string, isExternal?: boolean) => {
    if (isExternal || /^https?:\/\//i.test(path)) {
      return;
    }
    e.preventDefault();
    setMobileOpen(false);
    onNavigate(path);
  };

  const isNavActive = (path: string) => {
    if (path === '/') return currentPath === '/';
    if (path === '/categories') return currentPath === '/categories' || currentPath.startsWith('/category/');
    return currentPath === path || currentPath.startsWith(path + '/');
  };

  const socialLinks = [
    { label: 'X / Twitter', href: safeExternalHref(settings.socialTwitter) },
    { label: 'Facebook', href: safeExternalHref(settings.socialFacebook) },
    { label: 'LinkedIn', href: safeExternalHref(settings.socialLinkedIn) },
    { label: 'Instagram', href: safeExternalHref(settings.socialInstagram) },
  ].filter((item) => Boolean(item.href));

  const customPages = pages.filter((p) => !p.isSystem && p.status === 'published');

  return (
    <div
      className={`min-h-screen flex flex-col ${theme.bg}`}
      style={{ ['--journal-accent' as string]: appearance.accentColor || '#1E3A8A' }}
    >
      <header className={`sticky top-0 z-40 backdrop-blur-sm border-b ${theme.border} ${appearance.themeId === 'archival' ? 'bg-[#F7F4EE]/95' : 'bg-white/95'}`}>
        <div className="max-w-[1200px] mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-8">
          <a
            href="/"
            onClick={(e) => handleLink(e, '/')}
            className="font-serif text-xl sm:text-2xl font-bold tracking-tight whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E3A8A]"
          >
            {settings.siteName || 'JOURNALORA'}
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#57534E]" aria-label="Primary navigation">
            {appearance.menuItems.slice(0, 6).map((item) => {
              const active = isNavActive(item.path);
              const external = item.isExternal || /^https?:\/\//i.test(item.path);
              return (
                <a
                  key={item.id}
                  href={item.path}
                  target={external ? '_blank' : undefined}
                  rel={external ? 'noopener noreferrer' : undefined}
                  onClick={(e) => handleLink(e, item.path, external)}
                  className={`whitespace-nowrap shrink-0 py-1 transition-colors border-b ${
                    active
                      ? 'text-[#171614] border-[var(--journal-accent)]'
                      : 'border-transparent hover:text-[#171614] hover:border-[#D6D3D1]'
                  }`}
                >
                  {item.label}
                </a>
              );
            })}
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <a
              href="/admin"
              onClick={(e) => handleLink(e, '/admin')}
              className="hidden sm:inline-flex items-center justify-center px-4 py-2 text-xs font-semibold text-white bg-[#171614] hover:bg-[var(--journal-accent)] transition-colors whitespace-nowrap shrink-0 rounded-sm"
            >
              Admin
            </a>
            <button
              type="button"
              onClick={() => setMobileOpen((prev) => !prev)}
              aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileOpen}
              className="md:hidden p-2 -mr-2 text-[#171614] min-w-[44px] min-h-[44px] flex items-center justify-center"
            >
              {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {mobileOpen && (
          <div className={`md:hidden border-b ${theme.border} bg-white px-5 py-4 space-y-1`}>
            {appearance.menuItems.map((item) => (
              <a
                key={item.id}
                href={item.path}
                onClick={(e) => handleLink(e, item.path, item.isExternal)}
                className={`block py-2.5 text-base border-b border-[#F2EFE9] ${
                  isNavActive(item.path) ? 'font-semibold text-[var(--journal-accent)]' : 'text-[#171614]'
                }`}
              >
                {item.label}
              </a>
            ))}
            <a
              href="/admin"
              onClick={(e) => handleLink(e, '/admin')}
              className="block py-3 text-base font-semibold text-[var(--journal-accent)]"
            >
              Admin Dashboard
            </a>
          </div>
        )}
      </header>

      <main className="flex-1">{children}</main>

      <footer className={`${theme.footer} border-t ${theme.border} mt-16`}>
        <div className="max-w-[1200px] mx-auto px-5 sm:px-8 py-14 grid grid-cols-1 md:grid-cols-12 gap-10">
          <div className="md:col-span-5 space-y-4">
            <a href="/" onClick={(e) => handleLink(e, '/')} className="font-serif text-2xl font-bold tracking-tight inline-block">
              {settings.siteName || 'JOURNALORA'}
            </a>
            <p className="text-sm leading-relaxed text-[#57534E] max-w-sm">{settings.siteDescription}</p>
            {settings.location && <p className="text-xs text-[#78716C]">{settings.location}</p>}
            {socialLinks.length > 0 && (
              <div className="flex flex-wrap items-center gap-4 pt-2 text-xs text-[#57534E]">
                {socialLinks.map((social) => (
                  <a
                    key={social.label}
                    href={social.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:text-[var(--journal-accent)] underline underline-offset-4"
                  >
                    {social.label}
                  </a>
                ))}
              </div>
            )}
          </div>

          <div className="md:col-span-4">
            <h3 className="text-xs font-semibold tracking-wider uppercase mb-4">Sections</h3>
            <ul className="grid grid-cols-2 gap-y-2.5 gap-x-4 text-sm text-[#57534E]">
              {categories.slice(0, 10).map((cat) => (
                <li key={cat.id}>
                  <a
                    href={`/category/${encodeURIComponent(cat.slug)}`}
                    onClick={(e) => handleLink(e, `/category/${encodeURIComponent(cat.slug)}`)}
                    className="hover:text-[var(--journal-accent)] transition-colors"
                  >
                    {cat.name}
                  </a>
                </li>
              ))}
            </ul>
          </div>

          <div className="md:col-span-3">
            <h3 className="text-xs font-semibold tracking-wider uppercase mb-4">Publication</h3>
            <ul className="space-y-2.5 text-sm text-[#57534E]">
              <li><a href="/about" onClick={(e) => handleLink(e, '/about')} className="hover:text-[var(--journal-accent)]">About Us</a></li>
              <li><a href="/contact" onClick={(e) => handleLink(e, '/contact')} className="hover:text-[var(--journal-accent)]">Contact Us</a></li>
              <li><a href="/privacy-policy" onClick={(e) => handleLink(e, '/privacy-policy')} className="hover:text-[var(--journal-accent)]">Privacy Policy</a></li>
              <li><a href="/terms" onClick={(e) => handleLink(e, '/terms')} className="hover:text-[var(--journal-accent)]">Terms &amp; Conditions</a></li>
              {customPages.slice(0, 4).map((p) => (
                <li key={p.id}>
                  <a
                    href={`/page/${encodeURIComponent(p.slug)}`}
                    onClick={(e) => handleLink(e, `/page/${encodeURIComponent(p.slug)}`)}
                    className="hover:text-[var(--journal-accent)]"
                  >
                    {p.title}
                  </a>
                </li>
              ))}
              <li><a href="/sitemap.xml" target="_blank" rel="noopener noreferrer" className="hover:text-[var(--journal-accent)]">XML Sitemap</a></li>
              <li><a href="/admin" onClick={(e) => handleLink(e, '/admin')} className="hover:text-[var(--journal-accent)]">Admin Desk</a></li>
            </ul>
          </div>
        </div>

        <div className={`border-t ${theme.border}`}>
          <div className="max-w-[1200px] mx-auto px-5 sm:px-8 py-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs text-[#78716C]">
            <span>© {new Date().getFullYear()} {settings.siteName || 'JOURNALORA'}. {settings.footerText}</span>
            <span>{settings.contactEmail}</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
