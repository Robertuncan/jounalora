import React, { useEffect, useState } from 'react';
import { ArrowLeft, Check, Copy, Mail, Share2 } from 'lucide-react';
import type { Article, ArticleComment, PluginSettings, SiteSettings } from '../../types';
import { publicApi } from '../../lib/api';
import { sanitizeArticleHtml } from '../../lib/sanitize';
import { formatDate, updateDocumentSeo } from '../../lib/utils';
import { SafeImage } from '../common/SafeImage';
import { ArticleCard } from './ArticleCard';
import { NewsletterSection } from './NewsletterSection';

interface ArticleDetailPageProps {
  slug: string;
  settings: SiteSettings;
  plugins?: PluginSettings;
  onNavigate: (path: string) => void;
  previewArticle?: Article;
  onClosePreview?: () => void;
}

export function ArticleDetailPage({
  slug,
  settings,
  plugins,
  onNavigate,
  previewArticle,
  onClosePreview,
}: ArticleDetailPageProps) {
  const [article, setArticle] = useState<Article | null>(previewArticle || null);
  const [related, setRelated] = useState<Article[]>([]);
  const [comments, setComments] = useState<Array<Omit<ArticleComment, 'authorEmail'>>>([]);
  const [loading, setLoading] = useState(!previewArticle);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [copied, setCopied] = useState(false);

  // Comment form
  const [cName, setCName] = useState('');
  const [cEmail, setCEmail] = useState('');
  const [cBody, setCBody] = useState('');
  const [cSubmitting, setCSubmitting] = useState(false);
  const [cFeedback, setCFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const showProgress = plugins?.enableReadingProgress ?? true;
  const showViews = plugins?.enableViewCounter ?? true;
  const showShare = plugins?.enableSocialSharing ?? true;
  const showComments = plugins?.enableComments ?? true;
  const showNewsletter = plugins?.enableNewsletter ?? true;

  useEffect(() => {
    if (previewArticle) {
      setArticle(previewArticle);
      setLoading(false);
      setError(null);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);
    publicApi
      .getArticle(slug, true)
      .then((res) => {
        if (cancelled) return;
        setArticle(res.article);
        setRelated(res.relatedArticles);
        setComments(res.comments || []);
        updateDocumentSeo({
          title: res.article.seoTitle || `${res.article.title} — ${settings.siteName}`,
          description: res.article.metaDescription || res.article.excerpt,
          ogType: 'article',
          ogImage: res.article.featuredImage || undefined,
          canonical: `${window.location.origin}/article/${encodeURIComponent(res.article.slug)}`,
        });
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : 'Article not found.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [slug, previewArticle, settings.siteName]);

  useEffect(() => {
    if (!showProgress) return;
    const onScroll = () => {
      const scrollTop = window.scrollY;
      const docHeight = document.documentElement.scrollHeight - window.innerHeight;
      setProgress(docHeight > 0 ? Math.min(100, Math.max(0, (scrollTop / docHeight) * 100)) : 0);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [showProgress]);

  const handleCommentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!article) return;
    setCSubmitting(true);
    setCFeedback(null);
    try {
      const res = await publicApi.postComment(article.slug, {
        authorName: cName.trim(),
        authorEmail: cEmail.trim(),
        content: cBody.trim(),
      });
      setCFeedback({ type: 'success', text: res.message });
      setCName('');
      setCEmail('');
      setCBody('');
      // Refresh approved comments if auto-approve is active
      const fresh = await publicApi.getArticle(article.slug, false);
      setComments(fresh.comments || []);
    } catch (err) {
      setCFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Could not post comment.' });
    } finally {
      setCSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-[760px] mx-auto px-5 py-20 space-y-6 animate-pulse">
        <div className="h-4 w-40 bg-[#F2EFE9]" />
        <div className="h-12 w-full bg-[#F2EFE9]" />
        <div className="h-6 w-2/3 bg-[#F2EFE9]" />
        <div className="aspect-[16/9] w-full bg-[#F2EFE9]" />
      </div>
    );
  }

  if (error || !article) {
    return (
      <div className="max-w-[720px] mx-auto px-5 py-24 text-center space-y-5">
        <h1 className="font-serif text-3xl font-semibold text-[#171614]">Article Not Found</h1>
        <p className="text-sm text-[#57534E]">
          {error || 'This article may have been unpublished, scheduled for later, or removed.'}
        </p>
        <button
          type="button"
          onClick={() => onNavigate('/')}
          className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#171614] hover:bg-[#1E3A8A] rounded-sm cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Return Home
        </button>
      </div>
    );
  }

  const shareUrl = `${window.location.origin}/article/${encodeURIComponent(article.slug)}`;
  const shareTitle = encodeURIComponent(article.title);
  const encodedUrl = encodeURIComponent(shareUrl);
  const sanitizedContent = sanitizeArticleHtml(article.contentHtml);

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <article className="relative">
      {showProgress && (
        <div className="fixed top-16 left-0 right-0 h-[2px] z-30 bg-transparent pointer-events-none">
          <div className="h-full bg-[#1E3A8A] transition-[width] duration-100" style={{ width: `${progress}%` }} />
        </div>
      )}

      {previewArticle && (
        <div className="bg-[#1d2327] text-white px-5 py-3 flex items-center justify-between gap-4 text-xs">
          <span>
            Preview — Status: <strong className="uppercase">{previewArticle.status}</strong>
            {previewArticle.scheduledFor ? ` (${new Date(previewArticle.scheduledFor).toLocaleString()})` : ''}
          </span>
          {onClosePreview && (
            <button
              type="button"
              onClick={onClosePreview}
              className="px-3 py-1.5 bg-white text-[#171614] font-semibold rounded-sm hover:bg-[#E5E7EB] cursor-pointer"
            >
              Back to Editor
            </button>
          )}
        </div>
      )}

      <header className="max-w-[820px] mx-auto px-5 sm:px-8 pt-10 sm:pt-14 pb-8">
        <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2 text-xs text-[#78716C] mb-6">
          <a href="/" onClick={(e) => { e.preventDefault(); onNavigate('/'); }} className="hover:text-[#1E3A8A]">
            Home
          </a>
          <span aria-hidden="true">/</span>
          {article.category && (
            <>
              <a
                href={`/category/${encodeURIComponent(article.category.slug)}`}
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate(`/category/${encodeURIComponent(article.category!.slug)}`);
                }}
                className="font-semibold text-[#1E3A8A] hover:underline"
              >
                {article.category.name}
              </a>
              <span aria-hidden="true">/</span>
            </>
          )}
          <span className="truncate max-w-[260px] text-[#57534E]">{article.title}</span>
        </nav>

        <h1 className="font-serif text-3xl sm:text-5xl font-semibold leading-[1.14] tracking-tight text-[#171614] mb-5">
          {article.title}
        </h1>

        {article.excerpt && (
          <p className="text-lg sm:text-xl leading-relaxed text-[#57534E] mb-6">{article.excerpt}</p>
        )}

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-t border-b border-[#E6E2DC] py-4 text-xs text-[#57534E]">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-[#171614]">By {article.authorName}</span>
            <span aria-hidden="true">·</span>
            <span>{formatDate(article.publishedAt || article.createdAt)}</span>
            <span aria-hidden="true">·</span>
            <span>{article.readTimeMinutes} min read</span>
            {!previewArticle && showViews && (
              <>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{article.viewCount.toLocaleString()} views</span>
              </>
            )}
          </div>

          {showShare && (
            <div className="flex items-center gap-3">
              <span className="inline-flex items-center gap-1 text-[#78716C]">
                <Share2 className="w-3.5 h-3.5" />
                Share
              </span>
              <a href={`https://twitter.com/intent/tweet?text=${shareTitle}&url=${encodedUrl}`} target="_blank" rel="noopener noreferrer" className="hover:text-[#1E3A8A] font-medium">X</a>
              <a href={`https://www.linkedin.com/sharing/share-offsite/?url=${encodedUrl}`} target="_blank" rel="noopener noreferrer" className="hover:text-[#1E3A8A] font-medium">LinkedIn</a>
              <a href={`https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}`} target="_blank" rel="noopener noreferrer" className="hover:text-[#1E3A8A] font-medium">Facebook</a>
              <a href={`mailto:?subject=${shareTitle}&body=${encodedUrl}`} aria-label="Share by email" className="hover:text-[#1E3A8A]"><Mail className="w-3.5 h-3.5" /></a>
              <button type="button" onClick={handleCopyLink} className="inline-flex items-center gap-1 hover:text-[#1E3A8A] font-medium cursor-pointer">
                {copied ? <Check className="w-3.5 h-3.5 text-[#14532D]" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
          )}
        </div>
      </header>

      {article.featuredImage && (
        <figure className="max-w-[960px] mx-auto px-5 sm:px-8 mb-10">
          <div className="aspect-[16/9] overflow-hidden border border-[#E6E2DC] bg-[#F2EFE9]">
            <SafeImage src={article.featuredImage} alt={article.featuredImageAlt || article.title} fallbackLabel={article.title} className="w-full h-full object-cover" />
          </div>
          {article.featuredImageAlt && (
            <figcaption className="mt-2.5 text-xs font-serif italic text-[#78716C]">{article.featuredImageAlt}</figcaption>
          )}
        </figure>
      )}

      <div className="max-w-[720px] mx-auto px-5 sm:px-8 pb-12">
        <div className="editorial-prose" dangerouslySetInnerHTML={{ __html: sanitizedContent }} />

        {article.tags && article.tags.length > 0 && (
          <div className="mt-12 pt-6 border-t border-[#E6E2DC] flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[#57534E]">
            <span className="font-semibold uppercase tracking-wider text-[#78716C]">Topics</span>
            {article.tags.map((tag) => (
              <a
                key={tag.id}
                href={`/tag/${encodeURIComponent(tag.slug)}`}
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate(`/tag/${encodeURIComponent(tag.slug)}`);
                }}
                className="text-[#171614] hover:text-[#1E3A8A] underline underline-offset-4 decoration-[#D6D3D1]"
              >
                {tag.name}
              </a>
            ))}
          </div>
        )}

        {/* Reader Comments Section (controlled by wp-admin Plugins → Reader Comments) */}
        {!previewArticle && showComments && (
          <section className="mt-14 pt-10 border-t border-[#E6E2DC] space-y-8">
            <h2 className="font-serif text-2xl font-semibold text-[#171614]">
              Reader Responses ({comments.length})
            </h2>

            {comments.length > 0 && (
              <div className="space-y-5">
                {comments.map((c) => (
                  <div
                    key={c.id}
                    className={`border-b border-[#E6E2DC] pb-5 ${c.isAdminReply ? 'ml-6 pl-4 border-l-2 border-l-[#1E3A8A]' : ''}`}
                  >
                    <div className="flex items-center gap-2 text-xs mb-1.5">
                      <span className="font-semibold text-[#171614]">{c.authorName}</span>
                      {c.isAdminReply && <span className="text-[#1E3A8A] font-medium">Editor</span>}
                      <span aria-hidden="true" className="text-[#78716C]">·</span>
                      <span className="text-[#78716C]">{formatDate(c.createdAt)}</span>
                    </div>
                    <p className="text-sm leading-relaxed text-[#44403C] whitespace-pre-line">{c.content}</p>
                  </div>
                ))}
              </div>
            )}

            <form onSubmit={handleCommentSubmit} className="space-y-4 bg-[#F8F7F4] border border-[#E6E2DC] p-6">
              <h3 className="text-sm font-semibold text-[#171614]">Leave a Response</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <input
                  required
                  value={cName}
                  onChange={(e) => setCName(e.target.value)}
                  placeholder="Your name"
                  aria-label="Your name"
                  className="min-h-[42px] px-3.5 text-sm bg-white border border-[#D6D3D1] rounded-sm focus:outline-none focus:border-[#1E3A8A]"
                />
                <input
                  type="email"
                  required
                  value={cEmail}
                  onChange={(e) => setCEmail(e.target.value)}
                  placeholder="Email (kept private)"
                  aria-label="Your email"
                  className="min-h-[42px] px-3.5 text-sm bg-white border border-[#D6D3D1] rounded-sm focus:outline-none focus:border-[#1E3A8A]"
                />
              </div>
              <textarea
                required
                minLength={3}
                rows={4}
                value={cBody}
                onChange={(e) => setCBody(e.target.value)}
                placeholder="Share a thoughtful comment..."
                aria-label="Comment text"
                className="w-full p-3.5 text-sm bg-white border border-[#D6D3D1] rounded-sm focus:outline-none focus:border-[#1E3A8A]"
              />
              {cFeedback && (
                <p className={`text-xs ${cFeedback.type === 'success' ? 'text-[#14532D]' : 'text-[#991B1B]'}`}>
                  {cFeedback.text}
                </p>
              )}
              <button
                type="submit"
                disabled={cSubmitting}
                className="min-h-[42px] px-5 text-xs font-semibold text-white bg-[#171614] hover:bg-[#1E3A8A] disabled:opacity-60 rounded-sm cursor-pointer"
              >
                {cSubmitting ? 'Posting...' : 'Post Comment'}
              </button>
            </form>
          </section>
        )}
      </div>

      {!previewArticle && related.length > 0 && (
        <section className="max-w-[1200px] mx-auto px-5 sm:px-8 py-14 border-t border-[#E6E2DC]">
          <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-[#171614] mb-8">Related Articles</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {related.map((item) => (
              <ArticleCard key={item.id} article={item} onNavigate={onNavigate} />
            ))}
          </div>
        </section>
      )}

      {!previewArticle && showNewsletter && <NewsletterSection siteName={settings.siteName || 'JOURNALORA'} />}
    </article>
  );
}
