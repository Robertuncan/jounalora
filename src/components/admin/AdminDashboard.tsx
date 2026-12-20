import React, { useEffect, useState } from 'react';
import {
  ExternalLink,
  FileText,
  FolderOpen,
  Globe,
  Image as ImageIcon,
  Inbox,
  LayoutDashboard,
  LogOut,
  Menu,
  Plus,
  Search,
  Settings,
  Tag as TagIcon,
  Trash2,
  User,
  X,
} from 'lucide-react';
import type {
  AdminOverview,
  Article,
  Category,
  OwnerPublic,
  SiteSettings,
  Tag,
} from '../../types';
import { adminApi, setAuthToken } from '../../lib/api';
import { formatShortDate } from '../../lib/utils';
import { ArticleDetailPage } from '../public/ArticleDetailPage';
import { ArticleEditor } from './ArticleEditor';
import { MediaLibraryView } from './MediaLibraryView';
import { TaxonomyManager } from './TaxonomyManager';
import {
  InboxView,
  ProfileSettingsView,
  SeoSettingsView,
  WebsiteSettingsView,
} from './SettingsViews';

type AdminTab =
  | 'overview'
  | 'articles'
  | 'editor'
  | 'categories'
  | 'tags'
  | 'media'
  | 'inbox'
  | 'settings'
  | 'seo'
  | 'profile';

interface AdminDashboardProps {
  owner: OwnerPublic;
  settings: SiteSettings;
  onOwnerUpdated: (owner: OwnerPublic) => void;
  onPublicDataChanged: () => void;
  onLogout: () => void;
  onNavigatePublic: (path: string) => void;
}

export function AdminDashboard({
  owner,
  settings,
  onOwnerUpdated,
  onPublicDataChanged,
  onLogout,
  onNavigatePublic,
}: AdminDashboardProps) {
  const [tab, setTab] = useState<AdminTab>('overview');
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [articles, setArticles] = useState<Article[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [tags, setTags] = useState<Tag[]>([]);
  const [editingArticleId, setEditingArticleId] = useState<string | null>(null);
  const [previewArticle, setPreviewArticle] = useState<Article | null>(null);

  const [statusFilter, setStatusFilter] = useState<'all' | 'published' | 'draft'>('all');
  const [catFilter, setCatFilter] = useState('');
  const [searchFilter, setSearchFilter] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const refreshCore = async () => {
    try {
      const [ov, cats, tgs] = await Promise.all([
        adminApi.overview(),
        adminApi.listCategories(),
        adminApi.listTags(),
      ]);
      setOverview(ov);
      setCategories(cats.categories);
      setTags(tgs.tags);
    } catch {
      // handled gracefully on view
    }
  };

  const refreshArticles = async () => {
    try {
      const res = await adminApi.listArticles({
        status: statusFilter,
        categoryId: catFilter || undefined,
        search: searchFilter.trim() || undefined,
      });
      setArticles(res.articles);
    } catch {
      setArticles([]);
    }
  };

  useEffect(() => {
    refreshCore();
  }, []);

  useEffect(() => {
    if (tab === 'articles') {
      refreshArticles();
    }
  }, [tab, statusFilter, catFilter, searchFilter]);

  const handleOpenNew = () => {
    setEditingArticleId(null);
    setTab('editor');
    setSidebarOpen(false);
  };

  const handleOpenEdit = (id: string) => {
    setEditingArticleId(id);
    setTab('editor');
    setSidebarOpen(false);
  };

  const handleToggleStatus = async (article: Article) => {
    const next = article.status === 'published' ? 'draft' : 'published';
    try {
      await adminApi.setArticleStatus(article.id, next);
      setNotice(
        next === 'published'
          ? `Published “${article.title}”. It is now live and indexed in sitemap.xml.`
          : `Unpublished “${article.title}” back to Draft.`
      );
      await Promise.all([refreshArticles(), refreshCore()]);
      onPublicDataChanged();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Status update failed.');
    }
  };

  const handleDeleteArticle = async (article: Article) => {
    try {
      await adminApi.deleteArticle(article.id);
      setConfirmDeleteId(null);
      setNotice(`Deleted “${article.title}”.`);
      await Promise.all([refreshArticles(), refreshCore()]);
      onPublicDataChanged();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  const handleSignOut = () => {
    setAuthToken(null);
    onLogout();
  };

  const navItems: Array<{ id: AdminTab; label: string; icon: React.ComponentType<{ className?: string }>; badge?: number }> = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'articles', label: 'Articles', icon: FileText, badge: overview?.totalArticles },
    { id: 'categories', label: 'Categories', icon: FolderOpen },
    { id: 'tags', label: 'Tags', icon: TagIcon },
    { id: 'media', label: 'Media Library', icon: ImageIcon },
    { id: 'inbox', label: 'Inbox & Subs', icon: Inbox, badge: overview?.unreadMessages || undefined },
    { id: 'settings', label: 'Website Settings', icon: Settings },
    { id: 'seo', label: 'SEO Settings', icon: Globe },
    { id: 'profile', label: 'Admin Profile', icon: User },
  ];

  // Full-screen in-app preview overlay
  if (previewArticle) {
    return (
      <div className="min-h-screen bg-white">
        <ArticleDetailPage
          slug={previewArticle.slug}
          settings={settings}
          previewArticle={previewArticle}
          onClosePreview={() => setPreviewArticle(null)}
          onNavigate={() => {}}
        />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F8F9FA] flex">
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* WordPress-style Dark Sidebar */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-50 h-screen w-[248px] bg-[#14181F] text-[#E5E7EB] flex flex-col shrink-0 transition-transform duration-200 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="h-16 px-5 border-b border-white/10 flex items-center justify-between">
          <button
            type="button"
            onClick={() => onNavigatePublic('/')}
            className="font-serif text-lg font-bold tracking-tight text-white hover:text-[#93C5FD] transition-colors cursor-pointer"
          >
            {settings.siteName}
          </button>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden text-white/70 hover:text-white cursor-pointer"
            aria-label="Close sidebar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3">
          <button
            type="button"
            onClick={handleOpenNew}
            className="w-full min-h-[38px] inline-flex items-center justify-center gap-2 px-3 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-[#2547A8] rounded-sm cursor-pointer transition-colors"
          >
            <Plus className="w-4 h-4" />
            New Article
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-2 py-2 space-y-0.5" aria-label="Admin navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id || (item.id === 'articles' && tab === 'editor');
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setTab(item.id);
                  setSidebarOpen(false);
                  setNotice(null);
                }}
                className={`w-full flex items-center justify-between px-3 py-2.5 text-xs font-medium rounded-sm transition-colors cursor-pointer ${
                  active
                    ? 'bg-white/12 text-white'
                    : 'text-[#CBD5E1] hover:bg-white/6 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="w-4 h-4 opacity-80" />
                  {item.label}
                </span>
                {item.badge !== undefined && item.badge > 0 && (
                  <span className="font-mono text-[11px] tabular-nums text-[#93C5FD]">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-white/10 space-y-3 text-xs">
          <div className="truncate">
            <p className="font-semibold text-white truncate">{owner.name}</p>
            <p className="text-[11px] text-[#94A3B8] truncate">{owner.email}</p>
          </div>
          <div className="flex items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={() => onNavigatePublic('/')}
              className="inline-flex items-center gap-1 text-[#CBD5E1] hover:text-white cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              View Site
            </button>
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex items-center gap-1 text-[#FCA5A5] hover:text-white cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Workspace */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-16 bg-white border-b border-[#E5E7EB] px-5 sm:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 -ml-2 text-[#111827] cursor-pointer"
              aria-label="Open sidebar"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="text-xs text-[#6B7280] truncate">
              Admin Desk /{' '}
              <span className="font-semibold text-[#111827] capitalize">
                {tab === 'editor' ? (editingArticleId ? 'Edit Article' : 'New Article') : tab}
              </span>
            </span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <a
              href="/sitemap.xml"
              target="_blank"
              rel="noopener noreferrer"
              className="hidden sm:inline-flex items-center gap-1 text-xs font-medium text-[#4B5563] hover:text-[#1E3A8A]"
            >
              Sitemap
            </a>
            <button
              type="button"
              onClick={() => onNavigatePublic('/')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#111827] border border-[#D1D5DB] hover:border-[#111827] rounded-sm cursor-pointer whitespace-nowrap"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Live Website
            </button>
          </div>
        </header>

        <main className="flex-1 p-5 sm:p-8 max-w-[1280px] w-full">
          {notice && (
            <div className="mb-5 p-3 text-xs bg-[#F0FDF4] border border-[#BBF7D0] text-[#166534] flex items-center justify-between rounded-sm">
              <span>{notice}</span>
              <button type="button" onClick={() => setNotice(null)} className="cursor-pointer">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {tab === 'overview' && (
            <div className="space-y-8">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <h1 className="text-2xl font-semibold text-[#111827]">
                    Welcome back, {owner.name}
                  </h1>
                  <p className="text-xs text-[#6B7280] mt-1">
                    Complete owner overview for {settings.siteName}.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleOpenNew}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#171614] hover:bg-[#1E3A8A] rounded-sm cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Write New Article
                </button>
              </div>

              {/* Tabular KPI Strip */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <KpiCard label="Published Articles" value={overview?.totalPublished ?? 0} />
                <KpiCard label="Draft Articles" value={overview?.totalDrafts ?? 0} />
                <KpiCard label="Total Article Views" value={overview?.totalViews ?? 0} />
                <KpiCard label="Newsletter Subscribers" value={overview?.totalSubscribers ?? 0} />
                <KpiCard label="Categories" value={overview?.totalCategories ?? 0} />
                <KpiCard label="Tags" value={overview?.totalTags ?? 0} />
                <KpiCard label="Media Files" value={overview?.totalMedia ?? 0} />
                <KpiCard label="Unread Messages" value={overview?.unreadMessages ?? 0} />
              </div>

              {/* Recent Articles */}
              <div className="bg-white border border-[#E5E7EB]">
                <div className="px-5 py-4 border-b border-[#E5E7EB] flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-[#111827]">Recent Articles</h2>
                  <button
                    type="button"
                    onClick={() => setTab('articles')}
                    className="text-xs font-medium text-[#1E3A8A] hover:underline cursor-pointer"
                  >
                    Manage all
                  </button>
                </div>
                {!overview || overview.recentArticles.length === 0 ? (
                  <div className="p-10 text-center space-y-3">
                    <p className="text-sm font-medium text-[#111827]">No articles created yet</p>
                    <p className="text-xs text-[#6B7280] max-w-md mx-auto">
                      Your database starts completely clean with zero sample articles. Click below to write your first draft or publish your opening essay.
                    </p>
                    <button
                      type="button"
                      onClick={handleOpenNew}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-[#172E6E] rounded-sm cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Create First Article
                    </button>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-sm">
                      <thead>
                        <tr className="border-b border-[#E5E7EB] bg-[#F9FAFB] text-xs font-semibold text-[#4B5563]">
                          <th className="py-2.5 px-5">Title</th>
                          <th className="py-2.5 px-4">Category</th>
                          <th className="py-2.5 px-4">Status</th>
                          <th className="py-2.5 px-4 text-right">Updated</th>
                          <th className="py-2.5 px-5 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F3F4F6]">
                        {overview.recentArticles.map((art) => (
                          <tr key={art.id} className="hover:bg-[#F9FAFB]">
                            <td className="py-3 px-5 font-medium text-[#111827]">{art.title}</td>
                            <td className="py-3 px-4 text-xs text-[#4B5563]">{art.category?.name || '—'}</td>
                            <td className="py-3 px-4 text-xs font-medium">
                              <span className={art.status === 'published' ? 'text-[#166534]' : 'text-[#92400E]'}>
                                {art.status === 'published' ? 'Published' : 'Draft'}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-right font-mono text-xs tabular-nums text-[#6B7280]">
                              {formatShortDate(art.updatedAt)}
                            </td>
                            <td className="py-3 px-5 text-right">
                              <button
                                type="button"
                                onClick={() => handleOpenEdit(art.id)}
                                className="text-xs font-medium text-[#1E3A8A] hover:underline cursor-pointer"
                              >
                                Edit
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'articles' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="text-xl font-semibold text-[#111827]">Articles</h2>
                  <p className="text-xs text-[#6B7280] mt-0.5">
                    Create, edit, publish, unpublish, and permanently delete articles.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleOpenNew}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#171614] hover:bg-[#1E3A8A] rounded-sm cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  New Article
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-1 p-1 bg-[#E5E7EB]/60 rounded-sm">
                  {(['all', 'published', 'draft'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setStatusFilter(st)}
                      className={`px-3 py-1.5 text-xs font-semibold capitalize rounded-sm cursor-pointer ${
                        statusFilter === st ? 'bg-white text-[#111827]' : 'text-[#4B5563]'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={catFilter}
                    onChange={(e) => setCatFilter(e.target.value)}
                    aria-label="Filter by category"
                    className="min-h-[36px] px-2.5 text-xs bg-white border border-[#D1D5DB] rounded-sm"
                  >
                    <option value="">All Categories</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-[#6B7280] absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="search"
                      value={searchFilter}
                      onChange={(e) => setSearchFilter(e.target.value)}
                      placeholder="Filter articles..."
                      className="min-h-[36px] pl-8 pr-3 text-xs bg-white border border-[#D1D5DB] rounded-sm focus:outline-none focus:border-[#1E3A8A]"
                    />
                  </div>
                </div>
              </div>

              <div className="bg-white border border-[#E5E7EB] overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-[#E5E7EB] bg-[#F9FAFB] text-xs font-semibold text-[#4B5563]">
                      <th className="py-3 px-4">Title</th>
                      <th className="py-3 px-4">Category</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Views</th>
                      <th className="py-3 px-4 text-right">Date</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F3F4F6]">
                    {articles.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-10 px-4 text-center text-xs text-[#6B7280]">
                          No articles match this filter.
                        </td>
                      </tr>
                    ) : (
                      articles.map((art) => (
                        <tr key={art.id} className="hover:bg-[#F9FAFB]">
                          <td className="py-3 px-4">
                            <p className="font-medium text-[#111827]">
                              {art.title}
                              {art.isFeatured && (
                                <span className="ml-2 text-[11px] font-semibold text-[#1E3A8A]">Featured</span>
                              )}
                            </p>
                            <p className="text-[11px] font-mono text-[#6B7280]">/article/{art.slug}</p>
                          </td>
                          <td className="py-3 px-4 text-xs text-[#4B5563] whitespace-nowrap">
                            {art.category?.name || '—'}
                          </td>
                          <td className="py-3 px-4 text-xs font-medium whitespace-nowrap">
                            <span className={art.status === 'published' ? 'text-[#166534]' : 'text-[#92400E]'}>
                              {art.status === 'published' ? 'Published' : 'Draft'}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right font-mono text-xs tabular-nums text-[#4B5563]">
                            {art.viewCount.toLocaleString()}
                          </td>
                          <td className="py-3 px-4 text-right font-mono text-xs tabular-nums text-[#6B7280] whitespace-nowrap">
                            {formatShortDate(art.publishedAt || art.updatedAt)}
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            {confirmDeleteId === art.id ? (
                              <div className="inline-flex items-center gap-2 text-xs">
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="text-[#4B5563] hover:underline cursor-pointer"
                                >
                                  Cancel
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteArticle(art)}
                                  className="text-[#DC2626] font-semibold hover:underline cursor-pointer"
                                >
                                  Delete
                                </button>
                              </div>
                            ) : (
                              <div className="inline-flex items-center gap-3 text-xs">
                                <button
                                  type="button"
                                  onClick={() => handleOpenEdit(art.id)}
                                  className="font-medium text-[#1E3A8A] hover:underline cursor-pointer"
                                >
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleToggleStatus(art)}
                                  className="font-medium text-[#374151] hover:underline cursor-pointer"
                                >
                                  {art.status === 'published' ? 'Unpublish' : 'Publish'}
                                </button>
                                {art.status === 'published' && (
                                  <button
                                    type="button"
                                    onClick={() => onNavigatePublic(`/article/${encodeURIComponent(art.slug)}`)}
                                    className="text-[#4B5563] hover:underline cursor-pointer"
                                  >
                                    View
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(art.id)}
                                  className="text-[#DC2626] hover:underline cursor-pointer"
                                  aria-label={`Delete ${art.title}`}
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'editor' && (
            <ArticleEditor
              articleId={editingArticleId}
              categories={categories}
              tags={tags}
              authorName={owner.name}
              siteName={settings.siteName}
              onBack={() => {
                setTab('articles');
                refreshArticles();
                refreshCore();
              }}
              onSaved={() => {
                refreshCore();
                onPublicDataChanged();
              }}
              onPreview={(art) => setPreviewArticle(art)}
              onTaxonomyChanged={() => {
                refreshCore();
                onPublicDataChanged();
              }}
            />
          )}

          {tab === 'categories' && (
            <TaxonomyManager
              mode="categories"
              onChanged={() => {
                refreshCore();
                onPublicDataChanged();
              }}
            />
          )}

          {tab === 'tags' && (
            <TaxonomyManager
              mode="tags"
              onChanged={() => {
                refreshCore();
                onPublicDataChanged();
              }}
            />
          )}

          {tab === 'media' && <MediaLibraryView onChanged={refreshCore} />}

          {tab === 'inbox' && <InboxView onChanged={refreshCore} />}

          {tab === 'settings' && <WebsiteSettingsView onUpdated={onPublicDataChanged} />}

          {tab === 'seo' && <SeoSettingsView onUpdated={onPublicDataChanged} />}

          {tab === 'profile' && (
            <ProfileSettingsView
              owner={owner}
              onOwnerUpdated={(updated) => {
                onOwnerUpdated(updated);
                onPublicDataChanged();
              }}
            />
          )}
        </main>
      </div>
    </div>
  );
}

function KpiCard({ label, value }: { label: string; value: number }) {
  return (
    <div className="bg-white border border-[#E5E7EB] p-5 space-y-1">
      <p className="text-xs text-[#6B7280]">{label}</p>
      <p className="text-2xl font-semibold font-mono tabular-nums text-[#111827]">
        {value.toLocaleString()}
      </p>
    </div>
  );
}
