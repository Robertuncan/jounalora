import React, { useEffect, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  ExternalLink,
  FilePlus2,
  FileText,
  Gauge,
  Globe,
  Home,
  Image as ImageIcon,
  LogOut,
  Menu,
  MessageSquare,
  Paintbrush,
  Plug,
  Plus,
  Search,
  Settings,
  Trash2,
  User,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import type {
  ActivityEvent,
  AdminOverview,
  Article,
  Category,
  OwnerPublic,
  PluginSettings,
  SiteSettings,
  Tag,
} from '../../types';
import { adminApi, setAuthToken } from '../../lib/api';
import { formatShortDate } from '../../lib/utils';
import { ArticleDetailPage } from '../public/ArticleDetailPage';
import { ArticleEditor } from './ArticleEditor';
import { MediaLibraryView } from './MediaLibraryView';
import { TaxonomyManager } from './TaxonomyManager';
import { PagesManager } from './PagesManager';
import { CommentsManager } from './CommentsManager';
import { AppearanceManager } from './AppearanceManager';
import { PluginsManager, ToolsManager, UsersManager } from './PluginsUsersTools';
import {
  ProfileSettingsView,
  SeoSettingsView,
  WebsiteSettingsView,
} from './SettingsViews';

type AdminRoute =
  | 'dashboard'
  | 'posts-all'
  | 'posts-new'
  | 'posts-categories'
  | 'posts-tags'
  | 'media-all'
  | 'media-new'
  | 'pages-all'
  | 'pages-new'
  | 'comments'
  | 'appearance-themes'
  | 'appearance-menus'
  | 'appearance-customize'
  | 'plugins'
  | 'seo'
  | 'users'
  | 'tools'
  | 'settings'
  | 'profile';

interface AdminDashboardProps {
  owner: OwnerPublic;
  settings: SiteSettings;
  plugins: PluginSettings;
  onOwnerUpdated: (owner: OwnerPublic) => void;
  onPublicDataChanged: () => void;
  onLogout: () => void;
  onNavigatePublic: (path: string) => void;
}

export function AdminDashboard({
  owner,
  settings,
  plugins,
  onOwnerUpdated,
  onPublicDataChanged,
  onLogout,
  onNavigatePublic,
}: AdminDashboardProps) {
  const [route, setRoute] = useState<AdminRoute>('dashboard');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({
    posts: true,
    media: false,
    pages: false,
    appearance: false,
  });
  const [newMenuOpen, setNewMenuOpen] = useState(false);

  const [overview, setOverview] = useState<(AdminOverview & { activity: ActivityEvent[] }) | null>(null);
  const [articles, setArticles] = useState<Article[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [tags, setTags] = useState<Tag[]>([]);
  const [editingArticleId, setEditingArticleId] = useState<string | null>(null);
  const [previewArticle, setPreviewArticle] = useState<Article | null>(null);

  // Posts filters
  const [statusFilter, setStatusFilter] = useState<'all' | 'published' | 'draft' | 'scheduled'>('all');
  const [catFilter, setCatFilter] = useState('');
  const [searchFilter, setSearchFilter] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Quick Draft widget state
  const [qdTitle, setQdTitle] = useState('');
  const [qdContent, setQdContent] = useState('');
  const [qdSaving, setQdSaving] = useState(false);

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
      // handled gracefully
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
    if (route === 'posts-all') refreshArticles();
  }, [route, statusFilter, catFilter, searchFilter]);

  const go = (next: AdminRoute) => {
    if (next === 'posts-new') setEditingArticleId(null);
    setRoute(next);
    setSidebarOpen(false);
    setNewMenuOpen(false);
    setNotice(null);
  };

  const toggleGroup = (key: string) => {
    setOpenGroups((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleEditPost = (id: string) => {
    setEditingArticleId(id);
    setRoute('posts-new');
    setSidebarOpen(false);
  };

  const handleQuickDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!qdTitle.trim()) return;
    setQdSaving(true);
    try {
      await adminApi.createArticle({
        title: qdTitle.trim(),
        contentHtml: qdContent.trim() ? `<p>${qdContent.trim().replace(/\n+/g, '</p><p>')}</p>` : '',
        categoryId: categories[0]?.id || '',
        status: 'draft',
      });
      setQdTitle('');
      setQdContent('');
      setNotice('Quick Draft saved under Posts → All Posts.');
      await refreshCore();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Failed to save draft.');
    } finally {
      setQdSaving(false);
    }
  };

  const handleTogglePostStatus = async (art: Article) => {
    const next = art.status === 'published' ? 'draft' : 'published';
    try {
      await adminApi.setArticleStatus(art.id, next);
      setNotice(
        next === 'published'
          ? `Published “${art.title}” — live on website and in /sitemap.xml.`
          : `Unpublished “${art.title}” to Draft.`
      );
      await Promise.all([refreshArticles(), refreshCore()]);
      onPublicDataChanged();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Status update failed.');
    }
  };

  const handleDeletePost = async (art: Article) => {
    try {
      await adminApi.deleteArticle(art.id);
      setConfirmDeleteId(null);
      setNotice(`Deleted “${art.title}”.`);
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

  if (previewArticle) {
    return (
      <div className="min-h-screen bg-white">
        <ArticleDetailPage
          slug={previewArticle.slug}
          settings={settings}
          plugins={plugins}
          previewArticle={previewArticle}
          onClosePreview={() => setPreviewArticle(null)}
          onNavigate={() => {}}
        />
      </div>
    );
  }

  const maxMonthly = Math.max(
    1,
    ...(overview?.monthlyPublishing.map((m) => Math.max(m.published, m.drafts)) || [1])
  );

  return (
    <div className="min-h-screen bg-[#f0f0f1] text-[#3c434a] flex flex-col">
      {/* Authentic WordPress Top Admin Bar (#1d2327) */}
      <header className="sticky top-0 z-50 h-9 bg-[#1d2327] text-[#f0f0f1] px-3 flex items-center justify-between text-[13px] select-none shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => setSidebarOpen((v) => !v)}
            className="lg:hidden p-1 text-[#c3c4c7] hover:text-white cursor-pointer"
            aria-label="Toggle admin menu"
          >
            <Menu className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => onNavigatePublic('/')}
            className="inline-flex items-center gap-1.5 px-2 h-9 hover:bg-[#2c3338] hover:text-[#72aee6] transition-colors cursor-pointer whitespace-nowrap"
          >
            <Home className="w-3.5 h-3.5" />
            <span className="font-medium truncate max-w-[140px]">{settings.siteName}</span>
          </button>

          <button
            type="button"
            onClick={() => go('comments')}
            className="hidden sm:inline-flex items-center gap-1 px-2 h-9 hover:bg-[#2c3338] hover:text-[#72aee6] cursor-pointer"
            title="Comments awaiting moderation"
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span className="tabular-nums font-mono text-xs">{overview?.pendingComments ?? 0}</span>
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => setNewMenuOpen((v) => !v)}
              className="inline-flex items-center gap-1 px-2 h-9 hover:bg-[#2c3338] hover:text-[#72aee6] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">New</span>
            </button>
            {newMenuOpen && (
              <div
                className="absolute left-0 top-9 w-36 bg-[#1d2327] border border-white/10 shadow-lg py-1 text-xs z-50"
                onMouseLeave={() => setNewMenuOpen(false)}
              >
                <button type="button" onClick={() => go('posts-new')} className="block w-full text-left px-3 py-1.5 hover:bg-[#2c3338] hover:text-[#72aee6] cursor-pointer">Post</button>
                <button type="button" onClick={() => go('media-new')} className="block w-full text-left px-3 py-1.5 hover:bg-[#2c3338] hover:text-[#72aee6] cursor-pointer">Media</button>
                <button type="button" onClick={() => go('pages-new')} className="block w-full text-left px-3 py-1.5 hover:bg-[#2c3338] hover:text-[#72aee6] cursor-pointer">Page</button>
                <button type="button" onClick={() => go('users')} className="block w-full text-left px-3 py-1.5 hover:bg-[#2c3338] hover:text-[#72aee6] cursor-pointer">User</button>
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <a
            href="/sitemap.xml"
            target="_blank"
            rel="noopener noreferrer"
            className="hidden md:inline-flex items-center gap-1 px-2 h-9 text-xs text-[#c3c4c7] hover:text-[#72aee6]"
          >
            sitemap.xml <ExternalLink className="w-3 h-3" />
          </a>
          <button
            type="button"
            onClick={() => go('profile')}
            className="inline-flex items-center gap-1.5 px-2 h-9 hover:bg-[#2c3338] hover:text-[#72aee6] text-xs cursor-pointer"
          >
            <span className="hidden sm:inline">Howdy, {owner.name}</span>
            <User className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      <div className="flex flex-1 min-h-0">
        {sidebarOpen && (
          <div className="fixed inset-0 top-9 z-40 bg-black/40 lg:hidden" onClick={() => setSidebarOpen(false)} />
        )}

        {/* WordPress wp-admin Left Sidebar (#1d2327) */}
        <aside
          className={`fixed lg:sticky top-9 left-0 z-40 h-[calc(100vh-36px)] w-[210px] bg-[#1d2327] text-[#f0f0f1] overflow-y-auto shrink-0 transition-transform duration-200 py-2 text-[13px] ${
            sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
          }`}
        >
          <nav aria-label="WordPress admin navigation" className="space-y-0.5">
            {/* 1. Dashboard */}
            <NavLink icon={Gauge} label="Dashboard" active={route === 'dashboard'} onClick={() => go('dashboard')} />

            {/* 2. Posts */}
            <NavGroup
              icon={FileText}
              label="Posts"
              open={openGroups.posts}
              active={route.startsWith('posts-')}
              onToggle={() => toggleGroup('posts')}
              onMainClick={() => go('posts-all')}
            >
              <SubLink label="All Posts" active={route === 'posts-all'} onClick={() => go('posts-all')} />
              <SubLink label="Add New Post" active={route === 'posts-new'} onClick={() => go('posts-new')} />
              <SubLink label="Categories" active={route === 'posts-categories'} onClick={() => go('posts-categories')} />
              <SubLink label="Tags" active={route === 'posts-tags'} onClick={() => go('posts-tags')} />
            </NavGroup>

            {/* 3. Media Library */}
            <NavGroup
              icon={ImageIcon}
              label="Media Library"
              open={openGroups.media}
              active={route.startsWith('media-')}
              onToggle={() => toggleGroup('media')}
              onMainClick={() => go('media-all')}
            >
              <SubLink label="All Media" active={route === 'media-all'} onClick={() => go('media-all')} />
              <SubLink label="Add New Media" active={route === 'media-new'} onClick={() => go('media-new')} />
            </NavGroup>

            {/* 4. Pages */}
            <NavGroup
              icon={FilePlus2}
              label="Pages"
              open={openGroups.pages}
              active={route.startsWith('pages-')}
              onToggle={() => toggleGroup('pages')}
              onMainClick={() => go('pages-all')}
            >
              <SubLink label="All Pages" active={route === 'pages-all'} onClick={() => go('pages-all')} />
              <SubLink label="Add New Page" active={route === 'pages-new'} onClick={() => go('pages-new')} />
            </NavGroup>

            {/* 5. Comments */}
            <NavLink
              icon={MessageSquare}
              label="Comments"
              active={route === 'comments'}
              badge={(overview?.pendingComments ?? 0) + (overview?.unreadMessages ?? 0)}
              onClick={() => go('comments')}
            />

            <div className="my-2 border-t border-white/10" />

            {/* 6. Appearance */}
            <NavGroup
              icon={Paintbrush}
              label="Appearance"
              open={openGroups.appearance}
              active={route.startsWith('appearance-')}
              onToggle={() => toggleGroup('appearance')}
              onMainClick={() => go('appearance-themes')}
            >
              <SubLink label="Themes" active={route === 'appearance-themes'} onClick={() => go('appearance-themes')} />
              <SubLink label="Menus" active={route === 'appearance-menus'} onClick={() => go('appearance-menus')} />
              <SubLink label="Customize Website" active={route === 'appearance-customize'} onClick={() => go('appearance-customize')} />
            </NavGroup>

            {/* 7. Plugins / Integrations */}
            <NavLink icon={Plug} label="Plugins" active={route === 'plugins'} onClick={() => go('plugins')} />

            {/* 8. SEO Settings */}
            <NavLink icon={Globe} label="SEO Settings" active={route === 'seo'} onClick={() => go('seo')} />

            {/* 9. Users */}
            <NavLink icon={Users} label="Users" active={route === 'users'} onClick={() => go('users')} />

            {/* 10. Tools */}
            <NavLink icon={Wrench} label="Tools" active={route === 'tools'} onClick={() => go('tools')} />

            {/* 11. General Settings */}
            <NavLink icon={Settings} label="General Settings" active={route === 'settings'} onClick={() => go('settings')} />

            {/* 12. Profile */}
            <NavLink icon={User} label="Profile" active={route === 'profile'} onClick={() => go('profile')} />

            <div className="my-2 border-t border-white/10" />

            {/* 13. Logout */}
            <button
              type="button"
              onClick={handleSignOut}
              className="w-full flex items-center gap-2.5 px-3 py-2 text-[#fca5a5] hover:bg-[#2c3338] hover:text-white transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4 shrink-0" />
              <span>Logout</span>
            </button>
          </nav>
        </aside>

        {/* Main wp-admin Workspace Canvas */}
        <main className="flex-1 min-w-0 p-4 sm:p-6 max-w-[1360px] w-full">
          {notice && (
            <div className="mb-4 px-3.5 py-2.5 text-xs bg-white border-l-4 border-l-[#00a32a] flex items-center justify-between shadow-xs">
              <span>{notice}</span>
              <button type="button" onClick={() => setNotice(null)} className="text-[#646970] hover:text-[#1d2327] cursor-pointer"><X className="w-3.5 h-3.5" /></button>
            </div>
          )}

          {/* 1. DASHBOARD HOME */}
          {route === 'dashboard' && (
            <div className="space-y-5">
              <h1 className="text-[23px] font-normal text-[#1d2327]">Dashboard</h1>

              {/* Top Summary Counters */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <DashStat label="Published Posts" value={overview?.totalPublished ?? 0} onClick={() => { setStatusFilter('published'); go('posts-all'); }} />
                <DashStat label="Draft Posts" value={overview?.totalDrafts ?? 0} onClick={() => { setStatusFilter('draft'); go('posts-all'); }} />
                <DashStat label="Total Pages" value={overview?.totalPages ?? 0} onClick={() => go('pages-all')} />
                <DashStat label="Categories" value={overview?.totalCategories ?? 0} onClick={() => go('posts-categories')} />
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                {/* Left Metabox Column */}
                <div className="lg:col-span-6 space-y-5">
                  {/* At a Glance */}
                  <MetaBox title="At a Glance">
                    <div className="grid grid-cols-2 gap-3 text-[13px]">
                      <button type="button" onClick={() => go('posts-all')} className="text-left text-[#2271b1] hover:underline cursor-pointer tabular-nums">
                        {overview?.totalPublished ?? 0} Published Posts
                      </button>
                      <button type="button" onClick={() => go('pages-all')} className="text-left text-[#2271b1] hover:underline cursor-pointer tabular-nums">
                        {overview?.publishedPages ?? 0} Published Pages
                      </button>
                      <button type="button" onClick={() => { setStatusFilter('scheduled'); go('posts-all'); }} className="text-left text-[#2271b1] hover:underline cursor-pointer tabular-nums">
                        {overview?.totalScheduled ?? 0} Scheduled Posts
                      </button>
                      <button type="button" onClick={() => go('comments')} className="text-left text-[#2271b1] hover:underline cursor-pointer tabular-nums">
                        {overview?.approvedComments ?? 0} Comments ({overview?.pendingComments ?? 0} pending)
                      </button>
                      <button type="button" onClick={() => go('media-all')} className="text-left text-[#2271b1] hover:underline cursor-pointer tabular-nums">
                        {overview?.totalMedia ?? 0} Media Files
                      </button>
                      <span className="text-[#50575e] tabular-nums">
                        {(overview?.totalViews ?? 0).toLocaleString()} Total Views
                      </span>
                    </div>
                  </MetaBox>

                  {/* Publishing Statistics */}
                  <MetaBox title="Publishing Statistics (Last 6 Months)">
                    <div className="space-y-4">
                      <div className="grid grid-cols-6 gap-2 items-end h-32 pt-2 border-b border-[#dcdcde]">
                        {(overview?.monthlyPublishing || []).map((m) => (
                          <div key={m.label} className="flex flex-col items-center gap-1 h-full justify-end">
                            <div className="flex items-end gap-1 h-24 w-full justify-center">
                              <div
                                title={`${m.published} published`}
                                className="w-3 bg-[#2271b1] rounded-t-[2px]"
                                style={{ height: `${Math.max(m.published > 0 ? 12 : 2, (m.published / maxMonthly) * 100)}%` }}
                              />
                              <div
                                title={`${m.drafts} drafts`}
                                className="w-3 bg-[#a7aaad] rounded-t-[2px]"
                                style={{ height: `${Math.max(m.drafts > 0 ? 12 : 2, (m.drafts / maxMonthly) * 100)}%` }}
                              />
                            </div>
                            <span className="text-[11px] font-mono text-[#646970]">{m.label}</span>
                          </div>
                        ))}
                      </div>
                      <div className="flex items-center gap-5 text-xs text-[#50575e]">
                        <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 bg-[#2271b1] inline-block" /> Published</span>
                        <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 bg-[#a7aaad] inline-block" /> Drafts / Scheduled</span>
                      </div>
                    </div>
                  </MetaBox>

                  {/* Recent Posts */}
                  <MetaBox title="Recent Posts">
                    {!overview || overview.recentArticles.length === 0 ? (
                      <div className="space-y-3 text-xs text-[#646970]">
                        <p>No posts yet. Start by writing your first article or saving a Quick Draft.</p>
                        <button
                          type="button"
                          onClick={() => go('posts-new')}
                          className="px-3 py-1.5 text-xs font-semibold text-white bg-[#2271b1] hover:bg-[#135e96] rounded-[3px] cursor-pointer"
                        >
                          Add New Post
                        </button>
                      </div>
                    ) : (
                      <ul className="divide-y divide-[#f0f0f1] text-xs">
                        {overview.recentArticles.map((art) => (
                          <li key={art.id} className="py-2 flex items-center justify-between gap-3">
                            <div className="min-w-0">
                              <button
                                type="button"
                                onClick={() => handleEditPost(art.id)}
                                className="font-medium text-[#2271b1] hover:underline truncate block max-w-xs cursor-pointer"
                              >
                                {art.title}
                              </button>
                              <span className="text-[#646970] capitalize">{art.status} · {formatShortDate(art.updatedAt)}</span>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleEditPost(art.id)}
                              className="text-[#2271b1] hover:underline shrink-0 cursor-pointer"
                            >
                              Edit
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </MetaBox>
                </div>

                {/* Right Metabox Column */}
                <div className="lg:col-span-6 space-y-5">
                  {/* Quick Draft */}
                  <MetaBox title="Quick Draft">
                    <form onSubmit={handleQuickDraft} className="space-y-3">
                      <input
                        required
                        value={qdTitle}
                        onChange={(e) => setQdTitle(e.target.value)}
                        placeholder="Title"
                        className="w-full px-2.5 py-1.5 text-sm border border-[#8c8f94] rounded-[3px] focus:outline-none focus:border-[#2271b1]"
                      />
                      <textarea
                        rows={4}
                        value={qdContent}
                        onChange={(e) => setQdContent(e.target.value)}
                        placeholder="What's on your mind? Outline a story idea..."
                        className="w-full p-2.5 text-sm border border-[#8c8f94] rounded-[3px] focus:outline-none focus:border-[#2271b1]"
                      />
                      <button
                        type="submit"
                        disabled={qdSaving}
                        className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#2271b1] hover:bg-[#135e96] disabled:opacity-60 rounded-[3px] cursor-pointer"
                      >
                        {qdSaving ? 'Saving...' : 'Save Draft'}
                      </button>
                    </form>
                  </MetaBox>

                  {/* Website Activity */}
                  <MetaBox title="Website Activity">
                    {!overview || (overview.activity.length === 0 && overview.scheduledArticles.length === 0) ? (
                      <p className="text-xs text-[#646970]">Recent publishing, page edits, uploads, and moderation activity will appear here.</p>
                    ) : (
                      <div className="space-y-4 text-xs">
                        {overview.scheduledArticles.length > 0 && (
                          <div className="space-y-1.5 pb-3 border-b border-[#f0f0f1]">
                            <p className="font-semibold text-[#1d2327]">Upcoming Scheduled</p>
                            {overview.scheduledArticles.map((art) => (
                              <div key={art.id} className="flex justify-between gap-2 text-[#50575e]">
                                <button type="button" onClick={() => handleEditPost(art.id)} className="text-[#2271b1] hover:underline truncate cursor-pointer">
                                  {art.title}
                                </button>
                                <span className="font-mono shrink-0">{art.scheduledFor ? new Date(art.scheduledFor).toLocaleString() : '—'}</span>
                              </div>
                            ))}
                          </div>
                        )}
                        <ul className="divide-y divide-[#f0f0f1]">
                          {overview.activity.slice(0, 7).map((ev) => (
                            <li key={ev.id} className="py-2 flex items-start justify-between gap-3">
                              <span className="text-[#2c3338]">{ev.message}</span>
                              <span className="text-[#646970] font-mono shrink-0">{formatShortDate(ev.createdAt)}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </MetaBox>
                </div>
              </div>
            </div>
          )}

          {/* 2. POSTS → ALL POSTS */}
          {route === 'posts-all' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <h1 className="text-[23px] font-normal text-[#1d2327]">Posts</h1>
                  <button
                    type="button"
                    onClick={() => go('posts-new')}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-[13px] font-medium text-[#2271b1] border border-[#2271b1] bg-[#f6f7f7] hover:bg-[#f0f0f1] rounded-[3px] cursor-pointer"
                  >
                    Add New Post
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex flex-wrap items-center gap-2 text-[#50575e]">
                  {(['all', 'published', 'draft', 'scheduled'] as const).map((st, idx) => (
                    <React.Fragment key={st}>
                      {idx > 0 && <span className="text-[#c3c4c7]">|</span>}
                      <button
                        type="button"
                        onClick={() => setStatusFilter(st)}
                        className={`capitalize cursor-pointer ${statusFilter === st ? 'font-semibold text-[#1d2327]' : 'text-[#2271b1] hover:underline'}`}
                      >
                        {st}
                      </button>
                    </React.Fragment>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={catFilter}
                    onChange={(e) => setCatFilter(e.target.value)}
                    aria-label="Filter by category"
                    className="px-2 py-1 text-xs bg-white border border-[#8c8f94] rounded-[3px]"
                  >
                    <option value="">All Categories</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-[#646970] absolute left-2 top-1/2 -translate-y-1/2" />
                    <input
                      type="search"
                      value={searchFilter}
                      onChange={(e) => setSearchFilter(e.target.value)}
                      placeholder="Search posts..."
                      className="pl-7 pr-2.5 py-1 text-xs bg-white border border-[#8c8f94] rounded-[3px]"
                    />
                  </div>
                </div>
              </div>

              <div className="bg-white border border-[#c3c4c7] overflow-x-auto">
                <table className="w-full text-left border-collapse text-[13px]">
                  <thead>
                    <tr className="border-b border-[#c3c4c7] bg-white">
                      <th className="py-2.5 px-4 font-semibold">Title</th>
                      <th className="py-2.5 px-4 font-semibold">Author</th>
                      <th className="py-2.5 px-4 font-semibold">Category</th>
                      <th className="py-2.5 px-4 font-semibold">Status</th>
                      <th className="py-2.5 px-4 font-semibold text-right">Views</th>
                      <th className="py-2.5 px-4 font-semibold text-right">Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#f0f0f1]">
                    {articles.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-10 text-center text-xs text-[#646970]">
                          No posts found. Click “Add New Post” to publish your first article.
                        </td>
                      </tr>
                    ) : (
                      articles.map((art, idx) => (
                        <tr key={art.id} className={idx % 2 === 0 ? 'bg-[#f6f7f7]/60' : 'bg-white'}>
                          <td className="py-3 px-4">
                            <button
                              type="button"
                              onClick={() => handleEditPost(art.id)}
                              className="font-semibold text-[#2271b1] hover:text-[#135e96] cursor-pointer text-left"
                            >
                              {art.title}
                            </button>
                            {art.isFeatured && <span className="ml-2 text-xs text-[#50575e]">— Featured</span>}
                            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#646970]">
                              <button type="button" onClick={() => handleEditPost(art.id)} className="text-[#2271b1] hover:underline cursor-pointer">Edit</button>
                              <span>|</span>
                              <button type="button" onClick={() => setPreviewArticle(art)} className="text-[#2271b1] hover:underline cursor-pointer">Preview</button>
                              <span>|</span>
                              <button type="button" onClick={() => handleTogglePostStatus(art)} className="text-[#2271b1] hover:underline cursor-pointer">
                                {art.status === 'published' ? 'Unpublish' : 'Publish'}
                              </button>
                              {art.status === 'published' && (
                                <>
                                  <span>|</span>
                                  <button type="button" onClick={() => onNavigatePublic(`/article/${encodeURIComponent(art.slug)}`)} className="text-[#2271b1] hover:underline cursor-pointer">View</button>
                                </>
                              )}
                              <span>|</span>
                              {confirmDeleteId === art.id ? (
                                <span className="inline-flex items-center gap-1.5">
                                  <button type="button" onClick={() => setConfirmDeleteId(null)} className="hover:underline cursor-pointer">Cancel</button>
                                  <button type="button" onClick={() => handleDeletePost(art)} className="text-[#b32d2e] font-semibold hover:underline cursor-pointer">Delete</button>
                                </span>
                              ) : (
                                <button type="button" onClick={() => setConfirmDeleteId(art.id)} className="inline-flex items-center gap-0.5 text-[#b32d2e] hover:underline cursor-pointer">
                                  <Trash2 className="w-3 h-3" /> Trash
                                </button>
                              )}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-xs text-[#50575e] whitespace-nowrap">{art.authorName}</td>
                          <td className="py-3 px-4 text-xs text-[#50575e] whitespace-nowrap">{art.category?.name || '—'}</td>
                          <td className="py-3 px-4 text-xs whitespace-nowrap">
                            <span
                              className={
                                art.status === 'published'
                                  ? 'text-[#007017] font-medium'
                                  : art.status === 'scheduled'
                                    ? 'text-[#2271b1] font-medium'
                                    : 'text-[#996800] font-medium'
                              }
                            >
                              {art.status === 'published' ? 'Published' : art.status === 'scheduled' ? 'Scheduled' : 'Draft'}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right font-mono text-xs tabular-nums text-[#50575e]">
                            {art.viewCount.toLocaleString()}
                          </td>
                          <td className="py-3 px-4 text-right font-mono text-xs tabular-nums text-[#50575e] whitespace-nowrap">
                            {formatShortDate(art.publishedAt || art.scheduledFor || art.updatedAt)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {route === 'posts-new' && (
            <ArticleEditor
              articleId={editingArticleId}
              categories={categories}
              tags={tags}
              authorName={owner.name}
              siteName={settings.siteName}
              onBack={() => go('posts-all')}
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

          {route === 'posts-categories' && (
            <TaxonomyManager mode="categories" onChanged={() => { refreshCore(); onPublicDataChanged(); }} />
          )}

          {route === 'posts-tags' && (
            <TaxonomyManager mode="tags" onChanged={() => { refreshCore(); onPublicDataChanged(); }} />
          )}

          {route === 'media-all' && <MediaLibraryView onChanged={refreshCore} />}
          {route === 'media-new' && <MediaLibraryView uploadOnlyMode onChanged={refreshCore} />}

          {route === 'pages-all' && (
            <PagesManager initialMode="list" onNavigatePublic={onNavigatePublic} onChanged={() => { refreshCore(); onPublicDataChanged(); }} />
          )}
          {route === 'pages-new' && (
            <PagesManager initialMode="new" onNavigatePublic={onNavigatePublic} onChanged={() => { refreshCore(); onPublicDataChanged(); }} />
          )}

          {route === 'comments' && (
            <CommentsManager onChanged={refreshCore} onNavigatePublic={onNavigatePublic} />
          )}

          {route === 'appearance-themes' && <AppearanceManager subView="themes" onUpdated={onPublicDataChanged} />}
          {route === 'appearance-menus' && <AppearanceManager subView="menus" onUpdated={onPublicDataChanged} />}
          {route === 'appearance-customize' && <AppearanceManager subView="customize" onUpdated={onPublicDataChanged} />}

          {route === 'plugins' && <PluginsManager currentRole={owner.role} onChanged={onPublicDataChanged} />}
          {route === 'seo' && <SeoSettingsView onUpdated={onPublicDataChanged} />}
          {route === 'users' && <UsersManager currentOwner={owner} />}
          {route === 'tools' && <ToolsManager currentRole={owner.role} />}
          {route === 'settings' && <WebsiteSettingsView onUpdated={onPublicDataChanged} />}
          {route === 'profile' && (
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

function NavLink({
  icon: Icon,
  label,
  active,
  badge,
  onClick,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  active: boolean;
  badge?: number;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`w-full flex items-center justify-between px-3 py-2 transition-colors cursor-pointer ${
        active
          ? 'bg-[#2271b1] text-white font-semibold'
          : 'text-[#f0f0f1] hover:bg-[#2c3338] hover:text-[#72aee6]'
      }`}
    >
      <span className="flex items-center gap-2.5 truncate">
        <Icon className="w-4 h-4 shrink-0 opacity-90" />
        <span className="truncate">{label}</span>
      </span>
      {badge !== undefined && badge > 0 && (
        <span className="px-1.5 py-0.5 text-[10px] font-mono tabular-nums bg-[#d63638] text-white rounded-full">
          {badge}
        </span>
      )}
    </button>
  );
}

function NavGroup({
  icon: Icon,
  label,
  open,
  active,
  onToggle,
  onMainClick,
  children,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  open: boolean;
  active: boolean;
  onToggle: () => void;
  onMainClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <div>
      <div
        className={`flex items-center justify-between pr-2 transition-colors ${
          active ? 'bg-[#2271b1] text-white font-semibold' : 'text-[#f0f0f1] hover:bg-[#2c3338] hover:text-[#72aee6]'
        }`}
      >
        <button
          type="button"
          onClick={onMainClick}
          className="flex-1 flex items-center gap-2.5 px-3 py-2 text-left cursor-pointer truncate"
        >
          <Icon className="w-4 h-4 shrink-0 opacity-90" />
          <span className="truncate">{label}</span>
        </button>
        <button
          type="button"
          onClick={onToggle}
          className="p-1 opacity-80 hover:opacity-100 cursor-pointer"
          aria-label={`Toggle ${label} submenu`}
        >
          {open ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
        </button>
      </div>
      {open && <div className="bg-[#2c3338] py-1 space-y-0.5">{children}</div>}
    </div>
  );
}

function SubLink({ label, active, onClick }: { label: string; active: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`w-full text-left pl-9 pr-3 py-1.5 text-xs transition-colors cursor-pointer ${
        active ? 'text-white font-semibold' : 'text-[#c3c4c7] hover:text-[#72aee6]'
      }`}
    >
      {label}
    </button>
  );
}

function DashStat({ label, value, onClick }: { label: string; value: number; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="text-left bg-white border border-[#c3c4c7] p-4 hover:border-[#2271b1] transition-colors cursor-pointer"
    >
      <p className="text-xs text-[#646970]">{label}</p>
      <p className="text-2xl font-semibold font-mono tabular-nums text-[#1d2327] mt-1">{value.toLocaleString()}</p>
    </button>
  );
}

function MetaBox({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="bg-white border border-[#c3c4c7]">
      <div className="px-4 py-2.5 border-b border-[#c3c4c7] text-sm font-semibold text-[#1d2327]">{title}</div>
      <div className="p-4">{children}</div>
    </section>
  );
}
