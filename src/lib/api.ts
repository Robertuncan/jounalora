import type {
  ActivityEvent,
  AdminOverview,
  AppearanceSettings,
  Article,
  ArticleComment,
  ArticleStatus,
  Category,
  CommentStatus,
  ContactMessage,
  MediaItem,
  NewsletterSubscriber,
  OwnerPublic,
  PluginSettings,
  PublicBootstrap,
  SeoSettings,
  SiteHealthReport,
  SitePage,
  SiteSettings,
  Tag,
  UserRole,
} from '../types';

let authToken: string | null = null;

export function setAuthToken(token: string | null): void {
  authToken = token;
}

export function getAuthToken(): string | null {
  return authToken;
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
  includeAuth = false
): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (!(options.body instanceof FormData) && !headers.has('Content-Type') && options.body !== undefined) {
    headers.set('Content-Type', 'application/json');
  }
  if (includeAuth && authToken) {
    headers.set('Authorization', `Bearer ${authToken}`);
  }

  const res = await fetch(path, { ...options, headers });
  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await res.json() : null;

  if (!res.ok) {
    const message = (data && typeof data.error === 'string' && data.error) || `Request failed (${res.status})`;
    throw new ApiError(message, res.status);
  }
  return data as T;
}

export const publicApi = {
  bootstrap: () => apiFetch<PublicBootstrap>('/api/public/bootstrap'),
  listArticles: (params: {
    search?: string;
    category?: string;
    tag?: string;
    featured?: boolean;
    sort?: 'latest' | 'popular';
    page?: number;
    limit?: number;
  }) => {
    const qs = new URLSearchParams();
    if (params.search) qs.set('search', params.search);
    if (params.category) qs.set('category', params.category);
    if (params.tag) qs.set('tag', params.tag);
    if (params.featured) qs.set('featured', 'true');
    if (params.sort) qs.set('sort', params.sort);
    if (params.page) qs.set('page', String(params.page));
    if (params.limit) qs.set('limit', String(params.limit));
    return apiFetch<{
      articles: Article[];
      total: number;
      page: number;
      limit: number;
      totalPages: number;
    }>(`/api/public/articles?${qs.toString()}`);
  },
  getArticle: (slug: string, track = true) =>
    apiFetch<{
      article: Article;
      relatedArticles: Article[];
      comments: Array<Omit<ArticleComment, 'authorEmail'>>;
    }>(`/api/public/articles/${encodeURIComponent(slug)}${track ? '' : '?track=false'}`),
  getPage: (slug: string) =>
    apiFetch<{ page: SitePage }>(`/api/public/pages/${encodeURIComponent(slug)}`),
  postComment: (slug: string, payload: { authorName: string; authorEmail: string; content: string }) =>
    apiFetch<{ message: string }>(`/api/public/articles/${encodeURIComponent(slug)}/comments`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  subscribeNewsletter: (email: string) =>
    apiFetch<{ message: string }>('/api/public/newsletter', {
      method: 'POST',
      body: JSON.stringify({ email }),
    }),
  sendContact: (payload: { name: string; email: string; subject: string; message: string }) =>
    apiFetch<{ message: string }>('/api/public/contact', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};

export const authApi = {
  status: () => apiFetch<{ setupRequired: boolean }>('/api/auth/status'),
  setupOwner: (payload: { name: string; email: string; password: string }) =>
    apiFetch<{ token: string; expiresAt: string; owner: OwnerPublic }>('/api/auth/setup', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  login: (payload: { email: string; password: string }) =>
    apiFetch<{ token: string; expiresAt: string; owner: OwnerPublic }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  me: () => apiFetch<{ owner: OwnerPublic }>('/api/auth/me', {}, true),
};

export const adminApi = {
  overview: () => apiFetch<AdminOverview & { activity: ActivityEvent[] }>('/api/admin/overview', {}, true),

  // Posts
  listArticles: (params: { status?: string; search?: string; categoryId?: string } = {}) => {
    const qs = new URLSearchParams();
    if (params.status) qs.set('status', params.status);
    if (params.search) qs.set('search', params.search);
    if (params.categoryId) qs.set('categoryId', params.categoryId);
    return apiFetch<{ articles: Article[] }>(`/api/admin/articles?${qs.toString()}`, {}, true);
  },
  getArticle: (id: string) => apiFetch<{ article: Article }>(`/api/admin/articles/${encodeURIComponent(id)}`, {}, true),
  createArticle: (payload: Partial<Article>) =>
    apiFetch<{ article: Article }>('/api/admin/articles', { method: 'POST', body: JSON.stringify(payload) }, true),
  updateArticle: (id: string, payload: Partial<Article>) =>
    apiFetch<{ article: Article }>(
      `/api/admin/articles/${encodeURIComponent(id)}`,
      { method: 'PUT', body: JSON.stringify(payload) },
      true
    ),
  setArticleStatus: (id: string, status: ArticleStatus, scheduledFor?: string | null) =>
    apiFetch<{ article: Article }>(
      `/api/admin/articles/${encodeURIComponent(id)}/status`,
      { method: 'PATCH', body: JSON.stringify({ status, scheduledFor }) },
      true
    ),
  deleteArticle: (id: string) =>
    apiFetch<{ ok: boolean }>(`/api/admin/articles/${encodeURIComponent(id)}`, { method: 'DELETE' }, true),

  // Pages
  listPages: () => apiFetch<{ pages: SitePage[] }>('/api/admin/pages', {}, true),
  getPage: (id: string) => apiFetch<{ page: SitePage }>(`/api/admin/pages/${encodeURIComponent(id)}`, {}, true),
  createPage: (payload: Partial<SitePage>) =>
    apiFetch<{ page: SitePage }>('/api/admin/pages', { method: 'POST', body: JSON.stringify(payload) }, true),
  updatePage: (id: string, payload: Partial<SitePage>) =>
    apiFetch<{ page: SitePage }>(`/api/admin/pages/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(payload) }, true),
  deletePage: (id: string) =>
    apiFetch<{ ok: boolean }>(`/api/admin/pages/${encodeURIComponent(id)}`, { method: 'DELETE' }, true),

  // Comments
  listComments: (status = 'all') =>
    apiFetch<{ comments: ArticleComment[] }>(`/api/admin/comments?status=${encodeURIComponent(status)}`, {}, true),
  moderateComment: (id: string, status: CommentStatus) =>
    apiFetch<{ comment: ArticleComment }>(
      `/api/admin/comments/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: JSON.stringify({ status }) },
      true
    ),
  replyComment: (id: string, content: string) =>
    apiFetch<{ comment: ArticleComment }>(
      `/api/admin/comments/${encodeURIComponent(id)}/reply`,
      { method: 'POST', body: JSON.stringify({ content }) },
      true
    ),
  deleteComment: (id: string) =>
    apiFetch<{ ok: boolean }>(`/api/admin/comments/${encodeURIComponent(id)}`, { method: 'DELETE' }, true),

  // Categories
  listCategories: () => apiFetch<{ categories: Category[] }>('/api/admin/categories', {}, true),
  createCategory: (payload: { name: string; slug?: string; description?: string }) =>
    apiFetch<{ category: Category }>('/api/admin/categories', { method: 'POST', body: JSON.stringify(payload) }, true),
  updateCategory: (id: string, payload: { name: string; slug?: string; description?: string }) =>
    apiFetch<{ category: Category }>(
      `/api/admin/categories/${encodeURIComponent(id)}`,
      { method: 'PUT', body: JSON.stringify(payload) },
      true
    ),
  deleteCategory: (id: string) =>
    apiFetch<{ ok: boolean; reassignedTo: string }>(
      `/api/admin/categories/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
      true
    ),

  // Tags
  listTags: () => apiFetch<{ tags: Tag[] }>('/api/admin/tags', {}, true),
  createTag: (payload: { name: string; slug?: string }) =>
    apiFetch<{ tag: Tag }>('/api/admin/tags', { method: 'POST', body: JSON.stringify(payload) }, true),
  updateTag: (id: string, payload: { name: string; slug?: string }) =>
    apiFetch<{ tag: Tag }>(`/api/admin/tags/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(payload) }, true),
  deleteTag: (id: string) =>
    apiFetch<{ ok: boolean }>(`/api/admin/tags/${encodeURIComponent(id)}`, { method: 'DELETE' }, true),

  // Media
  listMedia: () => apiFetch<{ media: MediaItem[] }>('/api/admin/media', {}, true),
  uploadMedia: (file: File, altText = '', caption = '') => {
    const fd = new FormData();
    fd.append('file', file);
    if (altText) fd.append('altText', altText);
    if (caption) fd.append('caption', caption);
    return apiFetch<{ media: MediaItem }>('/api/admin/media/upload', { method: 'POST', body: fd }, true);
  },
  updateMedia: (id: string, payload: { altText: string; caption: string }) =>
    apiFetch<{ media: MediaItem }>(
      `/api/admin/media/${encodeURIComponent(id)}`,
      { method: 'PUT', body: JSON.stringify(payload) },
      true
    ),
  deleteMedia: (id: string) =>
    apiFetch<{ ok: boolean }>(`/api/admin/media/${encodeURIComponent(id)}`, { method: 'DELETE' }, true),

  // Appearance & Plugins
  getAppearance: () => apiFetch<{ appearance: AppearanceSettings }>('/api/admin/appearance', {}, true),
  updateAppearance: (payload: AppearanceSettings) =>
    apiFetch<{ appearance: AppearanceSettings }>(
      '/api/admin/appearance',
      { method: 'PUT', body: JSON.stringify(payload) },
      true
    ),
  getPlugins: () => apiFetch<{ plugins: PluginSettings }>('/api/admin/plugins', {}, true),
  updatePlugins: (payload: PluginSettings) =>
    apiFetch<{ plugins: PluginSettings }>(
      '/api/admin/plugins',
      { method: 'PUT', body: JSON.stringify(payload) },
      true
    ),

  // Users
  listUsers: () => apiFetch<{ users: OwnerPublic[] }>('/api/admin/users', {}, true),
  createUser: (payload: { name: string; email: string; password: string; role: UserRole; bio?: string }) =>
    apiFetch<{ user: OwnerPublic }>('/api/admin/users', { method: 'POST', body: JSON.stringify(payload) }, true),
  deleteUser: (id: string) =>
    apiFetch<{ ok: boolean }>(`/api/admin/users/${encodeURIComponent(id)}`, { method: 'DELETE' }, true),

  // Tools
  siteHealth: () => apiFetch<SiteHealthReport>('/api/admin/tools/health', {}, true),
  sitemapCheck: () =>
    apiFetch<{
      enabled: boolean;
      urlCount: number;
      entries: Array<{ loc: string; lastmod: string; changefreq: string; priority: string }>;
      robotsTxt: string;
    }>('/api/admin/tools/sitemap-check', {}, true),
  exportBackup: async () => {
    const headers = new Headers();
    if (authToken) headers.set('Authorization', `Bearer ${authToken}`);
    const res = await fetch('/api/admin/tools/export', { headers });
    if (!res.ok) throw new ApiError('Export failed.', res.status);
    return res.blob();
  },

  // Subscribers & Messages
  listSubscribers: () => apiFetch<{ subscribers: NewsletterSubscriber[] }>('/api/admin/subscribers', {}, true),
  deleteSubscriber: (id: string) =>
    apiFetch<{ ok: boolean }>(`/api/admin/subscribers/${encodeURIComponent(id)}`, { method: 'DELETE' }, true),
  listMessages: () => apiFetch<{ messages: ContactMessage[] }>('/api/admin/messages', {}, true),
  markMessageRead: (id: string, read: boolean) =>
    apiFetch<{ message: ContactMessage }>(
      `/api/admin/messages/${encodeURIComponent(id)}/read`,
      { method: 'PATCH', body: JSON.stringify({ read }) },
      true
    ),
  deleteMessage: (id: string) =>
    apiFetch<{ ok: boolean }>(`/api/admin/messages/${encodeURIComponent(id)}`, { method: 'DELETE' }, true),

  // Settings & SEO & Profile
  getSettings: () => apiFetch<{ settings: SiteSettings; seo: SeoSettings }>('/api/admin/settings', {}, true),
  updateSettings: (payload: SiteSettings) =>
    apiFetch<{ settings: SiteSettings }>('/api/admin/settings', { method: 'PUT', body: JSON.stringify(payload) }, true),
  updateSeo: (payload: SeoSettings) =>
    apiFetch<{ seo: SeoSettings }>('/api/admin/seo', { method: 'PUT', body: JSON.stringify(payload) }, true),
  updateProfile: (payload: {
    name: string;
    email: string;
    bio: string;
    avatarUrl: string;
    currentPassword?: string;
    newPassword?: string;
  }) =>
    apiFetch<{ owner: OwnerPublic; token?: string; expiresAt?: string }>(
      '/api/admin/profile',
      { method: 'PUT', body: JSON.stringify(payload) },
      true
    ),
};
