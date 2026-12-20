import type {
  AdminOverview,
  Article,
  Category,
  ContactMessage,
  MediaItem,
  NewsletterSubscriber,
  OwnerPublic,
  PublicBootstrap,
  SeoSettings,
  SiteSettings,
  Tag,
} from '../types';

// Bearer token held strictly in JS memory (never written to localStorage/sessionStorage).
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

  const res = await fetch(path, {
    ...options,
    headers,
  });

  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await res.json() : null;

  if (!res.ok) {
    const message = (data && typeof data.error === 'string' && data.error) || `Request failed (${res.status})`;
    throw new ApiError(message, res.status);
  }
  return data as T;
}

// =========================================================================
// Public API
// =========================================================================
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
    apiFetch<{ article: Article; relatedArticles: Article[] }>(
      `/api/public/articles/${encodeURIComponent(slug)}${track ? '' : '?track=false'}`
    ),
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

// =========================================================================
// Auth API
// =========================================================================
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

// =========================================================================
// Admin API
// =========================================================================
export const adminApi = {
  overview: () => apiFetch<AdminOverview>('/api/admin/overview', {}, true),

  // Articles
  listArticles: (params: { status?: string; search?: string; categoryId?: string } = {}) => {
    const qs = new URLSearchParams();
    if (params.status) qs.set('status', params.status);
    if (params.search) qs.set('search', params.search);
    if (params.categoryId) qs.set('categoryId', params.categoryId);
    return apiFetch<{ articles: Article[] }>(`/api/admin/articles?${qs.toString()}`, {}, true);
  },
  getArticle: (id: string) =>
    apiFetch<{ article: Article }>(`/api/admin/articles/${encodeURIComponent(id)}`, {}, true),
  createArticle: (payload: Partial<Article>) =>
    apiFetch<{ article: Article }>(
      '/api/admin/articles',
      { method: 'POST', body: JSON.stringify(payload) },
      true
    ),
  updateArticle: (id: string, payload: Partial<Article>) =>
    apiFetch<{ article: Article }>(
      `/api/admin/articles/${encodeURIComponent(id)}`,
      { method: 'PUT', body: JSON.stringify(payload) },
      true
    ),
  setArticleStatus: (id: string, status: 'draft' | 'published') =>
    apiFetch<{ article: Article }>(
      `/api/admin/articles/${encodeURIComponent(id)}/status`,
      { method: 'PATCH', body: JSON.stringify({ status }) },
      true
    ),
  deleteArticle: (id: string) =>
    apiFetch<{ ok: boolean }>(`/api/admin/articles/${encodeURIComponent(id)}`, { method: 'DELETE' }, true),

  // Categories
  listCategories: () => apiFetch<{ categories: Category[] }>('/api/admin/categories', {}, true),
  createCategory: (payload: { name: string; slug?: string; description?: string }) =>
    apiFetch<{ category: Category }>(
      '/api/admin/categories',
      { method: 'POST', body: JSON.stringify(payload) },
      true
    ),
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
    apiFetch<{ tag: Tag }>(
      `/api/admin/tags/${encodeURIComponent(id)}`,
      { method: 'PUT', body: JSON.stringify(payload) },
      true
    ),
  deleteTag: (id: string) =>
    apiFetch<{ ok: boolean }>(`/api/admin/tags/${encodeURIComponent(id)}`, { method: 'DELETE' }, true),

  // Media
  listMedia: () => apiFetch<{ media: MediaItem[] }>('/api/admin/media', {}, true),
  uploadMedia: (file: File, altText = '', caption = '') => {
    const fd = new FormData();
    fd.append('file', file);
    if (altText) fd.append('altText', altText);
    if (caption) fd.append('caption', caption);
    return apiFetch<{ media: MediaItem }>(
      '/api/admin/media/upload',
      { method: 'POST', body: fd },
      true
    );
  },
  updateMedia: (id: string, payload: { altText: string; caption: string }) =>
    apiFetch<{ media: MediaItem }>(
      `/api/admin/media/${encodeURIComponent(id)}`,
      { method: 'PUT', body: JSON.stringify(payload) },
      true
    ),
  deleteMedia: (id: string) =>
    apiFetch<{ ok: boolean }>(`/api/admin/media/${encodeURIComponent(id)}`, { method: 'DELETE' }, true),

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
    apiFetch<{ settings: SiteSettings }>(
      '/api/admin/settings',
      { method: 'PUT', body: JSON.stringify(payload) },
      true
    ),
  updateSeo: (payload: SeoSettings) =>
    apiFetch<{ seo: SeoSettings }>(
      '/api/admin/seo',
      { method: 'PUT', body: JSON.stringify(payload) },
      true
    ),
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
