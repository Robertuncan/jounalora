import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bold,
  CalendarClock,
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
import type { Article, ArticleStatus, Category, MediaItem, Tag } from '../../types';
import { adminApi } from '../../lib/api';
import { clientSlugify, countWordsFromHtml } from '../../lib/utils';
import { sanitizeArticleHtml, safeExternalHref } from '../../lib/sanitize';
import { SafeImage } from '../common/SafeImage';
import { MediaLibraryView } from './MediaLibraryView';

interface ArticleEditorProps {
  articleId: string | null;
  categories: Category[];
  tags: Tag[];
  authorName: string;
  siteName: string;
  onBack: () => void;
  onSaved: (article: Article) => void;
  onPreview: (article: Article) => void;
  onTaxonomyChanged: () => void;
}

function toDatetimeLocal(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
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
  const [status, setStatus] = useState<ArticleStatus>('draft');
  const [scheduleInput, setScheduleInput] = useState('');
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
      setId(null);
      setTitle('');
      setSlug('');
      setSlugManuallyEdited(false);
      setExcerpt('');
      setContentHtml('');
      setFeaturedImage('');
      setFeaturedImageAlt('');
      setCategoryId(categories[0]?.id || '');
      setTagIds([]);
      setIsFeatured(false);
      setStatus('draft');
      setScheduleInput('');
      setSeoTitle('');
      setMetaDescription('');
      setFocusKeyword('');
      setPublishedAt(null);
      setLoading(false);
      if (editorRef.current) editorRef.current.innerHTML = '';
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
        setScheduleInput(toDatetimeLocal(a.scheduledFor));
        setSeoTitle(a.seoTitle);
        setMetaDescription(a.metaDescription);
        setFocusKeyword(a.focusKeyword);
        setPublishedAt(a.publishedAt);
        setCreatedAt(a.createdAt);
      })
      .catch((err) => {
        if (!cancelled) setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Failed to load post.' });
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [articleId, categories]);

  useEffect(() => {
    if (!loading && !htmlMode && editorRef.current && editorRef.current.innerHTML !== contentHtml) {
      editorRef.current.innerHTML = sanitizeArticleHtml(contentHtml);
    }
  }, [loading, htmlMode]);

  const syncFromEditor = () => {
    if (editorRef.current) setContentHtml(editorRef.current.innerHTML);
  };

  const captureSelection = () => {
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0) savedRangeRef.current = sel.getRangeAt(0).cloneRange();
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
    document.execCommand('insertHTML', false, `<img src="${url}" alt="${alt.replace(/"/g, '&quot;')}" />`);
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

  const handleSave = async (targetStatus: ArticleStatus) => {
    if (saving) return;
    const finalHtml = htmlMode ? contentHtml : editorRef.current?.innerHTML ?? contentHtml;
    if (!title.trim()) {
      setFeedback({ type: 'error', text: 'Please enter a post title before saving.' });
      return;
    }
    if (targetStatus === 'scheduled') {
      if (!scheduleInput) {
        setFeedback({ type: 'error', text: 'Choose a future date and time to schedule publication.' });
        return;
      }
      const targetMs = new Date(scheduleInput).getTime();
      if (Number.isNaN(targetMs) || targetMs <= Date.now()) {
        setFeedback({ type: 'error', text: 'Scheduled date/time must be in the future.' });
        return;
      }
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
      scheduledFor: targetStatus === 'scheduled' && scheduleInput ? new Date(scheduleInput).toISOString() : null,
      isFeatured,
      seoTitle: seoTitle.trim(),
      metaDescription: metaDescription.trim(),
      focusKeyword: focusKeyword.trim(),
      authorName,
    };

    try {
      const res = id ? await adminApi.updateArticle(id, payload) : await adminApi.createArticle(payload);
      setId(res.article.id);
      setSlug(res.article.slug);
      setStatus(res.article.status);
      setPublishedAt(res.article.publishedAt);
      setSlugManuallyEdited(true);
      setFeedback({
        type: 'success',
        text:
          targetStatus === 'published'
            ? 'Post published! Live on the website and updated in /sitemap.xml.'
            : targetStatus === 'scheduled'
              ? `Post scheduled for ${new Date(res.article.scheduledFor!).toLocaleString()}. It will publish automatically.`
              : 'Draft saved securely.',
      });
      onSaved(res.article);
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Failed to save post.' });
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
      title: title.trim() || 'Untitled Post',
      slug: slug.trim() || clientSlugify(title) || 'preview',
      excerpt: excerpt.trim(),
      contentHtml: finalHtml,
      featuredImage: featuredImage.trim(),
      featuredImageAlt: featuredImageAlt.trim(),
      categoryId,
      tagIds,
      status,
      scheduledFor: scheduleInput ? new Date(scheduleInput).toISOString() : null,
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
  const effectiveMetaDesc = metaDescription.trim() || excerpt.trim() || 'Article summary will appear in search snippets.';

  const kw = focusKeyword.trim().toLowerCase();
  const plainBody = contentHtml.replace(/<[^>]*>/g, ' ').toLowerCase();
  const seoChecks = kw
    ? [
        { label: 'Focus keyword in title', pass: title.toLowerCase().includes(kw) },
        { label: 'Focus keyword in permalink slug', pass: slug.toLowerCase().includes(clientSlugify(kw)) },
        { label: 'Focus keyword in meta description', pass: metaDescription.toLowerCase().includes(kw) },
        { label: 'Focus keyword in content body', pass: plainBody.includes(kw) },
      ]
    : [];

  if (loading) {
    return <div className="p-10 text-center text-xs text-[#646970]">Loading post editor...</div>;
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs bg-white border border-[#c3c4c7] hover:bg-[#f0f0f1] rounded-[3px] cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            All Posts
          </button>
          <h1 className="text-[21px] font-normal text-[#1d2327]">
            {id ? 'Edit Post' : 'Add New Post'}
          </h1>
        </div>
        <button
          type="button"
          onClick={handlePreview}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#2271b1] border border-[#2271b1] bg-[#f6f7f7] hover:bg-[#f0f0f1] rounded-[3px] cursor-pointer"
        >
          <Eye className="w-3.5 h-3.5" /> Preview Changes
        </button>
      </div>

      {feedback && (
        <div
          className={`px-3 py-2.5 text-xs bg-white border-l-4 ${
            feedback.type === 'success' ? 'border-l-[#00a32a]' : 'border-l-[#d63638]'
          }`}
          role="status"
        >
          {feedback.text}
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Main Editor Column */}
        <div className="xl:col-span-8 space-y-4">
          <div className="space-y-2">
            <input
              type="text"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (!slugManuallyEdited) setSlug(clientSlugify(e.target.value));
              }}
              placeholder="Add title"
              aria-label="Post Title"
              className="w-full px-3.5 py-2.5 font-serif text-2xl sm:text-3xl font-semibold text-[#1d2327] bg-white border border-[#8c8f94] rounded-[3px] focus:outline-none focus:border-[#2271b1]"
            />
            <div className="flex flex-wrap items-center gap-1.5 text-xs text-[#50575e]">
              <span className="font-semibold">Permalink:</span>
              <span className="font-mono text-[#646970]">/article/</span>
              <input
                type="text"
                value={slug}
                onChange={(e) => {
                  setSlugManuallyEdited(true);
                  setSlug(clientSlugify(e.target.value));
                }}
                placeholder="custom-url-slug"
                aria-label="Custom URL Slug"
                className="flex-1 min-w-[180px] max-w-sm px-2 py-0.5 font-mono text-xs bg-white border border-[#c3c4c7] rounded-[3px] focus:outline-none focus:border-[#2271b1]"
              />
            </div>
          </div>

          <div className="bg-white border border-[#c3c4c7]">
            <div className="flex flex-wrap items-center gap-1 p-2 bg-[#f6f7f7] border-b border-[#c3c4c7]">
              <ToolbarBtn label="Paragraph" onClick={() => exec('formatBlock', 'P')}><Pilcrow className="w-3.5 h-3.5" /></ToolbarBtn>
              <ToolbarBtn label="Heading 1" onClick={() => exec('formatBlock', 'H1')}><Heading1 className="w-4 h-4" /></ToolbarBtn>
              <ToolbarBtn label="Heading 2" onClick={() => exec('formatBlock', 'H2')}><Heading2 className="w-4 h-4" /></ToolbarBtn>
              <ToolbarBtn label="Heading 3" onClick={() => exec('formatBlock', 'H3')}><Heading3 className="w-4 h-4" /></ToolbarBtn>
              <span className="w-px h-5 bg-[#c3c4c7] mx-1" />
              <ToolbarBtn label="Bold" onClick={() => exec('bold')}><Bold className="w-3.5 h-3.5" /></ToolbarBtn>
              <ToolbarBtn label="Italic" onClick={() => exec('italic')}><Italic className="w-3.5 h-3.5" /></ToolbarBtn>
              <ToolbarBtn label="Underline" onClick={() => exec('underline')}><Underline className="w-3.5 h-3.5" /></ToolbarBtn>
              <span className="w-px h-5 bg-[#c3c4c7] mx-1" />
              <ToolbarBtn label="Bullet List" onClick={() => exec('insertUnorderedList')}><List className="w-3.5 h-3.5" /></ToolbarBtn>
              <ToolbarBtn label="Numbered List" onClick={() => exec('insertOrderedList')}><ListOrdered className="w-3.5 h-3.5" /></ToolbarBtn>
              <ToolbarBtn label="Blockquote" onClick={() => exec('formatBlock', 'BLOCKQUOTE')}><Quote className="w-3.5 h-3.5" /></ToolbarBtn>
              <span className="w-px h-5 bg-[#c3c4c7] mx-1" />
              <ToolbarBtn label="Insert Link" onClick={() => { captureSelection(); setShowLinkInput((s) => !s); }}><Link2 className="w-3.5 h-3.5" /></ToolbarBtn>
              <ToolbarBtn label="Add Media" onClick={() => { captureSelection(); setMediaPickerTarget('inline'); }}><ImageIcon className="w-3.5 h-3.5" /></ToolbarBtn>
              <span className="w-px h-5 bg-[#c3c4c7] mx-1" />
              <ToolbarBtn label="Undo" onClick={() => exec('undo')}><Undo2 className="w-3.5 h-3.5" /></ToolbarBtn>
              <ToolbarBtn label="Redo" onClick={() => exec('redo')}><Redo2 className="w-3.5 h-3.5" /></ToolbarBtn>
              <button
                type="button"
                onClick={() => {
                  if (!htmlMode) syncFromEditor();
                  setHtmlMode((prev) => !prev);
                }}
                className={`ml-auto inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium border rounded-[2px] cursor-pointer ${
                  htmlMode ? 'bg-[#1d2327] text-white border-[#1d2327]' : 'bg-white text-[#50575e] border-[#c3c4c7]'
                }`}
              >
                <Code className="w-3 h-3" />
                {htmlMode ? 'Visual' : 'Code'}
              </button>
            </div>

            {showLinkInput && (
              <form onSubmit={handleInsertLink} className="flex items-center gap-2 p-2 bg-[#f0f6fc] border-b border-[#c3c4c7]">
                <input
                  type="url"
                  required
                  value={linkUrl}
                  onChange={(e) => setLinkUrl(e.target.value)}
                  placeholder="https://example.com"
                  className="flex-1 px-2.5 py-1 text-xs bg-white border border-[#8c8f94] rounded-[3px]"
                />
                <button type="submit" className="px-3 py-1 text-xs font-semibold text-white bg-[#2271b1] rounded-[3px] cursor-pointer">Apply</button>
                <button type="button" onClick={() => setShowLinkInput(false)} className="text-xs text-[#50575e] px-2 cursor-pointer">Cancel</button>
              </form>
            )}

            {htmlMode ? (
              <textarea
                value={contentHtml}
                onChange={(e) => setContentHtml(e.target.value)}
                rows={18}
                className="w-full p-5 font-mono text-xs bg-white focus:outline-none leading-relaxed"
              />
            ) : (
              <div
                ref={editorRef}
                contentEditable
                suppressContentEditableWarning
                onInput={syncFromEditor}
                data-placeholder="Write your article here..."
                className="editor-surface min-h-[380px] p-5 text-[15px] bg-white"
              />
            )}

            <div className="px-4 py-1.5 bg-[#f6f7f7] border-t border-[#c3c4c7] flex justify-between text-[11px] font-mono tabular-nums text-[#646970]">
              <span>Word count: {words}</span>
              <span>Reading time: ~{readTime} min</span>
            </div>
          </div>

          {/* Excerpt Metabox */}
          <div className="bg-white border border-[#c3c4c7]">
            <div className="px-4 py-2 border-b border-[#c3c4c7] text-xs font-semibold text-[#1d2327]">Excerpt</div>
            <div className="p-4">
              <textarea
                rows={3}
                value={excerpt}
                onChange={(e) => setExcerpt(e.target.value)}
                placeholder="Write a concise summary displayed on article cards and search results."
                className="w-full p-2.5 text-sm border border-[#8c8f94] rounded-[3px] focus:outline-none focus:border-[#2271b1]"
              />
            </div>
          </div>

          {/* SEO Metabox */}
          <div className="bg-white border border-[#c3c4c7]">
            <div className="px-4 py-2 border-b border-[#c3c4c7] text-xs font-semibold text-[#1d2327]">
              SEO &amp; Social Metadata
            </div>
            <div className="p-4 space-y-4">
              <div className="p-3.5 bg-[#f6f7f7] border border-[#dcdcde] space-y-0.5">
                <p className="text-[11px] text-[#50575e] truncate">{window.location.origin}/article/{slug || 'post-slug'}</p>
                <p className="text-sm font-medium text-[#1a0dab] line-clamp-1">{effectiveSeoTitle}</p>
                <p className="text-xs text-[#4d5156] line-clamp-2">{effectiveMetaDesc}</p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                <div>
                  <div className="flex justify-between mb-1"><label className="font-semibold">SEO Title</label><span className="font-mono text-[#646970]">{seoTitle.length}/60</span></div>
                  <input value={seoTitle} onChange={(e) => setSeoTitle(e.target.value)} className="w-full px-2.5 py-1.5 border border-[#8c8f94] rounded-[3px]" />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Focus Keyword</label>
                  <input value={focusKeyword} onChange={(e) => setFocusKeyword(e.target.value)} className="w-full px-2.5 py-1.5 border border-[#8c8f94] rounded-[3px]" />
                </div>
              </div>
              <div className="text-xs">
                <div className="flex justify-between mb-1"><label className="font-semibold">Meta Description</label><span className="font-mono text-[#646970]">{metaDescription.length}/160</span></div>
                <textarea rows={2} value={metaDescription} onChange={(e) => setMetaDescription(e.target.value)} className="w-full p-2 border border-[#8c8f94] rounded-[3px]" />
              </div>
              {seoChecks.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-2 border-t border-[#f0f0f1] text-xs">
                  {seoChecks.map((check) => (
                    <div key={check.label} className={check.pass ? 'text-[#007017]' : 'text-[#996800]'}>
                      {check.pass ? 'Pass:' : 'Missing:'} {check.label}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right wp-admin Metabox Sidebar */}
        <aside className="xl:col-span-4 space-y-4">
          {/* Publish Metabox */}
          <div className="bg-white border border-[#c3c4c7]">
            <div className="px-4 py-2 border-b border-[#c3c4c7] text-xs font-semibold text-[#1d2327]">Publish</div>
            <div className="p-4 space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <span>Status: <strong className="capitalize">{status}</strong></span>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleSave('draft')}
                  className="px-2.5 py-1 font-medium text-[#2271b1] border border-[#2271b1] bg-[#f6f7f7] hover:bg-[#f0f0f1] rounded-[3px] cursor-pointer"
                >
                  {status === 'published' ? 'Unpublish' : 'Save Draft'}
                </button>
              </div>

              <label className="flex items-center gap-2 pt-2 border-t border-[#f0f0f1] cursor-pointer">
                <input type="checkbox" checked={isFeatured} onChange={(e) => setIsFeatured(e.target.checked)} />
                <span className="font-medium text-[#1d2327]">Stick to homepage (Featured)</span>
              </label>

              {/* Schedule Publication */}
              <div className="pt-2 border-t border-[#f0f0f1] space-y-2">
                <label className="flex items-center gap-1.5 font-semibold text-[#1d2327]">
                  <CalendarClock className="w-3.5 h-3.5 text-[#50575e]" />
                  Schedule Publication
                </label>
                <input
                  type="datetime-local"
                  value={scheduleInput}
                  onChange={(e) => setScheduleInput(e.target.value)}
                  className="w-full px-2 py-1.5 text-xs bg-white border border-[#8c8f94] rounded-[3px]"
                />
                {scheduleInput && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => handleSave('scheduled')}
                    className="w-full py-1.5 text-xs font-medium text-[#2271b1] border border-[#2271b1] bg-[#f0f6fc] hover:bg-[#e5effa] rounded-[3px] cursor-pointer"
                  >
                    Schedule Post
                  </button>
                )}
              </div>
            </div>
            <div className="px-4 py-3 bg-[#f6f7f7] border-t border-[#c3c4c7] flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={handlePreview}
                className="text-xs text-[#2271b1] hover:underline cursor-pointer"
              >
                Preview
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => handleSave('published')}
                className="px-4 py-1.5 text-xs font-semibold text-white bg-[#2271b1] hover:bg-[#135e96] disabled:opacity-60 rounded-[3px] cursor-pointer"
              >
                {saving ? 'Saving...' : status === 'published' ? 'Update' : 'Publish'}
              </button>
            </div>
          </div>

          {/* Categories Metabox */}
          <div className="bg-white border border-[#c3c4c7]">
            <div className="px-4 py-2 border-b border-[#c3c4c7] text-xs font-semibold text-[#1d2327]">Category</div>
            <div className="p-4">
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                aria-label="Category"
                className="w-full px-2.5 py-1.5 text-xs bg-white border border-[#8c8f94] rounded-[3px]"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Tags Metabox */}
          <div className="bg-white border border-[#c3c4c7]">
            <div className="px-4 py-2 border-b border-[#c3c4c7] text-xs font-semibold text-[#1d2327]">Tags</div>
            <div className="p-4 space-y-3">
              <div className="flex gap-1.5">
                <input
                  value={newTagName}
                  onChange={(e) => setNewTagName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddTag();
                    }
                  }}
                  placeholder="Add new tag"
                  className="flex-1 min-w-0 px-2 py-1 text-xs border border-[#8c8f94] rounded-[3px]"
                />
                <button
                  type="button"
                  onClick={handleAddTag}
                  className="px-2.5 py-1 text-xs border border-[#2271b1] text-[#2271b1] bg-[#f6f7f7] rounded-[3px] cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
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
                      className={`px-2 py-0.5 text-xs border rounded-[3px] cursor-pointer ${
                        active ? 'bg-[#2271b1] text-white border-[#2271b1]' : 'bg-[#f6f7f7] text-[#50575e] border-[#c3c4c7]'
                      }`}
                    >
                      {tag.name}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Featured Image Metabox */}
          <div className="bg-white border border-[#c3c4c7]">
            <div className="px-4 py-2 border-b border-[#c3c4c7] text-xs font-semibold text-[#1d2327]">Featured Image</div>
            <div className="p-4 space-y-2.5">
              {featuredImage ? (
                <>
                  <div className="aspect-[16/10] border border-[#dcdcde] bg-[#f0f0f1] overflow-hidden">
                    <SafeImage src={featuredImage} alt={featuredImageAlt || title} className="w-full h-full object-cover" />
                  </div>
                  <div className="flex justify-between text-xs">
                    <button type="button" onClick={() => setMediaPickerTarget('featured')} className="text-[#2271b1] hover:underline cursor-pointer">Replace image</button>
                    <button type="button" onClick={() => { setFeaturedImage(''); setFeaturedImageAlt(''); }} className="text-[#b32d2e] hover:underline cursor-pointer">Remove</button>
                  </div>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => setMediaPickerTarget('featured')}
                  className="w-full py-6 border border-dashed border-[#8c8f94] bg-[#f6f7f7] hover:border-[#2271b1] text-xs font-medium text-[#2271b1] cursor-pointer"
                >
                  Set featured image
                </button>
              )}
              <input
                value={featuredImage}
                onChange={(e) => setFeaturedImage(e.target.value)}
                placeholder="Or paste image URL"
                className="w-full px-2 py-1 text-xs border border-[#8c8f94] rounded-[3px]"
              />
              <input
                value={featuredImageAlt}
                onChange={(e) => setFeaturedImageAlt(e.target.value)}
                placeholder="Alt text for SEO"
                className="w-full px-2 py-1 text-xs border border-[#8c8f94] rounded-[3px]"
              />
            </div>
          </div>
        </aside>
      </div>

      {mediaPickerTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-[1000px] bg-white border border-[#c3c4c7] shadow-xl overflow-hidden">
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

function ToolbarBtn({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className="p-1.5 text-[#50575e] hover:bg-[#dcdcde] hover:text-[#1d2327] rounded-[2px] cursor-pointer"
    >
      {children}
    </button>
  );
}
