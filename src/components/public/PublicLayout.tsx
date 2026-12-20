import React, { useState } from 'react';
import { Menu, X } from 'lucide-react';
import type { Category, SiteSettings } from '../../types';
import { safeExternalHref } from '../../lib/sanitize';

interface PublicLayoutProps {
  settings: SiteSettings;
  categories: Category[];
  currentPath: string;
  onNavigate: (path: string) => void;
  children: React.ReactNode;
}

const NAV_ITEMS = [
  { label: 'Home', path: '/' },
  { label: 'Categories', path: '/categories' },
  { label: 'About', path: '/about' },
  { label: 'Contact', path: '/contact' },
  { label: 'Search', path: '/search' },
];

export function PublicLayout({
  settings,
  categories,
  currentPath,
  onNavigate,
  children,
}: PublicLayoutProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleLink = (e: React.MouseEvent, path: string) => {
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

  return (
    <div className="min-h-screen flex flex-col bg-white text-[#171614]">
      {/* Strictly 3-zone top bar contract */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-sm border-b border-[#E6E2DC]">
        <div className="max-w-[1200px] mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single text wordmark */}
          <a
            href="/"
            onClick={(e) => handleLink(e, '/')}
            className="font-serif text-xl sm:text-2xl font-bold tracking-tight text-[#171614] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E3A8A]"
          >
            {settings.siteName || 'JOURNALORA'}
          </a>

          {/* Zone 2: 5 concise single-line text nav links */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#57534E]" aria-label="Primary navigation">
            {NAV_ITEMS.map((item) => {
              const active = isNavActive(item.path);
              return (
                <a
                  key={item.path}
                  href={item.path}
                  onClick={(e) => handleLink(e, item.path)}
                  className={`whitespace-nowrap shrink-0 py-1 transition-colors border-b ${
                    active
                      ? 'text-[#171614] border-[#1E3A8A]'
                      : 'border-transparent hover:text-[#171614] hover:border-[#D6D3D1]'
                  }`}
                >
                  {item.label}
                </a>
              );
            })}
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="flex items-center gap-3 shrink-0">
            <a
              href="/admin"
              onClick={(e) => handleLink(e, '/admin')}
              className="hidden sm:inline-flex items-center justify-center px-4 py-2 text-xs font-semibold text-white bg-[#171614] hover:bg-[#1E3A8A] transition-colors whitespace-nowrap shrink-0 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E3A8A] focus-visible:ring-offset-2"
            >
              Admin
            </a>
            <button
              type="button"
              onClick={() => setMobileOpen((prev) => !prev)}
              aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileOpen}
              className="md:hidden p-2 -mr-2 text-[#171614] hover:text-[#1E3A8A] transition-colors min-w-[44px] min-h-[44px] flex items-center justify-center"
            >
              {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile menu drawer */}
        {mobileOpen && (
          <div className="md:hidden bg-white border-b border-[#E6E2DC] px-5 py-4 space-y-1">
            {NAV_ITEMS.map((item) => (
              <a
                key={item.path}
                href={item.path}
                onClick={(e) => handleLink(e, item.path)}
                className={`block py-2.5 text-base border-b border-[#F2EFE9] ${
                  isNavActive(item.path) ? 'font-semibold text-[#1E3A8A]' : 'text-[#171614]'
                }`}
              >
                {item.label}
              </a>
            ))}
            <a
              href="/admin"
              onClick={(e) => handleLink(e, '/admin')}
              className="block py-3 text-base font-semibold text-[#1E3A8A]"
            >
              Admin Dashboard
            </a>
          </div>
        )}
      </header>

      <main className="flex-1">{children}</main>

      <footer className="bg-[#F8F7F4] border-t border-[#E6E2DC] mt-16">
        <div className="max-w-[1200px] mx-auto px-5 sm:px-8 py-14 grid grid-cols-1 md:grid-cols-12 gap-10">
          <div className="md:col-span-5 space-y-4">
            <a
              href="/"
              onClick={(e) => handleLink(e, '/')}
              className="font-serif text-2xl font-bold tracking-tight text-[#171614] inline-block"
            >
              {settings.siteName || 'JOURNALORA'}
            </a>
            <p className="text-sm leading-relaxed text-[#57534E] max-w-sm">
              {settings.siteDescription}
            </p>
            {settings.location && (
              <p className="text-xs text-[#78716C]">{settings.location}</p>
            )}
            {socialLinks.length > 0 && (
              <div className="flex flex-wrap items-center gap-4 pt-2 text-xs text-[#57534E]">
                {socialLinks.map((social) => (
                  <a
                    key={social.label}
                    href={social.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:text-[#1E3A8A] underline underline-offset-4"
                  >
                    {social.label}
                  </a>
                ))}
              </div>
            )}
          </div>

          <div className="md:col-span-4">
            <h3 className="text-xs font-semibold tracking-wider uppercase text-[#171614] mb-4">
              Sections
            </h3>
            <ul className="grid grid-cols-2 gap-y-2.5 gap-x-4 text-sm text-[#57534E]">
              {categories.slice(0, 10).map((cat) => (
                <li key={cat.id}>
                  <a
                    href={`/category/${encodeURIComponent(cat.slug)}`}
                    onClick={(e) => handleLink(e, `/category/${encodeURIComponent(cat.slug)}`)}
                    className="hover:text-[#1E3A8A] transition-colors"
                  >
                    {cat.name}
                  </a>
                </li>
              ))}
            </ul>
          </div>

          <div className="md:col-span-3">
            <h3 className="text-xs font-semibold tracking-wider uppercase text-[#171614] mb-4">
              Publication
            </h3>
            <ul className="space-y-2.5 text-sm text-[#57534E]">
              <li>
                <a href="/about" onClick={(e) => handleLink(e, '/about')} className="hover:text-[#1E3A8A] transition-colors">
                  About Us
                </a>
              </li>
              <li>
                <a href="/contact" onClick={(e) => handleLink(e, '/contact')} className="hover:text-[#1E3A8A] transition-colors">
                  Contact Us
                </a>
              </li>
              <li>
                <a href="/privacy-policy" onClick={(e) => handleLink(e, '/privacy-policy')} className="hover:text-[#1E3A8A] transition-colors">
                  Privacy Policy
                </a>
              </li>
              <li>
                <a href="/terms" onClick={(e) => handleLink(e, '/terms')} className="hover:text-[#1E3A8A] transition-colors">
                  Terms &amp; Conditions
                </a>
              </li>
              <li>
                <a href="/sitemap.xml" target="_blank" rel="noopener noreferrer" className="hover:text-[#1E3A8A] transition-colors">
                  XML Sitemap
                </a>
              </li>
              <li>
                <a href="/admin" onClick={(e) => handleLink(e, '/admin')} className="hover:text-[#1E3A8A] transition-colors">
                  Admin Desk
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="border-t border-[#E6E2DC]">
          <div className="max-w-[1200px] mx-auto px-5 sm:px-8 py-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs text-[#78716C]">
            <span>© {new Date().getFullYear()} {settings.siteName || 'JOURNALORA'}. {settings.footerText}</span>
            <span>{settings.contactEmail}</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
