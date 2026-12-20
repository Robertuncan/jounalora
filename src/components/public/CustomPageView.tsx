import { useEffect, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import type { SitePage } from '../../types';
import { publicApi } from '../../lib/api';
import { sanitizeArticleHtml } from '../../lib/sanitize';
import { updateDocumentSeo } from '../../lib/utils';

interface CustomPageViewProps {
  slug: string;
  siteName: string;
  onNavigate: (path: string) => void;
}

export function CustomPageView({ slug, siteName, onNavigate }: CustomPageViewProps) {
  const [page, setPage] = useState<SitePage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    publicApi
      .getPage(slug)
      .then((res) => {
        if (cancelled) return;
        setPage(res.page);
        updateDocumentSeo({
          title: res.page.seoTitle || `${res.page.title} — ${siteName}`,
          description: res.page.metaDescription || res.page.excerpt,
          canonical: `${window.location.origin}/page/${encodeURIComponent(res.page.slug)}`,
        });
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Page not found.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [slug, siteName]);

  if (loading) {
    return (
      <div className="max-w-[760px] mx-auto px-5 py-20 space-y-5 animate-pulse">
        <div className="h-10 w-2/3 bg-[#F2EFE9]" />
        <div className="h-4 w-full bg-[#F2EFE9]" />
        <div className="h-4 w-5/6 bg-[#F2EFE9]" />
      </div>
    );
  }

  if (error || !page) {
    return (
      <div className="max-w-[720px] mx-auto px-5 py-24 text-center space-y-5">
        <h1 className="font-serif text-3xl font-semibold text-[#171614]">Page Not Found</h1>
        <p className="text-sm text-[#57534E]">{error || 'This page does not exist or is currently a draft.'}</p>
        <button
          type="button"
          onClick={() => onNavigate('/')}
          className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#171614] rounded-sm cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Return Home
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-[780px] mx-auto px-5 sm:px-8 py-14 sm:py-20 space-y-8">
      <div className="border-b border-[#E6E2DC] pb-6 space-y-2">
        <p className="text-xs font-semibold tracking-widest uppercase text-[#1E3A8A]">Page</p>
        <h1 className="font-serif text-4xl font-semibold text-[#171614]">{page.title}</h1>
        {page.excerpt && <p className="text-base text-[#57534E]">{page.excerpt}</p>}
      </div>
      <div
        className="editorial-prose"
        dangerouslySetInnerHTML={{ __html: sanitizeArticleHtml(page.contentHtml) }}
      />
    </div>
  );
}
