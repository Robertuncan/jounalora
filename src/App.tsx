import React, { Component, useCallback, useEffect, useState } from 'react';
import type { OwnerPublic, PublicBootstrap } from './types';
import { authApi, getAuthToken, publicApi, setAuthToken } from './lib/api';
import { updateDocumentSeo } from './lib/utils';
import { PublicLayout } from './components/public/PublicLayout';
import { HomePage } from './components/public/HomePage';
import { ArticleDetailPage } from './components/public/ArticleDetailPage';
import { ArchivePage } from './components/public/ArchivePage';
import { AboutPage, ContactPage, LegalPage } from './components/public/StaticPages';
import { CustomPageView } from './components/public/CustomPageView';
import { AdminAuthGate } from './components/admin/AdminAuthGate';
import { AdminDashboard } from './components/admin/AdminDashboard';

class AppErrorBoundary extends Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error?.message || 'Unexpected error occurred.' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#F8F7F4] px-6 text-center">
          <div className="max-w-md space-y-4">
            <h1 className="font-serif text-3xl font-semibold text-[#171614]">Something went wrong</h1>
            <p className="text-sm text-[#57534E]">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 text-sm font-semibold text-white bg-[#171614] rounded-sm cursor-pointer"
            >
              Reload Page
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function getLocationPath(): string {
  return window.location.pathname || '/';
}

function getSearchQuery(): string {
  const params = new URLSearchParams(window.location.search);
  return params.get('q') || '';
}

function JournalApp() {
  const [pathname, setPathname] = useState<string>(getLocationPath);
  const [bootstrap, setBootstrap] = useState<PublicBootstrap | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [authChecked, setAuthChecked] = useState(false);
  const [setupRequired, setSetupRequired] = useState(false);
  const [owner, setOwner] = useState<OwnerPublic | null>(null);

  const loadBootstrap = useCallback(async () => {
    try {
      const data = await publicApi.bootstrap();
      setBootstrap(data);
      setLoadError(null);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to connect to publication server.');
    }
  }, []);

  const checkAdminAuth = useCallback(async () => {
    try {
      const status = await authApi.status();
      setSetupRequired(status.setupRequired);
      if (getAuthToken()) {
        try {
          const me = await authApi.me();
          setOwner(me.owner);
        } catch {
          setAuthToken(null);
          setOwner(null);
        }
      }
    } catch {
      // ignore transiently
    } finally {
      setAuthChecked(true);
    }
  }, []);

  useEffect(() => {
    loadBootstrap();
    checkAdminAuth();
  }, [loadBootstrap, checkAdminAuth]);

  useEffect(() => {
    const onPopState = () => {
      setPathname(getLocationPath());
      window.scrollTo({ top: 0 });
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback(
    (path: string) => {
      const normalized = path.startsWith('/') ? path : `/${path}`;
      if (window.location.pathname + window.location.search !== normalized) {
        window.history.pushState({}, '', normalized);
      }
      const cleanPath = normalized.split('?')[0] || '/';
      setPathname(cleanPath);
      window.scrollTo({ top: 0 });
      if (cleanPath === '/admin' || cleanPath.startsWith('/admin/')) {
        checkAdminAuth();
      }
    },
    [checkAdminAuth]
  );

  useEffect(() => {
    if (!bootstrap) return;
    const { settings, seo, categories, tags } = bootstrap;
    const siteName = settings.siteName || 'JOURNALORA';

    if (pathname.startsWith('/admin')) {
      updateDocumentSeo({ title: `wp-admin — ${siteName}` });
    } else if (pathname === '/') {
      updateDocumentSeo({
        title: seo.defaultMetaTitle || `${siteName} — ${settings.tagline}`,
        description: seo.defaultMetaDescription || settings.siteDescription,
        ogImage: seo.ogDefaultImage || undefined,
      });
    } else if (pathname === '/categories') {
      updateDocumentSeo({ title: `Categories — ${siteName}`, description: `Browse every article category on ${siteName}.` });
    } else if (pathname.startsWith('/category/')) {
      const slug = decodeURIComponent(pathname.replace(/^\/category\//, '').split('/')[0] || '');
      const cat = categories.find((c) => c.slug === slug);
      updateDocumentSeo({ title: `${cat ? cat.name : 'Category'} — ${siteName}`, description: cat?.description || settings.siteDescription });
    } else if (pathname.startsWith('/tag/')) {
      const slug = decodeURIComponent(pathname.replace(/^\/tag\//, '').split('/')[0] || '');
      const tag = tags.find((t) => t.slug === slug);
      updateDocumentSeo({ title: `${tag ? tag.name : 'Topic'} — ${siteName}`, description: settings.siteDescription });
    } else if (pathname === '/search') {
      updateDocumentSeo({ title: `Search — ${siteName}`, description: settings.siteDescription });
    } else if (pathname === '/about') {
      updateDocumentSeo({ title: `About Us — ${siteName}`, description: settings.aboutHeading });
    } else if (pathname === '/contact') {
      updateDocumentSeo({ title: `Contact Us — ${siteName}`, description: `Reach the editorial desk at ${siteName}.` });
    } else if (pathname === '/privacy-policy') {
      updateDocumentSeo({ title: `Privacy Policy — ${siteName}` });
    } else if (pathname === '/terms') {
      updateDocumentSeo({ title: `Terms & Conditions — ${siteName}` });
    }
  }, [pathname, bootstrap]);

  if (loadError) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8F7F4] px-6 text-center">
        <div className="max-w-md space-y-4">
          <h1 className="font-serif text-3xl font-semibold text-[#171614]">Connection Error</h1>
          <p className="text-sm text-[#57534E]">{loadError}</p>
          <button type="button" onClick={loadBootstrap} className="px-5 py-2.5 text-sm font-semibold text-white bg-[#171614] hover:bg-[#1E3A8A] rounded-sm cursor-pointer">
            Try Again
          </button>
        </div>
      </div>
    );
  }

  if (!bootstrap) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-white">
        <span className="font-serif text-2xl tracking-tight text-[#171614] animate-pulse">JOURNALORA</span>
      </div>
    );
  }

  if (pathname === '/admin' || pathname.startsWith('/admin/')) {
    if (!authChecked) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#f0f0f1] text-xs text-[#50575e]">
          Verifying administrator session...
        </div>
      );
    }

    if (!owner) {
      return (
        <AdminAuthGate
          siteName={bootstrap.settings.siteName}
          setupRequired={setupRequired}
          onAuthenticated={(loggedOwner) => {
            setOwner(loggedOwner);
            setSetupRequired(false);
          }}
          onBackToSite={() => navigate('/')}
        />
      );
    }

    return (
      <AdminDashboard
        owner={owner}
        settings={bootstrap.settings}
        plugins={bootstrap.plugins}
        onOwnerUpdated={(updated) => setOwner(updated)}
        onPublicDataChanged={loadBootstrap}
        onLogout={() => {
          setOwner(null);
          navigate('/admin');
        }}
        onNavigatePublic={(path) => navigate(path)}
      />
    );
  }

  let content: React.ReactNode;

  if (pathname === '/') {
    content = <HomePage data={bootstrap} onNavigate={navigate} />;
  } else if (pathname === '/categories') {
    content = <ArchivePage mode="categories" categories={bootstrap.categories} tags={bootstrap.tags} onNavigate={navigate} />;
  } else if (pathname.startsWith('/category/')) {
    const slug = decodeURIComponent(pathname.replace(/^\/category\//, '').split('/')[0] || '');
    content = <ArchivePage mode="category" slug={slug} categories={bootstrap.categories} tags={bootstrap.tags} onNavigate={navigate} />;
  } else if (pathname.startsWith('/tag/')) {
    const slug = decodeURIComponent(pathname.replace(/^\/tag\//, '').split('/')[0] || '');
    content = <ArchivePage mode="tag" slug={slug} categories={bootstrap.categories} tags={bootstrap.tags} onNavigate={navigate} />;
  } else if (pathname === '/search') {
    content = <ArchivePage mode="search" initialQuery={getSearchQuery()} categories={bootstrap.categories} tags={bootstrap.tags} onNavigate={navigate} />;
  } else if (pathname.startsWith('/article/')) {
    const slug = decodeURIComponent(pathname.replace(/^\/article\//, '').split('/')[0] || '');
    content = (
      <ArticleDetailPage
        slug={slug}
        settings={bootstrap.settings}
        plugins={bootstrap.plugins}
        onNavigate={navigate}
      />
    );
  } else if (pathname.startsWith('/page/')) {
    const slug = decodeURIComponent(pathname.replace(/^\/page\//, '').split('/')[0] || '');
    content = <CustomPageView slug={slug} siteName={bootstrap.settings.siteName} onNavigate={navigate} />;
  } else if (pathname === '/about') {
    const aboutPage = bootstrap.pages.find((p) => p.systemKey === 'about' || p.slug === 'about');
    content = <AboutPage settings={bootstrap.settings} contentHtml={aboutPage?.contentHtml} />;
  } else if (pathname === '/contact') {
    const contactPage = bootstrap.pages.find((p) => p.systemKey === 'contact' || p.slug === 'contact');
    content = <ContactPage settings={bootstrap.settings} contentHtml={contactPage?.contentHtml} />;
  } else if (pathname === '/privacy-policy') {
    const privacyPage = bootstrap.pages.find((p) => p.systemKey === 'privacy-policy' || p.slug === 'privacy-policy');
    content = <LegalPage kicker="Legal" title="Privacy Policy" body={bootstrap.settings.privacyPolicyBody} contentHtml={privacyPage?.contentHtml} />;
  } else if (pathname === '/terms') {
    const termsPage = bootstrap.pages.find((p) => p.systemKey === 'terms' || p.slug === 'terms');
    content = <LegalPage kicker="Legal" title="Terms & Conditions" body={bootstrap.settings.termsBody} contentHtml={termsPage?.contentHtml} />;
  } else {
    content = (
      <div className="max-w-[720px] mx-auto px-5 py-24 text-center space-y-5">
        <p className="font-mono text-xs uppercase tracking-widest text-[#78716C]">404</p>
        <h1 className="font-serif text-4xl font-semibold text-[#171614]">Page Not Found</h1>
        <p className="text-sm text-[#57534E]">The page you requested does not exist on {bootstrap.settings.siteName}.</p>
        <button type="button" onClick={() => navigate('/')} className="px-5 py-2.5 text-sm font-semibold text-white bg-[#171614] hover:bg-[#1E3A8A] rounded-sm cursor-pointer">
          Return Home
        </button>
      </div>
    );
  }

  return (
    <PublicLayout
      settings={bootstrap.settings}
      appearance={bootstrap.appearance}
      categories={bootstrap.categories}
      pages={bootstrap.pages}
      currentPath={pathname}
      onNavigate={navigate}
    >
      {content}
    </PublicLayout>
  );
}

export default function App() {
  return (
    <AppErrorBoundary>
      <JournalApp />
    </AppErrorBoundary>
  );
}
