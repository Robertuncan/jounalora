import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bold,
  Code,
  Eye,
  Heading1,
  Heading2,
  Heading3,
  Image as ImageIcon,
  Italic,
  Link2,
  List,
  ListOrdered,
  Pilcrow,
  Plus,
  Quote,
  Redo2,
  Underline,
  Undo2,
} from 'lucide-react';
import type { Article, Category, MediaItem, Tag } from '../../types';
import { adminApi } from '../../lib/api';
import { clientSlugify, countWordsFromHtml } from '../../lib/utils';
import { sanitizeArticleHtml, safeExternalHref } from '../../lib/sanitize';
import { SafeImage } from '../common/SafeImage';
import { MediaLibraryView } from './MediaLibraryView';

interface ArticleEditorProps {
  articleId: string | null; // null = new article
  categories: Category[];
  tags: Tag[];
  authorName: string;
  siteName: string;
  onBack: () => void;
  onSaved: (article: Article) => void;
  onPreview: (article: Article) => void;
  onTaxonomyChanged: () => void;
}

export function ArticleEditor({
  articleId,
  categories,
  tags: initialTags,
  authorName,
  siteName,
  onBack,
  onSaved,
  onPreview,
  onTaxonomyChanged,
}: ArticleEditorProps) {
  const editorRef = useRef<HTMLDivElement>(null);

  const [loading, setLoading] = useState(Boolean(articleId));
  const [id, setId] = useState<string | null>(articleId);
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [slugManuallyEdited, setSlugManuallyEdited] = useState(Boolean(articleId));
  const [excerpt, setExcerpt] = useState('');
  const [contentHtml, setContentHtml] = useState('');
  const [htmlMode, setHtmlMode] = useState(false);
  const [featuredImage, setFeaturedImage] = useState('');
  const [featuredImageAlt, setFeaturedImageAlt] = useState('');
  const [categoryId, setCategoryId] = useState(categories[0]?.id || '');
  const [tagIds, setTagIds] = useState<string[]>([]);
  const [availableTags, setAvailableTags] = useState<Tag[]>(initialTags);
  const [newTagName, setNewTagName] = useState('');
  const [isFeatured, setIsFeatured] = useState(false);
  const [status, setStatus] = useState<'draft' | 'published'>('draft');
  const [seoTitle, setSeoTitle] = useState('');
  const [metaDescription, setMetaDescription] = useState('');
  const [focusKeyword, setFocusKeyword] = useState('');
  const [publishedAt, setPublishedAt] = useState<string | null>(null);
  const [createdAt, setCreatedAt] = useState<string>(new Date().toISOString());

  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [mediaPickerTarget, setMediaPickerTarget] = useState<'featured' | 'inline' | null>(null);
  const [showLinkInput, setShowLinkInput] = useState(false);
  const [linkUrl, setLinkUrl] = useState('');
  const savedRangeRef = useRef<Range | null>(null);

  useEffect(() => {
    setAvailableTags(initialTags);
  }, [initialTags]);

  useEffect(() => {
    if (!articleId) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    adminApi
      .getArticle(articleId)
      .then((res) => {
        if (cancelled) return;
        const a = res.article;
        setId(a.id);
        setTitle(a.title);
        setSlug(a.slug);
        setSlugManuallyEdited(true);
        setExcerpt(a.excerpt);
        setContentHtml(a.contentHtml);
        setFeaturedImage(a.featuredImage);
        setFeaturedImageAlt(a.featuredImageAlt);
        setCategoryId(a.categoryId || categories[0]?.id || '');
        setTagIds(a.tagIds);
        setIsFeatured(a.isFeatured);
        setStatus(a.status);
        setSeoTitle(a.seoTitle);
        setMetaDescription(a.metaDescription);
        setFocusKeyword(a.focusKeyword);
        setPublishedAt(a.publishedAt);
        setCreatedAt(a.createdAt);
      })
      .catch((err) => {
        if (!cancelled) {
          setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Failed to load article.' });
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [articleId, categories]);

  // Keep contentEditable innerHTML synced when switching modes or finishing load
  useEffect(() => {
    if (!loading && !htmlMode && editorRef.current) {
      if (editorRef.current.innerHTML !== contentHtml) {
        editorRef.current.innerHTML = sanitizeArticleHtml(contentHtml);
      }
    }
  }, [loading, htmlMode]);

  const syncFromEditor = () => {
    if (editorRef.current) {
      setContentHtml(editorRef.current.innerHTML);
    }
  };

  const captureSelection = () => {
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0) {
      savedRangeRef.current = sel.getRangeAt(0).cloneRange();
    }
  };

  const restoreSelection = () => {
    if (savedRangeRef.current) {
      const sel = window.getSelection();
      if (sel) {
        sel.removeAllRanges();
        sel.addRange(savedRangeRef.current);
      }
    }
  };

  const exec = (command: string, value?: string) => {
    if (htmlMode || !editorRef.current) return;
    editorRef.current.focus();
    document.execCommand(command, false, value);
    syncFromEditor();
  };

  const insertInlineImage = (url: string, alt: string) => {
    if (htmlMode) {
      setContentHtml((prev) => `${prev}\n<p><img src="${url}" alt="${alt.replace(/"/g, '&quot;')}" /></p>`);
      return;
    }
    if (!editorRef.current) return;
    editorRef.current.focus();
    restoreSelection();
    const imgHtml = `<img src="${url}" alt="${alt.replace(/"/g, '&quot;')}" />`;
    document.execCommand('insertHTML', false, imgHtml);
    syncFromEditor();
  };

  const handleInsertLink = (e: React.FormEvent) => {
    e.preventDefault();
    const safe = safeExternalHref(linkUrl);
    if (!safe) {
      setFeedback({ type: 'error', text: 'Please enter a valid https:// or http:// URL.' });
      return;
    }
    if (editorRef.current && !htmlMode) {
      editorRef.current.focus();
      restoreSelection();
      document.execCommand('createLink', false, safe);
      syncFromEditor();
    }
    setLinkUrl('');
    setShowLinkInput(false);
  };

  const handleAddTag = async () => {
    const trimmed = newTagName.trim();
    if (!trimmed) return;
    try {
      const res = await adminApi.createTag({ name: trimmed });
      setAvailableTags((prev) => [...prev, res.tag]);
      setTagIds((prev) => [...prev, res.tag.id]);
      setNewTagName('');
      onTaxonomyChanged();
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Unable to add tag.' });
    }
  };

  const handleSave = async (targetStatus: 'draft' | 'published') => {
    if (saving) return;
    const finalHtml = htmlMode ? contentHtml : editorRef.current?.innerHTML ?? contentHtml;
    if (!title.trim()) {
      setFeedback({ type: 'error', text: 'Please enter an article title before saving.' });
      return;
    }
    setSaving(true);
    setFeedback(null);

    const payload: Partial<Article> = {
      title: title.trim(),
      slug: slug.trim() || clientSlugify(title),
      excerpt: excerpt.trim(),
      contentHtml: finalHtml,
      featuredImage: featuredImage.trim(),
      featuredImageAlt: featuredImageAlt.trim(),
      categoryId: categoryId || categories[0]?.id || '',
      tagIds,
      status: targetStatus,
      isFeatured,
      seoTitle: seoTitle.trim(),
      metaDescription: metaDescription.trim(),
      focusKeyword: focusKeyword.trim(),
      authorName,
    };

    try {
      const res = id
        ? await adminApi.updateArticle(id, payload)
        : await adminApi.createArticle(payload);
      setId(res.article.id);
      setSlug(res.article.slug);
      setStatus(res.article.status);
      setPublishedAt(res.article.publishedAt);
      setSlugManuallyEdited(true);
      setFeedback({
        type: 'success',
        text:
          targetStatus === 'published'
            ? 'Article published! It is now live on the website and listed in sitemap.xml.'
            : 'Draft saved securely.',
      });
      onSaved(res.article);
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Failed to save article.' });
    } finally {
      setSaving(false);
    }
  };

  const handlePreview = () => {
    const finalHtml = htmlMode ? contentHtml : editorRef.current?.innerHTML ?? contentHtml;
    const cat = categories.find((c) => c.id === categoryId) || null;
    const selectedTags = availableTags.filter((t) => tagIds.includes(t.id));
    onPreview({
      id: id || 'preview',
      title: title.trim() || 'Untitled Article',
      slug: slug.trim() || clientSlugify(title) || 'preview',
      excerpt: excerpt.trim(),
      contentHtml: finalHtml,
      featuredImage: featuredImage.trim(),
      featuredImageAlt: featuredImageAlt.trim(),
      categoryId,
      tagIds,
      status,
      isFeatured,
      viewCount: 0,
      readTimeMinutes: Math.max(1, Math.ceil(countWordsFromHtml(finalHtml) / 220)),
      seoTitle,
      metaDescription,
      focusKeyword,
      authorName,
      publishedAt,
      createdAt,
      updatedAt: new Date().toISOString(),
      category: cat,
      tags: selectedTags,
    });
  };

  const handleMediaSelected = (item: MediaItem) => {
    if (mediaPickerTarget === 'featured') {
      setFeaturedImage(item.url);
      if (!featuredImageAlt) setFeaturedImageAlt(item.altText);
    } else if (mediaPickerTarget === 'inline') {
      insertInlineImage(item.url, item.altText || item.originalName);
    }
    setMediaPickerTarget(null);
  };

  const words = countWordsFromHtml(contentHtml);
  const readTime = Math.max(1, Math.ceil(words / 220));
  const effectiveSeoTitle = seoTitle.trim() || (title.trim() ? `${title.trim()} — ${siteName}` : siteName);
  const effectiveMetaDesc = metaDescription.trim() || excerpt.trim() || 'Article summary will appear in search snippets here.';

  // Real SEO Focus Keyword checks
  const kw = focusKeyword.trim().toLowerCase();
  const plainBody = contentHtml.replace(/<[^>]*>/g, ' ').toLowerCase();
  const seoChecks = kw
    ? [
        { label: 'Focus keyword in title', pass: title.toLowerCase().includes(kw) },
        { label: 'Focus keyword in URL slug', pass: slug.toLowerCase().includes(clientSlugify(kw)) },
        { label: 'Focus keyword in meta description', pass: metaDescription.toLowerCase().includes(kw) },
        { label: 'Focus keyword in article content', pass: plainBody.includes(kw) },
      ]
    : [];

  if (loading) {
    return (
      <div className="p-12 text-center text-sm text-[#6B7280]">Loading article editor...</div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Editor Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E5E7EB] pb-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#374151] border border-[#D1D5DB] bg-white hover:bg-[#F3F4F6] rounded-sm cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Articles
          </button>
          <div className="text-xs text-[#6B7280]">
            <span className="font-semibold text-[#111827]">{id ? 'Edit Article' : 'New Article'}</span>
            <span className="mx-1.5">·</span>
            <span className="uppercase font-mono">{status}</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handlePreview}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#111827] bg-white border border-[#D1D5DB] hover:border-[#111827] rounded-sm cursor-pointer"
          >
            <Eye className="w-3.5 h-3.5" />
            Preview
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => handleSave('draft')}
            className="px-4 py-2 text-xs font-semibold text-[#111827] bg-[#F3F4F6] hover:bg-[#E5E7EB] border border-[#D1D5DB] disabled:opacity-60 rounded-sm cursor-pointer"
          >
            {saving ? 'Saving...' : status === 'published' ? 'Unpublish to Draft' : 'Save Draft'}
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => handleSave('published')}
            className="px-4 py-2 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-[#172E6E] disabled:opacity-60 rounded-sm cursor-pointer"
          >
            {saving ? 'Publishing...' : status === 'published' ? 'Update Published' : 'Publish Article'}
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`p-3.5 text-xs rounded-sm border ${
            feedback.type === 'success'
              ? 'bg-[#F0FDF4] border-[#BBF7D0] text-[#166534]'
              : 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'
          }`}
          role="status"
        >
          {feedback.text}
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Main Writing Column */}
        <div className="xl:col-span-8 space-y-6">
          <div className="bg-white border border-[#E5E7EB] p-5 sm:p-6 space-y-4">
            <input
              type="text"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (!slugManuallyEdited) {
                  setSlug(clientSlugify(e.target.value));
                }
              }}
              placeholder="Article Title"
              aria-label="Article Title"
              className="w-full font-serif text-3xl sm:text-4xl font-semibold text-[#171614] placeholder:text-[#9CA3AF] focus:outline-none border-b border-[#F3F4F6] pb-3"
            />

            <div className="flex flex-wrap items-center gap-2 text-xs text-[#6B7280]">
              <span className="font-mono">URL:</span>
              <span className="font-mono text-[#9CA3AF]">/article/</span>
              <input
                type="text"
                value={slug}
                onChange={(e) => {
                  setSlugManuallyEdited(true);
                  setSlug(clientSlugify(e.target.value));
                }}
                placeholder="custom-url-slug"
                aria-label="Custom URL Slug"
                className="flex-1 min-w-[180px] px-2 py-1 font-mono text-xs text-[#111827] bg-[#F9FAFB] border border-[#E5E7EB] rounded-sm focus:outline-none focus:border-[#1E3A8A]"
              />
            </div>

            {/* Rich Text Toolbar */}
            <div className="border border-[#D1D5DB] rounded-sm overflow-hidden">
              <div className="flex flex-wrap items-center gap-1 p-2 bg-[#F9FAFB] border-b border-[#D1D5DB]">
                <ToolbarBtn label="Paragraph" onClick={() => exec('formatBlock', 'P')}><Pilcrow className="w-3.5 h-3.5" /></ToolbarBtn>
                <ToolbarBtn label="Heading 1" onClick={() => exec('formatBlock', 'H1')}><Heading1 className="w-4 h-4" /></ToolbarBtn>
                <ToolbarBtn label="Heading 2" onClick={() => exec('formatBlock', 'H2')}><Heading2 className="w-4 h-4" /></ToolbarBtn>
                <ToolbarBtn label="Heading 3" onClick={() => exec('formatBlock', 'H3')}><Heading3 className="w-4 h-4" /></ToolbarBtn>
                <span className="w-px h-5 bg-[#D1D5DB] mx-1" />
                <ToolbarBtn label="Bold" onClick={() => exec('bold')}><Bold className="w-3.5 h-3.5" /></ToolbarBtn>
                <ToolbarBtn label="Italic" onClick={() => exec('italic')}><Italic className="w-3.5 h-3.5" /></ToolbarBtn>
                <ToolbarBtn label="Underline" onClick={() => exec('underline')}><Underline className="w-3.5 h-3.5" /></ToolbarBtn>
                <span className="w-px h-5 bg-[#D1D5DB] mx-1" />
                <ToolbarBtn label="Bullet List" onClick={() => exec('insertUnorderedList')}><List className="w-3.5 h-3.5" /></ToolbarBtn>
                <ToolbarBtn label="Numbered List" onClick={() => exec('insertOrderedList')}><ListOrdered className="w-3.5 h-3.5" /></ToolbarBtn>
                <ToolbarBtn label="Blockquote" onClick={() => exec('formatBlock', 'BLOCKQUOTE')}><Quote className="w-3.5 h-3.5" /></ToolbarBtn>
                <span className="w-px h-5 bg-[#D1D5DB] mx-1" />
                <ToolbarBtn
                  label="Insert Link"
                  onClick={() => {
                    captureSelection();
                    setShowLinkInput((s) => !s);
                  }}
                >
                  <Link2 className="w-3.5 h-3.5" />
                </ToolbarBtn>
                <ToolbarBtn
                  label="Insert Image"
                  onClick={() => {
                    captureSelection();
                    setMediaPickerTarget('inline');
                  }}
                >
                  <ImageIcon className="w-3.5 h-3.5" />
                </ToolbarBtn>
                <span className="w-px h-5 bg-[#D1D5DB] mx-1" />
                <ToolbarBtn label="Undo" onClick={() => exec('undo')}><Undo2 className="w-3.5 h-3.5" /></ToolbarBtn>
                <ToolbarBtn label="Redo" onClick={() => exec('redo')}><Redo2 className="w-3.5 h-3.5" /></ToolbarBtn>
                <div className="ml-auto flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (!htmlMode) syncFromEditor();
                      setHtmlMode((prev) => !prev);
                    }}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-sm cursor-pointer ${
                      htmlMode ? 'bg-[#171614] text-white' : 'text-[#374151] hover:bg-[#E5E7EB]'
                    }`}
                  >
                    <Code className="w-3 h-3" />
                    {htmlMode ? 'Visual' : 'HTML'}
                  </button>
                </div>
              </div>

              {showLinkInput && (
                <form onSubmit={handleInsertLink} className="flex items-center gap-2 p-2 bg-[#EFF6FF] border-b border-[#BFDBFE]">
                  <input
                    type="url"
                    required
                    value={linkUrl}
                    onChange={(e) => setLinkUrl(e.target.value)}
                    placeholder="https://example.com/reference"
                    className="flex-1 px-2.5 py-1 text-xs bg-white border border-[#D1D5DB] rounded-sm focus:outline-none focus:border-[#1E3A8A]"
                  />
                  <button type="submit" className="px-3 py-1 text-xs font-semibold text-white bg-[#1E3A8A] rounded-sm cursor-pointer">
                    Apply
                  </button>
                  <button type="button" onClick={() => setShowLinkInput(false)} className="text-xs text-[#4B5563] px-2 cursor-pointer">
                    Cancel
                  </button>
                </form>
              )}

              {htmlMode ? (
                <textarea
                  value={contentHtml}
                  onChange={(e) => setContentHtml(e.target.value)}
                  rows={18}
                  aria-label="HTML source content"
                  className="w-full p-5 font-mono text-xs text-[#111827] bg-white focus:outline-none leading-relaxed"
                  placeholder="<p>Write clean HTML here...</p>"
                />
              ) : (
                <div
                  ref={editorRef}
                  contentEditable
                  suppressContentEditableWarning
                  onInput={syncFromEditor}
                  data-placeholder="Begin writing your article here..."
                  className="editor-surface min-h-[380px] p-5 sm:p-6 text-[15px] text-[#1F2937] bg-white"
                />
              )}

              <div className="px-4 py-2 bg-[#F9FAFB] border-t border-[#E5E7EB] flex items-center justify-between text-[11px] font-mono tabular-nums text-[#6B7280]">
                <span>{words} words</span>
                <span>~{readTime} min read</span>
              </div>
            </div>

            {/* Excerpt */}
            <div className="space-y-1.5 pt-2">
              <label htmlFor="article-excerpt" className="block text-xs font-semibold text-[#111827]">
                Article Excerpt
              </label>
              <textarea
                id="article-excerpt"
                rows={3}
                value={excerpt}
                onChange={(e) => setExcerpt(e.target.value)}
                placeholder="Write a concise 1–2 sentence summary displayed on cards and below the article headline."
                className="w-full p-3 text-sm border border-[#D1D5DB] rounded-sm focus:outline-none focus:border-[#1E3A8A]"
              />
            </div>
          </div>

          {/* SEO Settings Box */}
          <div className="bg-white border border-[#E5E7EB] p-5 sm:p-6 space-y-5">
            <div className="border-b border-[#F3F4F6] pb-3">
              <h3 className="text-sm font-semibold text-[#111827]">Search Engine Optimization (SEO)</h3>
              <p className="text-xs text-[#6B7280] mt-0.5">
                Controls Google snippet metadata, Open Graph tags, and Schema markup for this article.
              </p>
            </div>

            {/* Search Snippet Preview */}
            <div className="p-4 bg-[#F9FAFB] border border-[#E5E7EB] space-y-1">
              <p className="text-[11px] text-[#4B5563] truncate">
                {window.location.origin}/article/{slug || 'your-article-slug'}
              </p>
              <p className="text-base font-medium text-[#1A0DAB] leading-snug line-clamp-1">
                {effectiveSeoTitle}
              </p>
              <p className="text-xs text-[#4D5156] leading-relaxed line-clamp-2">
                {effectiveMetaDesc}
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <label htmlFor="seo-title" className="font-medium text-[#374151]">SEO Title</label>
                  <span className="font-mono text-[#6B7280] tabular-nums">{seoTitle.length}/60</span>
                </div>
                <input
                  id="seo-title"
                  value={seoTitle}
                  onChange={(e) => setSeoTitle(e.target.value)}
                  placeholder="Optional custom search title"
                  className="w-full min-h-[38px] px-3 text-sm border border-[#D1D5DB] rounded-sm focus:outline-none focus:border-[#1E3A8A]"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="focus-keyword" className="block text-xs font-medium text-[#374151]">
                  Focus Keyword
                </label>
                <input
                  id="focus-keyword"
                  value={focusKeyword}
                  onChange={(e) => setFocusKeyword(e.target.value)}
                  placeholder="e.g., renewable grid storage"
                  className="w-full min-h-[38px] px-3 text-sm border border-[#D1D5DB] rounded-sm focus:outline-none focus:border-[#1E3A8A]"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between text-xs">
                <label htmlFor="meta-desc" className="font-medium text-[#374151]">Meta Description</label>
                <span className="font-mono text-[#6B7280] tabular-nums">{metaDescription.length}/160</span>
              </div>
              <textarea
                id="meta-desc"
                rows={2}
                value={metaDescription}
                onChange={(e) => setMetaDescription(e.target.value)}
                placeholder="Compelling 120–160 character description for search engine results."
                className="w-full p-3 text-sm border border-[#D1D5DB] rounded-sm focus:outline-none focus:border-[#1E3A8A]"
              />
            </div>

            {seoChecks.length > 0 && (
              <div className="pt-2 border-t border-[#F3F4F6] grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                {seoChecks.map((check) => (
                  <div
                    key={check.label}
                    className={check.pass ? 'text-[#166534]' : 'text-[#92400E]'}
                  >
                    {check.pass ? 'Pass:' : 'Missing:'} {check.label}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right Publishing Inspector Sidebar */}
        <aside className="xl:col-span-4 space-y-5">
          {/* Publishing Options */}
          <div className="bg-white border border-[#E5E7EB] p-5 space-y-4">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#6B7280]">
              Publishing
            </h3>
            <label className="flex items-start gap-2.5 text-sm text-[#111827] cursor-pointer">
              <input
                type="checkbox"
                checked={isFeatured}
                onChange={(e) => setIsFeatured(e.target.checked)}
                className="mt-0.5 rounded border-[#D1D5DB]"
              />
              <span>
                <span className="font-medium block">Featured Article</span>
                <span className="text-xs text-[#6B7280]">Highlight prominently on the homepage lead slot.</span>
              </span>
            </label>
          </div>

          {/* Featured Image */}
          <div className="bg-white border border-[#E5E7EB] p-5 space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#6B7280]">
              Featured Image
            </h3>
            {featuredImage ? (
              <div className="space-y-2">
                <div className="aspect-[16/10] border border-[#E5E7EB] bg-[#F3F4F6] overflow-hidden relative">
                  <SafeImage src={featuredImage} alt={featuredImageAlt || title} className="w-full h-full object-cover" />
                </div>
                <div className="flex items-center justify-between text-xs">
                  <button
                    type="button"
                    onClick={() => setMediaPickerTarget('featured')}
                    className="text-[#1E3A8A] font-medium hover:underline cursor-pointer"
                  >
                    Change image
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setFeaturedImage('');
                      setFeaturedImageAlt('');
                    }}
                    className="text-[#DC2626] hover:underline cursor-pointer"
                  >
                    Remove
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setMediaPickerTarget('featured')}
                className="w-full py-8 border border-dashed border-[#D1D5DB] hover:border-[#1E3A8A] bg-[#F9FAFB] flex flex-col items-center justify-center gap-2 text-xs font-medium text-[#4B5563] cursor-pointer"
              >
                <ImageIcon className="w-5 h-5 text-[#9CA3AF]" />
                Choose or Upload Featured Image
              </button>
            )}
            <input
              type="text"
              value={featuredImage}
              onChange={(e) => setFeaturedImage(e.target.value)}
              placeholder="Or paste https:// image URL"
              className="w-full px-2.5 py-1.5 text-xs border border-[#D1D5DB] rounded-sm focus:outline-none focus:border-[#1E3A8A]"
            />
            <input
              type="text"
              value={featuredImageAlt}
              onChange={(e) => setFeaturedImageAlt(e.target.value)}
              placeholder="Image alt description (recommended)"
              className="w-full px-2.5 py-1.5 text-xs border border-[#D1D5DB] rounded-sm focus:outline-none focus:border-[#1E3A8A]"
            />
          </div>

          {/* Category */}
          <div className="bg-white border border-[#E5E7EB] p-5 space-y-2.5">
            <label htmlFor="article-category" className="block text-xs font-semibold uppercase tracking-wider text-[#6B7280]">
              Category
            </label>
            <select
              id="article-category"
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="w-full min-h-[40px] px-3 text-sm bg-white border border-[#D1D5DB] rounded-sm focus:outline-none focus:border-[#1E3A8A]"
            >
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          {/* Tags */}
          <div className="bg-white border border-[#E5E7EB] p-5 space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#6B7280]">
              Tags
            </h3>
            <div className="flex gap-1.5">
              <input
                type="text"
                value={newTagName}
                onChange={(e) => setNewTagName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddTag();
                  }
                }}
                placeholder="New tag name"
                className="flex-1 min-w-0 px-2.5 py-1.5 text-xs border border-[#D1D5DB] rounded-sm focus:outline-none focus:border-[#1E3A8A]"
              />
              <button
                type="button"
                onClick={handleAddTag}
                className="px-2.5 py-1.5 text-xs font-semibold bg-[#F3F4F6] hover:bg-[#E5E7EB] border border-[#D1D5DB] rounded-sm cursor-pointer"
                aria-label="Add tag"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
            {availableTags.length === 0 ? (
              <p className="text-xs text-[#6B7280]">No tags yet. Create one above.</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {availableTags.map((tag) => {
                  const active = tagIds.includes(tag.id);
                  return (
                    <button
                      key={tag.id}
                      type="button"
                      onClick={() =>
                        setTagIds((prev) =>
                          prev.includes(tag.id) ? prev.filter((t) => t !== tag.id) : [...prev, tag.id]
                        )
                      }
                      className={`px-2.5 py-1 text-xs border rounded-sm cursor-pointer transition-colors ${
                        active
                          ? 'bg-[#171614] text-white border-[#171614]'
                          : 'bg-white text-[#374151] border-[#D1D5DB] hover:border-[#111827]'
                      }`}
                    >
                      {tag.name}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </aside>
      </div>

      {/* Media Picker Modal */}
      {mediaPickerTarget && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-[1000px] bg-white border border-[#D1D5DB] shadow-xl overflow-hidden">
            <MediaLibraryView
              pickerMode
              onSelect={handleMediaSelected}
              onClosePicker={() => setMediaPickerTarget(null)}
            />
          </div>
        </div>
      )}
    </div>
  );
}

function ToolbarBtn({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className="p-1.5 text-[#374151] hover:bg-[#E5E7EB] hover:text-[#111827] rounded-sm cursor-pointer"
    >
      {children}
    </button>
  );
}
