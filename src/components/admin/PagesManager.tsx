import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bold,
  Code,
  ExternalLink,
  Heading2,
  Heading3,
  Italic,
  List,
  ListOrdered,
  Plus,
  Quote,
  Trash2,
} from 'lucide-react';
import type { SitePage } from '../../types';
import { adminApi } from '../../lib/api';
import { clientSlugify, formatShortDate } from '../../lib/utils';
import { sanitizeArticleHtml } from '../../lib/sanitize';

interface PagesManagerProps {
  initialMode: 'list' | 'new';
  onNavigatePublic: (path: string) => void;
  onChanged: () => void;
}

export function PagesManager({ initialMode, onNavigatePublic, onChanged }: PagesManagerProps) {
  const [pages, setPages] = useState<SitePage[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<SitePage | 'new' | null>(initialMode === 'new' ? 'new' : null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const res = await adminApi.listPages();
      setPages(res.pages);
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Failed to load pages.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  useEffect(() => {
    if (initialMode === 'new') setEditing('new');
    else setEditing(null);
  }, [initialMode]);

  const handleDelete = async (page: SitePage) => {
    try {
      await adminApi.deletePage(page.id);
      setConfirmDeleteId(null);
      setNotice({ type: 'success', text: `Deleted page “${page.title}”.` });
      await load();
      onChanged();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Could not delete page.' });
    }
  };

  const getPublicPath = (p: SitePage) => {
    if (p.systemKey === 'about') return '/about';
    if (p.systemKey === 'contact') return '/contact';
    if (p.systemKey === 'privacy-policy') return '/privacy-policy';
    if (p.systemKey === 'terms') return '/terms';
    return `/page/${encodeURIComponent(p.slug)}`;
  };

  if (editing) {
    return (
      <PageEditor
        initialPage={editing === 'new' ? null : editing}
        onBack={() => {
          setEditing(null);
          load();
        }}
        onSaved={() => {
          load();
          onChanged();
        }}
      />
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h1 className="text-[23px] font-normal text-[#1d2327]">Pages</h1>
          <button
            type="button"
            onClick={() => setEditing('new')}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-[13px] font-medium text-[#2271b1] border border-[#2271b1] bg-[#f6f7f7] hover:bg-[#f0f0f1] rounded-[3px] cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Add New Page
          </button>
        </div>
        <span className="text-xs text-[#646970] tabular-nums">{pages.length} items</span>
      </div>

      {notice && (
        <div className={`px-3 py-2 text-xs bg-white border-l-4 shadow-xs ${notice.type === 'success' ? 'border-l-[#00a32a]' : 'border-l-[#d63638]'}`}>
          {notice.text}
        </div>
      )}

      <div className="bg-white border border-[#c3c4c7] overflow-x-auto">
        <table className="w-full text-left border-collapse text-[13px]">
          <thead>
            <tr className="border-b border-[#c3c4c7] bg-white text-[#1d2327] font-normal">
              <th className="py-2.5 px-4 font-semibold">Title</th>
              <th className="py-2.5 px-4 font-semibold">Author</th>
              <th className="py-2.5 px-4 font-semibold">URL</th>
              <th className="py-2.5 px-4 font-semibold">Status</th>
              <th className="py-2.5 px-4 font-semibold text-right">Date</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#f0f0f1]">
            {loading ? (
              <tr>
                <td colSpan={5} className="py-8 text-center text-xs text-[#646970]">Loading pages...</td>
              </tr>
            ) : (
              pages.map((p, idx) => (
                <tr key={p.id} className={idx % 2 === 0 ? 'bg-[#f6f7f7]/60' : 'bg-white'}>
                  <td className="py-3 px-4">
                    <button
                      type="button"
                      onClick={() => setEditing(p)}
                      className="font-semibold text-[#2271b1] hover:text-[#135e96] cursor-pointer text-left"
                    >
                      {p.title}
                    </button>
                    {p.isSystem && (
                      <span className="ml-2 text-xs text-[#50575e]">— System Page</span>
                    )}
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#646970]">
                      <button type="button" onClick={() => setEditing(p)} className="text-[#2271b1] hover:underline cursor-pointer">Edit</button>
                      <span>|</span>
                      <button
                        type="button"
                        onClick={() => onNavigatePublic(getPublicPath(p))}
                        className="inline-flex items-center gap-0.5 text-[#2271b1] hover:underline cursor-pointer"
                      >
                        View <ExternalLink className="w-3 h-3" />
                      </button>
                      {!p.isSystem && (
                        <>
                          <span>|</span>
                          {confirmDeleteId === p.id ? (
                            <span className="inline-flex items-center gap-1.5">
                              <button type="button" onClick={() => setConfirmDeleteId(null)} className="hover:underline cursor-pointer">Cancel</button>
                              <button type="button" onClick={() => handleDelete(p)} className="text-[#b32d2e] font-semibold hover:underline cursor-pointer">Confirm Delete</button>
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(p.id)}
                              className="inline-flex items-center gap-0.5 text-[#b32d2e] hover:underline cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" /> Trash
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </td>
                  <td className="py-3 px-4 text-xs text-[#50575e]">{p.authorName}</td>
                  <td className="py-3 px-4 font-mono text-xs text-[#50575e]">{getPublicPath(p)}</td>
                  <td className="py-3 px-4 text-xs">
                    <span className={p.status === 'published' ? 'text-[#007017] font-medium' : 'text-[#996800] font-medium'}>
                      {p.status === 'published' ? 'Published' : 'Draft'}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right text-xs font-mono tabular-nums text-[#50575e]">
                    {formatShortDate(p.updatedAt)}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function PageEditor({
  initialPage,
  onBack,
  onSaved,
}: {
  initialPage: SitePage | null;
  onBack: () => void;
  onSaved: () => void;
}) {
  const editorRef = useRef<HTMLDivElement>(null);
  const [id, setId] = useState<string | null>(initialPage?.id || null);
  const [title, setTitle] = useState(initialPage?.title || '');
  const [slug, setSlug] = useState(initialPage?.slug || '');
  const [excerpt, setExcerpt] = useState(initialPage?.excerpt || '');
  const [contentHtml, setContentHtml] = useState(initialPage?.contentHtml || '');
  const [htmlMode, setHtmlMode] = useState(false);
  const [status, setStatus] = useState<'draft' | 'published'>(initialPage?.status || 'published');
  const [seoTitle, setSeoTitle] = useState(initialPage?.seoTitle || '');
  const [metaDescription, setMetaDescription] = useState(initialPage?.metaDescription || '');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    if (!htmlMode && editorRef.current && editorRef.current.innerHTML !== contentHtml) {
      editorRef.current.innerHTML = sanitizeArticleHtml(contentHtml);
    }
  }, [htmlMode]);

  const exec = (cmd: string, val?: string) => {
    if (htmlMode || !editorRef.current) return;
    editorRef.current.focus();
    document.execCommand(cmd, false, val);
    setContentHtml(editorRef.current.innerHTML);
  };

  const handleSave = async (targetStatus: 'draft' | 'published') => {
    if (!title.trim()) {
      setFeedback({ type: 'error', text: 'Page title is required.' });
      return;
    }
    const finalHtml = htmlMode ? contentHtml : editorRef.current?.innerHTML ?? contentHtml;
    setSaving(true);
    setFeedback(null);
    try {
      const payload = {
        title: title.trim(),
        slug: slug.trim() || clientSlugify(title),
        excerpt: excerpt.trim(),
        contentHtml: finalHtml,
        status: targetStatus,
        seoTitle: seoTitle.trim(),
        metaDescription: metaDescription.trim(),
      };
      const res = id
        ? await adminApi.updatePage(id, payload)
        : await adminApi.createPage(payload);
      setId(res.page.id);
      setSlug(res.page.slug);
      setStatus(res.page.status);
      setFeedback({
        type: 'success',
        text: targetStatus === 'published' ? 'Page published and added to sitemap.xml.' : 'Page saved as draft.',
      });
      onSaved();
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Save failed.' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs border border-[#c3c4c7] bg-white hover:bg-[#f0f0f1] rounded-[3px] cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> All Pages
          </button>
          <h1 className="text-[21px] font-normal text-[#1d2327]">
            {id ? 'Edit Page' : 'Add New Page'}
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={saving}
            onClick={() => handleSave('draft')}
            className="px-3 py-1.5 text-xs font-medium text-[#2271b1] border border-[#2271b1] bg-[#f6f7f7] hover:bg-[#f0f0f1] rounded-[3px] cursor-pointer"
          >
            Save Draft
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => handleSave('published')}
            className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#2271b1] hover:bg-[#135e96] rounded-[3px] cursor-pointer"
          >
            {saving ? 'Saving...' : status === 'published' && id ? 'Update Page' : 'Publish Page'}
          </button>
        </div>
      </div>

      {feedback && (
        <div className={`px-3 py-2 text-xs bg-white border-l-4 ${feedback.type === 'success' ? 'border-l-[#00a32a]' : 'border-l-[#d63638]'}`}>
          {feedback.text}
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <div className="xl:col-span-8 space-y-4">
          <input
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              if (!id && !initialPage?.isSystem) setSlug(clientSlugify(e.target.value));
            }}
            placeholder="Add page title"
            className="w-full px-3 py-2 text-xl bg-white border border-[#8c8f94] rounded-[3px] focus:outline-none focus:border-[#2271b1]"
          />
          {!initialPage?.isSystem && (
            <div className="flex items-center gap-1.5 text-xs text-[#50575e]">
              <span>Permalink:</span>
              <span className="font-mono text-[#646970]">/page/</span>
              <input
                value={slug}
                onChange={(e) => setSlug(clientSlugify(e.target.value))}
                className="px-2 py-1 text-xs font-mono bg-white border border-[#c3c4c7] rounded-[3px]"
              />
            </div>
          )}

          <div className="bg-white border border-[#c3c4c7]">
            <div className="flex flex-wrap items-center gap-1 p-2 bg-[#f6f7f7] border-b border-[#c3c4c7]">
              <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => exec('formatBlock', 'H2')} className="p-1.5 hover:bg-[#dcdcde] rounded-[2px] cursor-pointer" title="Heading 2"><Heading2 className="w-4 h-4" /></button>
              <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => exec('formatBlock', 'H3')} className="p-1.5 hover:bg-[#dcdcde] rounded-[2px] cursor-pointer" title="Heading 3"><Heading3 className="w-4 h-4" /></button>
              <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => exec('bold')} className="p-1.5 hover:bg-[#dcdcde] rounded-[2px] cursor-pointer" title="Bold"><Bold className="w-3.5 h-3.5" /></button>
              <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => exec('italic')} className="p-1.5 hover:bg-[#dcdcde] rounded-[2px] cursor-pointer" title="Italic"><Italic className="w-3.5 h-3.5" /></button>
              <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => exec('insertUnorderedList')} className="p-1.5 hover:bg-[#dcdcde] rounded-[2px] cursor-pointer" title="Bullet list"><List className="w-3.5 h-3.5" /></button>
              <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => exec('insertOrderedList')} className="p-1.5 hover:bg-[#dcdcde] rounded-[2px] cursor-pointer" title="Numbered list"><ListOrdered className="w-3.5 h-3.5" /></button>
              <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => exec('formatBlock', 'BLOCKQUOTE')} className="p-1.5 hover:bg-[#dcdcde] rounded-[2px] cursor-pointer" title="Quote"><Quote className="w-3.5 h-3.5" /></button>
              <button
                type="button"
                onClick={() => {
                  if (!htmlMode && editorRef.current) setContentHtml(editorRef.current.innerHTML);
                  setHtmlMode((v) => !v);
                }}
                className="ml-auto inline-flex items-center gap-1 px-2 py-1 text-xs bg-white border border-[#c3c4c7] rounded-[2px] cursor-pointer"
              >
                <Code className="w-3 h-3" /> {htmlMode ? 'Visual' : 'Code'}
              </button>
            </div>
            {htmlMode ? (
              <textarea
                rows={14}
                value={contentHtml}
                onChange={(e) => setContentHtml(e.target.value)}
                className="w-full p-4 font-mono text-xs focus:outline-none"
              />
            ) : (
              <div
                ref={editorRef}
                contentEditable
                suppressContentEditableWarning
                onInput={() => {
                  if (editorRef.current) setContentHtml(editorRef.current.innerHTML);
                }}
                data-placeholder="Write page content here..."
                className="editor-surface min-h-[320px] p-5 text-[15px]"
              />
            )}
          </div>
        </div>

        <aside className="xl:col-span-4 space-y-4">
          <div className="bg-white border border-[#c3c4c7]">
            <div className="px-3.5 py-2 border-b border-[#c3c4c7] text-xs font-semibold text-[#1d2327]">Page Summary &amp; SEO</div>
            <div className="p-3.5 space-y-3 text-xs">
              <div>
                <label className="block font-medium text-[#1d2327] mb-1">Excerpt / Headline</label>
                <textarea rows={2} value={excerpt} onChange={(e) => setExcerpt(e.target.value)} className="w-full p-2 border border-[#8c8f94] rounded-[3px]" />
              </div>
              <div>
                <label className="block font-medium text-[#1d2327] mb-1">SEO Title</label>
                <input value={seoTitle} onChange={(e) => setSeoTitle(e.target.value)} className="w-full px-2 py-1.5 border border-[#8c8f94] rounded-[3px]" />
              </div>
              <div>
                <label className="block font-medium text-[#1d2327] mb-1">Meta Description</label>
                <textarea rows={3} value={metaDescription} onChange={(e) => setMetaDescription(e.target.value)} className="w-full p-2 border border-[#8c8f94] rounded-[3px]" />
              </div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
