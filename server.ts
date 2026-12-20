import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import multer from 'multer';
import { createServer as createViteServer } from 'vite';
import {
  DB_PATH,
  getDb,
  logActivity,
  newId,
  promoteDueScheduledArticles,
  saveDb,
  toPublicOwner,
  UPLOADS_DIR,
} from './server/store';
import {
  findAllUsers,
  hashPassword,
  issueToken,
  rateLimitAuth,
  requireAdmin,
  requireRole,
  verifyPassword,
  type AuthedRequest,
} from './server/auth';
import {
  calculateReadTime,
  isValidEmail,
  sanitizeExternalUrl,
  sanitizeImageUrl,
  sanitizePlainText,
  sanitizeRichText,
  slugify,
  stripHtml,
} from './server/sanitize';
import {
  generateRobotsTxt,
  generateSitemapXml,
  getSitemapEntries,
  injectSeoIntoHtml,
} from './server/seo';
import type {
  Article,
  ArticleComment,
  ArticleStatus,
  Category,
  CommentStatus,
  MediaItem,
  PublicThemeId,
  SitePage,
  Tag,
  UserRole,
} from './src/types';

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

const ALLOWED_IMAGE_TYPES: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
};

const VALID_THEMES: PublicThemeId[] = ['broadsheet', 'archival', 'modern-ink'];
const VALID_ROLES: UserRole[] = ['owner', 'editor', 'author'];

function matchesImageMagicBytes(filePath: string, mime: string): boolean {
  const fd = fs.openSync(filePath, 'r');
  try {
    const buf = Buffer.alloc(12);
    const bytesRead = fs.readSync(fd, buf, 0, 12, 0);
    if (bytesRead < 4) return false;
    if (mime === 'image/jpeg') {
      return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
    }
    if (mime === 'image/png') {
      return (
        buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47 &&
        buf[4] === 0x0d && buf[5] === 0x0a && buf[6] === 0x1a && buf[7] === 0x0a
      );
    }
    if (mime === 'image/gif') {
      const header = buf.toString('ascii', 0, 6);
      return header === 'GIF87a' || header === 'GIF89a';
    }
    if (mime === 'image/webp') {
      return (
        bytesRead >= 12 &&
        buf.toString('ascii', 0, 4) === 'RIFF' &&
        buf.toString('ascii', 8, 12) === 'WEBP'
      );
    }
    return false;
  } finally {
    fs.closeSync(fd);
  }
}

const uploadStorage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });
    cb(null, UPLOADS_DIR);
  },
  filename: (_req, file, cb) => {
    const ext = ALLOWED_IMAGE_TYPES[file.mimetype] || '.bin';
    cb(null, `${crypto.randomUUID()}${ext}`);
  },
});

const upload = multer({
  storage: uploadStorage,
  limits: { fileSize: 8 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_IMAGE_TYPES[file.mimetype]) {
      cb(new Error('Only JPEG, PNG, WebP, and GIF images are supported.'));
      return;
    }
    cb(null, true);
  },
});

function hydrateArticle(article: Article): Article {
  const db = getDb();
  const category = db.categories.find((c) => c.id === article.categoryId) || null;
  const tags = db.tags.filter((t) => article.tagIds.includes(t.id));
  const commentCount = db.comments.filter((c) => c.articleId === article.id && c.status === 'approved').length;
  return { ...article, category, tags, commentCount };
}

function hydrateComment(comment: ArticleComment): ArticleComment {
  const db = getDb();
  const article = db.articles.find((a) => a.id === comment.articleId);
  return {
    ...comment,
    articleTitle: article?.title || 'Deleted Post',
    articleSlug: article?.slug || '',
  };
}

function uniqueSlug(baseInput: string, existingSlugs: Set<string>, fallback = 'item'): string {
  const base = slugify(baseInput) || fallback;
  if (!existingSlugs.has(base)) return base;
  let counter = 2;
  while (existingSlugs.has(`${base}-${counter}`)) counter += 1;
  return `${base}-${counter}`;
}

function parseArticleStatus(raw: unknown, scheduledForRaw: unknown): { status: ArticleStatus; scheduledFor: string | null } {
  if (raw === 'scheduled' && typeof scheduledForRaw === 'string' && scheduledForRaw.trim()) {
    const d = new Date(scheduledForRaw);
    if (!Number.isNaN(d.getTime())) {
      if (d.getTime() <= Date.now()) {
        return { status: 'published', scheduledFor: null };
      }
      return { status: 'scheduled', scheduledFor: d.toISOString() };
    }
  }
  if (raw === 'published') return { status: 'published', scheduledFor: null };
  return { status: 'draft', scheduledFor: null };
}

function sanitizeMenuPath(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '/';
  if (trimmed.startsWith('/')) {
    if (trimmed.startsWith('//') || trimmed.includes('..')) return '/';
    return trimmed.slice(0, 200);
  }
  return sanitizeExternalUrl(trimmed) || '/';
}

function sanitizeAccentHex(raw: unknown): string {
  if (typeof raw !== 'string') return '#1E3A8A';
  const trimmed = raw.trim();
  return /^#[0-9a-fA-F]{6}$/.test(trimmed) ? trimmed : '#1E3A8A';
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    next();
  });

  app.use(express.json({ limit: '3mb' }));

  getDb();
  await promoteDueScheduledArticles();
  const scheduler = setInterval(() => {
    promoteDueScheduledArticles().catch(() => {});
  }, 30_000);
  scheduler.unref?.();

  // Safe media file serving
  app.get('/uploads/:filename', (req, res) => {
    const rawName = String(req.params.filename || '');
    if (!/^[a-zA-Z0-9._-]+$/.test(rawName)) {
      res.status(400).send('Invalid filename');
      return;
    }
    const resolved = path.resolve(UPLOADS_DIR, rawName);
    if (!resolved.startsWith(UPLOADS_DIR + path.sep) || !fs.existsSync(resolved)) {
      res.status(404).send('Not found');
      return;
    }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.sendFile(resolved);
  });

  // Dynamic XML sitemap & robots.txt
  app.get('/sitemap.xml', async (req, res) => {
    await promoteDueScheduledArticles();
    const db = getDb();
    if (!db.plugins.enableSitemap) {
      res.status(404).send('Sitemap plugin is disabled in wp-admin → Plugins.');
      return;
    }
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, max-age=0');
    res.status(200).send(generateSitemapXml(req));
  });

  app.get('/robots.txt', (req, res) => {
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, max-age=0');
    res.status(200).send(generateRobotsTxt(req));
  });

  // =========================================================================
  // AUTH ROUTES
  // =========================================================================
  app.get('/api/auth/status', (_req, res) => {
    const db = getDb();
    res.json({ setupRequired: db.owner === null && db.users.length === 0 });
  });

  app.post('/api/auth/setup', rateLimitAuth(15), async (req, res) => {
    const db = getDb();
    if (db.owner !== null || db.users.length > 0) {
      res.status(409).json({ error: 'Owner account has already been configured. Please sign in.' });
      return;
    }
    const name = sanitizePlainText(req.body?.name, 100);
    const email = sanitizePlainText(req.body?.email, 254).toLowerCase();
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!name || name.length < 2) {
      res.status(400).json({ error: 'Please provide your display name (at least 2 characters).' });
      return;
    }
    if (!isValidEmail(email)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (password.length < 8 || password.length > 128) {
      res.status(400).json({ error: 'Password must be between 8 and 128 characters.' });
      return;
    }

    const { hash, salt } = await hashPassword(password);
    const now = new Date().toISOString();
    const owner = {
      id: newId('usr'),
      name,
      email,
      bio: 'Owner and Chief Editor at JOURNALORA.',
      avatarUrl: '',
      role: 'owner' as const,
      passwordHash: hash,
      passwordSalt: salt,
      passwordVersion: crypto.randomBytes(8).toString('hex'),
      createdAt: now,
      updatedAt: now,
    };
    db.owner = owner;
    db.users = [owner];
    logActivity(db, 'user', `Owner account created (${owner.email})`, owner.name);
    await saveDb(db);
    const { token, expiresAt } = issueToken(owner);
    res.status(201).json({ token, expiresAt, owner: toPublicOwner(owner) });
  });

  app.post('/api/auth/login', rateLimitAuth(15), async (req, res) => {
    const users = findAllUsers();
    if (users.length === 0) {
      res.status(400).json({ error: 'Owner account has not been created yet. Complete initial setup first.' });
      return;
    }
    const email = sanitizePlainText(req.body?.email, 254).toLowerCase();
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!email || !password) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }

    const matched = users.find((u) => u.email.toLowerCase() === email);
    if (!matched) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }
    const ok = await verifyPassword(password, matched.passwordSalt, matched.passwordHash);
    if (!ok) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }
    const { token, expiresAt } = issueToken(matched);
    res.json({ token, expiresAt, owner: toPublicOwner(matched) });
  });

  app.get('/api/auth/me', requireAdmin, (req: AuthedRequest, res) => {
    res.json({ owner: toPublicOwner(req.owner!) });
  });

  // =========================================================================
  // PUBLIC API ROUTES (strictly published content only)
  // =========================================================================
  app.get('/api/public/bootstrap', async (_req, res) => {
    await promoteDueScheduledArticles();
    const db = getDb();
    const published = db.articles.filter((a) => a.status === 'published');
    const countsByCat = new Map<string, number>();
    const countsByTag = new Map<string, number>();
    for (const a of published) {
      countsByCat.set(a.categoryId, (countsByCat.get(a.categoryId) || 0) + 1);
      for (const tid of a.tagIds) countsByTag.set(tid, (countsByTag.get(tid) || 0) + 1);
    }

    const sortedByDate = [...published].sort((a, b) =>
      (b.publishedAt || b.createdAt).localeCompare(a.publishedAt || a.createdAt)
    );
    const featured = sortedByDate.filter((a) => a.isFeatured).slice(0, 4).map(hydrateArticle);
    const latest = sortedByDate.slice(0, 9).map(hydrateArticle);
    const popular = [...published]
      .sort((a, b) => b.viewCount - a.viewCount || (b.publishedAt || '').localeCompare(a.publishedAt || ''))
      .slice(0, 5)
      .map(hydrateArticle);

    res.json({
      settings: db.settings,
      seo: db.seoSettings,
      appearance: db.appearance,
      plugins: db.plugins,
      categories: db.categories.map((c) => ({ ...c, articleCount: countsByCat.get(c.id) || 0 })),
      tags: db.tags.map((t) => ({ ...t, articleCount: countsByTag.get(t.id) || 0 })),
      pages: db.pages.filter((p) => p.status === 'published'),
      featuredArticles: featured,
      latestArticles: latest,
      popularArticles: popular,
      totalPublished: published.length,
      ownerDisplayName: db.owner?.name || 'Editorial Desk',
    });
  });

  app.get('/api/public/pages/:slug', (req, res) => {
    const db = getDb();
    const slug = sanitizePlainText(req.params.slug, 140);
    const page = db.pages.find((p) => p.slug === slug && p.status === 'published');
    if (!page) {
      res.status(404).json({ error: 'Page not found.' });
      return;
    }
    res.json({ page });
  });

  app.get('/api/public/articles', async (req, res) => {
    await promoteDueScheduledArticles();
    const db = getDb();
    const search = sanitizePlainText(req.query.search, 120).toLowerCase();
    const categorySlug = sanitizePlainText(req.query.category, 120);
    const tagSlug = sanitizePlainText(req.query.tag, 120);
    const featuredOnly = req.query.featured === 'true';
    const sort = req.query.sort === 'popular' ? 'popular' : 'latest';
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || db.settings.postsPerPage || 12));

    let items = db.articles.filter((a) => a.status === 'published');
    if (categorySlug) {
      const cat = db.categories.find((c) => c.slug === categorySlug);
      items = cat ? items.filter((a) => a.categoryId === cat.id) : [];
    }
    if (tagSlug) {
      const tag = db.tags.find((t) => t.slug === tagSlug);
      items = tag ? items.filter((a) => a.tagIds.includes(tag.id)) : [];
    }
    if (featuredOnly) items = items.filter((a) => a.isFeatured);
    if (search) {
      items = items.filter((a) => {
        const text = `${a.title} ${a.excerpt} ${a.focusKeyword} ${stripHtml(a.contentHtml)}`.toLowerCase();
        return text.includes(search);
      });
    }

    if (sort === 'popular') {
      items.sort((a, b) => b.viewCount - a.viewCount || (b.publishedAt || '').localeCompare(a.publishedAt || ''));
    } else {
      items.sort((a, b) => (b.publishedAt || b.createdAt).localeCompare(a.publishedAt || a.createdAt));
    }

    const total = items.length;
    const start = (page - 1) * limit;
    res.json({
      articles: items.slice(start, start + limit).map(hydrateArticle),
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    });
  });

  app.get('/api/public/articles/:slug', async (req, res) => {
    await promoteDueScheduledArticles();
    const db = getDb();
    const slug = sanitizePlainText(req.params.slug, 140);
    const article = db.articles.find((a) => a.slug === slug && a.status === 'published');
    if (!article) {
      res.status(404).json({ error: 'Article not found.' });
      return;
    }

    if (req.query.track !== 'false' && db.plugins.enableViewCounter) {
      article.viewCount += 1;
      await saveDb(db);
    }

    const related = db.articles
      .filter((a) => a.status === 'published' && a.id !== article.id)
      .map((a) => {
        let score = 0;
        if (a.categoryId === article.categoryId) score += 3;
        score += a.tagIds.filter((t) => article.tagIds.includes(t)).length * 2;
        return { a, score };
      })
      .sort((x, y) => y.score - x.score || (y.a.publishedAt || '').localeCompare(x.a.publishedAt || ''))
      .slice(0, 3)
      .map((entry) => hydrateArticle(entry.a));

    const comments = db.plugins.enableComments
      ? db.comments
          .filter((c) => c.articleId === article.id && c.status === 'approved')
          .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
          .map(({ authorEmail: _omit, ...safe }) => safe)
      : [];

    res.json({ article: hydrateArticle(article), relatedArticles: related, comments });
  });

  app.post('/api/public/articles/:slug/comments', async (req, res) => {
    const db = getDb();
    if (!db.plugins.enableComments) {
      res.status(403).json({ error: 'Comments are currently disabled.' });
      return;
    }
    const slug = sanitizePlainText(req.params.slug, 140);
    const article = db.articles.find((a) => a.slug === slug && a.status === 'published');
    if (!article) {
      res.status(404).json({ error: 'Article not found.' });
      return;
    }
    const authorName = sanitizePlainText(req.body?.authorName, 80);
    const authorEmail = sanitizePlainText(req.body?.authorEmail, 254).toLowerCase();
    const content = sanitizePlainText(req.body?.content, 2000);
    if (!authorName || !isValidEmail(authorEmail) || content.length < 3) {
      res.status(400).json({ error: 'Please provide your name, valid email, and comment.' });
      return;
    }
    const status: CommentStatus = db.plugins.autoApproveComments ? 'approved' : 'pending';
    const comment: ArticleComment = {
      id: newId('cmt'),
      articleId: article.id,
      authorName,
      authorEmail,
      content,
      status,
      parentId: null,
      isAdminReply: false,
      createdAt: new Date().toISOString(),
    };
    db.comments.unshift(comment);
    logActivity(db, 'comment', `New comment on "${article.title}" (${status})`, authorName);
    await saveDb(db);
    res.status(201).json({
      message:
        status === 'approved'
          ? 'Your comment has been published.'
          : 'Your comment is awaiting moderation by the editor.',
      comment: { ...comment, authorEmail: undefined },
    });
  });

  app.post('/api/public/newsletter', async (req, res) => {
    const db = getDb();
    if (!db.plugins.enableNewsletter) {
      res.status(403).json({ error: 'Newsletter subscriptions are currently disabled.' });
      return;
    }
    const email = sanitizePlainText(req.body?.email, 254).toLowerCase();
    if (!isValidEmail(email)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (db.subscribers.some((s) => s.email === email)) {
      res.json({ message: 'You are already subscribed to JOURNALORA dispatches.' });
      return;
    }
    db.subscribers.unshift({ id: newId('sub'), email, subscribedAt: new Date().toISOString() });
    await saveDb(db);
    res.status(201).json({ message: 'Thank you for subscribing to JOURNALORA.' });
  });

  app.post('/api/public/contact', async (req, res) => {
    const name = sanitizePlainText(req.body?.name, 100);
    const email = sanitizePlainText(req.body?.email, 254).toLowerCase();
    const subject = sanitizePlainText(req.body?.subject, 160);
    const message = sanitizePlainText(req.body?.message, 4000);
    if (!name || !isValidEmail(email) || !subject || message.length < 10) {
      res.status(400).json({ error: 'Please complete all fields (message must be at least 10 characters).' });
      return;
    }
    const db = getDb();
    db.contactMessages.unshift({
      id: newId('msg'),
      name,
      email,
      subject,
      message,
      read: false,
      createdAt: new Date().toISOString(),
    });
    logActivity(db, 'comment', `Contact message received: "${subject}"`, name);
    await saveDb(db);
    res.status(201).json({ message: 'Your message has been delivered to the editorial desk.' });
  });

  // =========================================================================
  // PROTECTED ADMIN ROUTES
  // =========================================================================
  app.get('/api/admin/overview', requireAdmin, async (_req, res) => {
    await promoteDueScheduledArticles();
    const db = getDb();
    const published = db.articles.filter((a) => a.status === 'published');
    const drafts = db.articles.filter((a) => a.status === 'draft');
    const scheduled = db.articles.filter((a) => a.status === 'scheduled');
    const totalViews = db.articles.reduce((sum, a) => sum + (a.viewCount || 0), 0);

    const recentArticles = [...db.articles]
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .slice(0, 6)
      .map(hydrateArticle);

    const scheduledArticles = [...scheduled]
      .sort((a, b) => (a.scheduledFor || '').localeCompare(b.scheduledFor || ''))
      .slice(0, 5)
      .map(hydrateArticle);

    const recentComments = [...db.comments]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 5)
      .map(hydrateComment);

    const categoryStats = db.categories.map((c) => ({
      id: c.id,
      name: c.name,
      count: published.filter((a) => a.categoryId === c.id).length,
    }));

    // Build last 6 months publishing statistics from real DB dates
    const now = new Date();
    const monthlyPublishing: Array<{ label: string; published: number; drafts: number }> = [];
    for (let i = 5; i >= 0; i -= 1) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const y = d.getFullYear();
      const m = d.getMonth();
      const label = d.toLocaleDateString('en-US', { month: 'short' });
      let pubCount = 0;
      let draftCount = 0;
      for (const a of db.articles) {
        const ref = new Date(a.status === 'published' && a.publishedAt ? a.publishedAt : a.createdAt);
        if (ref.getFullYear() === y && ref.getMonth() === m) {
          if (a.status === 'published') pubCount += 1;
          else draftCount += 1;
        }
      }
      monthlyPublishing.push({ label, published: pubCount, drafts: draftCount });
    }

    res.json({
      totalPublished: published.length,
      totalDrafts: drafts.length,
      totalScheduled: scheduled.length,
      totalArticles: db.articles.length,
      totalPages: db.pages.length,
      publishedPages: db.pages.filter((p) => p.status === 'published').length,
      totalCategories: db.categories.length,
      totalTags: db.tags.length,
      totalMedia: db.media.length,
      totalSubscribers: db.subscribers.length,
      unreadMessages: db.contactMessages.filter((m) => !m.read).length,
      pendingComments: db.comments.filter((c) => c.status === 'pending').length,
      approvedComments: db.comments.filter((c) => c.status === 'approved').length,
      totalComments: db.comments.length,
      totalViews,
      recentArticles,
      recentComments,
      scheduledArticles,
      categoryStats,
      monthlyPublishing,
      activity: db.activity.slice(0, 12),
    });
  });

  // --- Articles ---
  app.get('/api/admin/articles', requireAdmin, async (req, res) => {
    await promoteDueScheduledArticles();
    const db = getDb();
    const statusFilter =
      req.query.status === 'published' || req.query.status === 'draft' || req.query.status === 'scheduled'
        ? req.query.status
        : 'all';
    const search = sanitizePlainText(req.query.search, 120).toLowerCase();
    const categoryId = sanitizePlainText(req.query.categoryId, 80);

    let items = [...db.articles];
    if (statusFilter !== 'all') items = items.filter((a) => a.status === statusFilter);
    if (categoryId) items = items.filter((a) => a.categoryId === categoryId);
    if (search) items = items.filter((a) => `${a.title} ${a.slug} ${a.excerpt}`.toLowerCase().includes(search));
    items.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    res.json({ articles: items.map(hydrateArticle) });
  });

  app.get('/api/admin/articles/:id', requireAdmin, (req, res) => {
    const article = getDb().articles.find((a) => a.id === req.params.id);
    if (!article) {
      res.status(404).json({ error: 'Article not found.' });
      return;
    }
    res.json({ article: hydrateArticle(article) });
  });

  app.post('/api/admin/articles', requireAdmin, async (req: AuthedRequest, res) => {
    const db = getDb();
    const title = sanitizePlainText(req.body?.title, 220);
    if (!title) {
      res.status(400).json({ error: 'Article title is required.' });
      return;
    }
    const contentHtml = sanitizeRichText(typeof req.body?.contentHtml === 'string' ? req.body.contentHtml : '');
    const { status, scheduledFor } = parseArticleStatus(req.body?.status, req.body?.scheduledFor);

    const recentDup = db.articles.find(
      (a) =>
        a.title.toLowerCase() === title.toLowerCase() &&
        a.status === status &&
        Date.now() - new Date(a.createdAt).getTime() < 10_000
    );
    if (recentDup) {
      res.status(200).json({ article: hydrateArticle(recentDup) });
      return;
    }

    const existingSlugs = new Set(db.articles.map((a) => a.slug));
    const slug = uniqueSlug(sanitizePlainText(req.body?.slug, 140) || title, existingSlugs, 'post');
    const requestedCatId = sanitizePlainText(req.body?.categoryId, 80);
    const validCategory = db.categories.find((c) => c.id === requestedCatId) || db.categories[0];
    const tagIds = (Array.isArray(req.body?.tagIds) ? req.body.tagIds : [])
      .filter((id: unknown): id is string => typeof id === 'string')
      .filter((id: string) => db.tags.some((t) => t.id === id));

    const now = new Date().toISOString();
    const article: Article = {
      id: newId('art'),
      title,
      slug,
      excerpt: sanitizePlainText(req.body?.excerpt, 500) || stripHtml(contentHtml).slice(0, 220),
      contentHtml,
      featuredImage: sanitizeImageUrl(req.body?.featuredImage || ''),
      featuredImageAlt: sanitizePlainText(req.body?.featuredImageAlt, 240),
      categoryId: validCategory ? validCategory.id : '',
      tagIds: Array.from(new Set(tagIds)),
      status,
      scheduledFor,
      isFeatured: Boolean(req.body?.isFeatured),
      viewCount: 0,
      readTimeMinutes: calculateReadTime(contentHtml),
      seoTitle: sanitizePlainText(req.body?.seoTitle, 160),
      metaDescription: sanitizePlainText(req.body?.metaDescription, 320),
      focusKeyword: sanitizePlainText(req.body?.focusKeyword, 100),
      authorName: sanitizePlainText(req.body?.authorName, 100) || req.owner!.name,
      publishedAt: status === 'published' ? now : null,
      createdAt: now,
      updatedAt: now,
    };

    db.articles.unshift(article);
    logActivity(
      db,
      'post',
      status === 'published'
        ? `Published post "${article.title}"`
        : status === 'scheduled'
          ? `Scheduled post "${article.title}"`
          : `Saved draft "${article.title}"`,
      req.owner!.name
    );
    await saveDb(db);
    res.status(201).json({ article: hydrateArticle(article) });
  });

  app.put('/api/admin/articles/:id', requireAdmin, async (req: AuthedRequest, res) => {
    const db = getDb();
    const idx = db.articles.findIndex((a) => a.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Article not found.' });
      return;
    }
    const current = db.articles[idx];
    const title = sanitizePlainText(req.body?.title, 220) || current.title;
    const contentHtml = sanitizeRichText(
      typeof req.body?.contentHtml === 'string' ? req.body.contentHtml : current.contentHtml
    );
    const { status, scheduledFor } =
      req.body?.status !== undefined
        ? parseArticleStatus(req.body.status, req.body?.scheduledFor ?? current.scheduledFor)
        : { status: current.status, scheduledFor: current.scheduledFor };

    const otherSlugs = new Set(db.articles.filter((a) => a.id !== current.id).map((a) => a.slug));
    const slug = uniqueSlug(sanitizePlainText(req.body?.slug, 140) || current.slug || title, otherSlugs, 'post');
    const validCategory = db.categories.find((c) => c.id === sanitizePlainText(req.body?.categoryId, 80));
    const rawTagIds = Array.isArray(req.body?.tagIds) ? req.body.tagIds : current.tagIds;
    const tagIds = rawTagIds
      .filter((id: unknown): id is string => typeof id === 'string')
      .filter((id: string) => db.tags.some((t) => t.id === id));

    const now = new Date().toISOString();
    const updated: Article = {
      ...current,
      title,
      slug,
      excerpt: req.body?.excerpt !== undefined ? sanitizePlainText(req.body.excerpt, 500) : current.excerpt,
      contentHtml,
      featuredImage:
        req.body?.featuredImage !== undefined
          ? sanitizeImageUrl(req.body.featuredImage)
          : current.featuredImage,
      featuredImageAlt:
        req.body?.featuredImageAlt !== undefined
          ? sanitizePlainText(req.body.featuredImageAlt, 240)
          : current.featuredImageAlt,
      categoryId: validCategory ? validCategory.id : current.categoryId,
      tagIds: Array.from(new Set(tagIds)),
      status,
      scheduledFor,
      isFeatured: req.body?.isFeatured !== undefined ? Boolean(req.body.isFeatured) : current.isFeatured,
      readTimeMinutes: calculateReadTime(contentHtml),
      seoTitle: req.body?.seoTitle !== undefined ? sanitizePlainText(req.body.seoTitle, 160) : current.seoTitle,
      metaDescription:
        req.body?.metaDescription !== undefined
          ? sanitizePlainText(req.body.metaDescription, 320)
          : current.metaDescription,
      focusKeyword:
        req.body?.focusKeyword !== undefined ? sanitizePlainText(req.body.focusKeyword, 100) : current.focusKeyword,
      authorName:
        req.body?.authorName !== undefined
          ? sanitizePlainText(req.body.authorName, 100) || req.owner!.name
          : current.authorName,
      publishedAt: status === 'published' ? current.publishedAt || now : null,
      updatedAt: now,
    };

    db.articles[idx] = updated;
    logActivity(db, 'post', `Updated post "${updated.title}" (${updated.status})`, req.owner!.name);
    await saveDb(db);
    res.json({ article: hydrateArticle(updated) });
  });

  app.patch('/api/admin/articles/:id/status', requireAdmin, async (req: AuthedRequest, res) => {
    const db = getDb();
    const article = db.articles.find((a) => a.id === req.params.id);
    if (!article) {
      res.status(404).json({ error: 'Article not found.' });
      return;
    }
    const { status, scheduledFor } = parseArticleStatus(req.body?.status, req.body?.scheduledFor);
    article.status = status;
    article.scheduledFor = scheduledFor;
    article.publishedAt = status === 'published' ? article.publishedAt || new Date().toISOString() : null;
    article.updatedAt = new Date().toISOString();
    logActivity(db, 'post', `Changed status of "${article.title}" to ${status}`, req.owner!.name);
    await saveDb(db);
    res.json({ article: hydrateArticle(article) });
  });

  app.delete('/api/admin/articles/:id', requireAdmin, async (req: AuthedRequest, res) => {
    const db = getDb();
    const idx = db.articles.findIndex((a) => a.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Article not found.' });
      return;
    }
    const [removed] = db.articles.splice(idx, 1);
    db.comments = db.comments.filter((c) => c.articleId !== removed.id);
    logActivity(db, 'post', `Deleted post "${removed.title}"`, req.owner!.name);
    await saveDb(db);
    res.json({ ok: true });
  });

  // --- Pages ---
  app.get('/api/admin/pages', requireAdmin, (_req, res) => {
    const pages = [...getDb().pages].sort((a, b) => Number(b.isSystem) - Number(a.isSystem) || a.title.localeCompare(b.title));
    res.json({ pages });
  });

  app.get('/api/admin/pages/:id', requireAdmin, (req, res) => {
    const page = getDb().pages.find((p) => p.id === req.params.id);
    if (!page) {
      res.status(404).json({ error: 'Page not found.' });
      return;
    }
    res.json({ page });
  });

  app.post('/api/admin/pages', requireAdmin, async (req: AuthedRequest, res) => {
    const db = getDb();
    const title = sanitizePlainText(req.body?.title, 160);
    if (!title) {
      res.status(400).json({ error: 'Page title is required.' });
      return;
    }
    const contentHtml = sanitizeRichText(typeof req.body?.contentHtml === 'string' ? req.body.contentHtml : '');
    const existingSlugs = new Set(db.pages.map((p) => p.slug));
    const slug = uniqueSlug(sanitizePlainText(req.body?.slug, 120) || title, existingSlugs, 'page');
    const now = new Date().toISOString();
    const page: SitePage = {
      id: newId('page'),
      title,
      slug,
      contentHtml,
      excerpt: sanitizePlainText(req.body?.excerpt, 300),
      status: req.body?.status === 'draft' ? 'draft' : 'published',
      isSystem: false,
      seoTitle: sanitizePlainText(req.body?.seoTitle, 160),
      metaDescription: sanitizePlainText(req.body?.metaDescription, 320),
      authorName: req.owner!.name,
      createdAt: now,
      updatedAt: now,
    };
    db.pages.push(page);
    logActivity(db, 'page', `Created page "${page.title}"`, req.owner!.name);
    await saveDb(db);
    res.status(201).json({ page });
  });

  app.put('/api/admin/pages/:id', requireAdmin, async (req: AuthedRequest, res) => {
    const db = getDb();
    const page = db.pages.find((p) => p.id === req.params.id);
    if (!page) {
      res.status(404).json({ error: 'Page not found.' });
      return;
    }
    page.title = sanitizePlainText(req.body?.title, 160) || page.title;
    if (!page.isSystem) {
      const otherSlugs = new Set(db.pages.filter((p) => p.id !== page.id).map((p) => p.slug));
      page.slug = uniqueSlug(sanitizePlainText(req.body?.slug, 120) || page.slug, otherSlugs, 'page');
    }
    if (typeof req.body?.contentHtml === 'string') {
      page.contentHtml = sanitizeRichText(req.body.contentHtml);
    }
    if (req.body?.excerpt !== undefined) page.excerpt = sanitizePlainText(req.body.excerpt, 300);
    if (req.body?.status === 'draft' || req.body?.status === 'published') page.status = req.body.status;
    if (req.body?.seoTitle !== undefined) page.seoTitle = sanitizePlainText(req.body.seoTitle, 160);
    if (req.body?.metaDescription !== undefined) page.metaDescription = sanitizePlainText(req.body.metaDescription, 320);
    page.updatedAt = new Date().toISOString();

    // Sync system page edits back into settings fields for unified presentation
    if (page.systemKey === 'about') {
      db.settings.aboutHeading = page.excerpt || db.settings.aboutHeading;
      db.settings.aboutBody = stripHtml(page.contentHtml);
    } else if (page.systemKey === 'privacy-policy') {
      db.settings.privacyPolicyBody = stripHtml(page.contentHtml);
    } else if (page.systemKey === 'terms') {
      db.settings.termsBody = stripHtml(page.contentHtml);
    }

    logActivity(db, 'page', `Updated page "${page.title}"`, req.owner!.name);
    await saveDb(db);
    res.json({ page });
  });

  app.delete('/api/admin/pages/:id', requireAdmin, async (req: AuthedRequest, res) => {
    const db = getDb();
    const idx = db.pages.findIndex((p) => p.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Page not found.' });
      return;
    }
    if (db.pages[idx].isSystem) {
      res.status(400).json({ error: 'Core system pages (About, Contact, Privacy, Terms) cannot be deleted.' });
      return;
    }
    const [removed] = db.pages.splice(idx, 1);
    logActivity(db, 'page', `Deleted page "${removed.title}"`, req.owner!.name);
    await saveDb(db);
    res.json({ ok: true });
  });

  // --- Comments ---
  app.get('/api/admin/comments', requireAdmin, (req, res) => {
    const db = getDb();
    const statusFilter =
      req.query.status === 'pending' ||
      req.query.status === 'approved' ||
      req.query.status === 'spam' ||
      req.query.status === 'trash'
        ? req.query.status
        : 'all';
    let items = [...db.comments];
    if (statusFilter !== 'all') items = items.filter((c) => c.status === statusFilter);
    items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    res.json({ comments: items.map(hydrateComment) });
  });

  app.patch('/api/admin/comments/:id', requireAdmin, async (req: AuthedRequest, res) => {
    const db = getDb();
    const c = db.comments.find((item) => item.id === req.params.id);
    if (!c) {
      res.status(404).json({ error: 'Comment not found.' });
      return;
    }
    if (['pending', 'approved', 'spam', 'trash'].includes(req.body?.status)) {
      c.status = req.body.status as CommentStatus;
    }
    logActivity(db, 'comment', `Moderated comment by ${c.authorName} → ${c.status}`, req.owner!.name);
    await saveDb(db);
    res.json({ comment: hydrateComment(c) });
  });

  app.post('/api/admin/comments/:id/reply', requireAdmin, async (req: AuthedRequest, res) => {
    const db = getDb();
    const parent = db.comments.find((item) => item.id === req.params.id);
    if (!parent) {
      res.status(404).json({ error: 'Parent comment not found.' });
      return;
    }
    const content = sanitizePlainText(req.body?.content, 2000);
    if (!content) {
      res.status(400).json({ error: 'Reply content is required.' });
      return;
    }
    const reply: ArticleComment = {
      id: newId('cmt'),
      articleId: parent.articleId,
      authorName: req.owner!.name,
      authorEmail: req.owner!.email,
      content,
      status: 'approved',
      parentId: parent.id,
      isAdminReply: true,
      createdAt: new Date().toISOString(),
    };
    parent.status = 'approved';
    db.comments.unshift(reply);
    logActivity(db, 'comment', `Replied to comment by ${parent.authorName}`, req.owner!.name);
    await saveDb(db);
    res.status(201).json({ comment: hydrateComment(reply) });
  });

  app.delete('/api/admin/comments/:id', requireAdmin, async (req, res) => {
    const db = getDb();
    db.comments = db.comments.filter((c) => c.id !== req.params.id && c.parentId !== req.params.id);
    await saveDb(db);
    res.json({ ok: true });
  });

  // --- Categories ---
  app.get('/api/admin/categories', requireAdmin, (_req, res) => {
    const db = getDb();
    const counts = new Map<string, number>();
    for (const a of db.articles) counts.set(a.categoryId, (counts.get(a.categoryId) || 0) + 1);
    res.json({ categories: db.categories.map((c) => ({ ...c, articleCount: counts.get(c.id) || 0 })) });
  });

  app.post('/api/admin/categories', requireAdmin, async (req: AuthedRequest, res) => {
    const db = getDb();
    const name = sanitizePlainText(req.body?.name, 80);
    if (!name) {
      res.status(400).json({ error: 'Category name is required.' });
      return;
    }
    const slug = uniqueSlug(sanitizePlainText(req.body?.slug, 80) || name, new Set(db.categories.map((c) => c.slug)), 'category');
    const category: Category = {
      id: newId('cat'),
      name,
      slug,
      description: sanitizePlainText(req.body?.description, 300),
      createdAt: new Date().toISOString(),
    };
    db.categories.push(category);
    logActivity(db, 'settings', `Created category "${name}"`, req.owner!.name);
    await saveDb(db);
    res.status(201).json({ category: { ...category, articleCount: 0 } });
  });

  app.put('/api/admin/categories/:id', requireAdmin, async (req, res) => {
    const db = getDb();
    const cat = db.categories.find((c) => c.id === req.params.id);
    if (!cat) {
      res.status(404).json({ error: 'Category not found.' });
      return;
    }
    const name = sanitizePlainText(req.body?.name, 80);
    if (!name) {
      res.status(400).json({ error: 'Category name is required.' });
      return;
    }
    const otherSlugs = new Set(db.categories.filter((c) => c.id !== cat.id).map((c) => c.slug));
    cat.name = name;
    cat.slug = uniqueSlug(sanitizePlainText(req.body?.slug, 80) || name, otherSlugs, 'category');
    cat.description = sanitizePlainText(req.body?.description, 300);
    await saveDb(db);
    res.json({ category: cat });
  });

  app.delete('/api/admin/categories/:id', requireAdmin, async (req, res) => {
    const db = getDb();
    if (db.categories.length <= 1) {
      res.status(400).json({ error: 'At least one category must remain.' });
      return;
    }
    const idx = db.categories.findIndex((c) => c.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Category not found.' });
      return;
    }
    const [removed] = db.categories.splice(idx, 1);
    const fallbackCat = db.categories[0];
    for (const a of db.articles) if (a.categoryId === removed.id) a.categoryId = fallbackCat.id;
    await saveDb(db);
    res.json({ ok: true, reassignedTo: fallbackCat.name });
  });

  // --- Tags ---
  app.get('/api/admin/tags', requireAdmin, (_req, res) => {
    const db = getDb();
    const counts = new Map<string, number>();
    for (const a of db.articles) for (const tid of a.tagIds) counts.set(tid, (counts.get(tid) || 0) + 1);
    res.json({ tags: db.tags.map((t) => ({ ...t, articleCount: counts.get(t.id) || 0 })) });
  });

  app.post('/api/admin/tags', requireAdmin, async (req, res) => {
    const db = getDb();
    const name = sanitizePlainText(req.body?.name, 60);
    if (!name) {
      res.status(400).json({ error: 'Tag name is required.' });
      return;
    }
    const slug = slugify(sanitizePlainText(req.body?.slug, 60) || name);
    const existing = db.tags.find((t) => t.slug === slug);
    if (existing) {
      res.status(409).json({ error: 'A tag with this name already exists.', tag: existing });
      return;
    }
    const tag: Tag = { id: newId('tag'), name, slug, createdAt: new Date().toISOString() };
    db.tags.push(tag);
    await saveDb(db);
    res.status(201).json({ tag: { ...tag, articleCount: 0 } });
  });

  app.put('/api/admin/tags/:id', requireAdmin, async (req, res) => {
    const db = getDb();
    const tag = db.tags.find((t) => t.id === req.params.id);
    if (!tag) {
      res.status(404).json({ error: 'Tag not found.' });
      return;
    }
    const name = sanitizePlainText(req.body?.name, 60);
    if (!name) {
      res.status(400).json({ error: 'Tag name is required.' });
      return;
    }
    const otherSlugs = new Set(db.tags.filter((t) => t.id !== tag.id).map((t) => t.slug));
    tag.name = name;
    tag.slug = uniqueSlug(sanitizePlainText(req.body?.slug, 60) || name, otherSlugs, 'tag');
    await saveDb(db);
    res.json({ tag });
  });

  app.delete('/api/admin/tags/:id', requireAdmin, async (req, res) => {
    const db = getDb();
    const idx = db.tags.findIndex((t) => t.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Tag not found.' });
      return;
    }
    const [removed] = db.tags.splice(idx, 1);
    for (const a of db.articles) a.tagIds = a.tagIds.filter((id) => id !== removed.id);
    await saveDb(db);
    res.json({ ok: true });
  });

  // --- Media Library ---
  app.get('/api/admin/media', requireAdmin, (_req, res) => {
    res.json({ media: [...getDb().media].sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt)) });
  });

  app.post('/api/admin/media/upload', requireAdmin, (req: AuthedRequest, res) => {
    upload.single('file')(req, res, async (err: unknown) => {
      if (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Upload failed.' });
        return;
      }
      const file = req.file;
      if (!file) {
        res.status(400).json({ error: 'No image file provided.' });
        return;
      }
      if (!matchesImageMagicBytes(file.path, file.mimetype)) {
        fs.unlink(file.path, () => {});
        res.status(400).json({ error: 'File content does not match a valid image format.' });
        return;
      }
      const db = getDb();
      const item: MediaItem = {
        id: newId('med'),
        filename: file.filename,
        originalName: sanitizePlainText(path.basename(file.originalname), 160) || file.filename,
        mimeType: file.mimetype,
        size: file.size,
        url: `/uploads/${file.filename}`,
        altText: sanitizePlainText(req.body?.altText, 240) || sanitizePlainText(path.parse(file.originalname).name, 120),
        caption: sanitizePlainText(req.body?.caption, 300),
        uploadedAt: new Date().toISOString(),
      };
      db.media.unshift(item);
      logActivity(db, 'media', `Uploaded image "${item.originalName}"`, req.owner!.name);
      await saveDb(db);
      res.status(201).json({ media: item });
    });
  });

  app.put('/api/admin/media/:id', requireAdmin, async (req, res) => {
    const db = getDb();
    const item = db.media.find((m) => m.id === req.params.id);
    if (!item) {
      res.status(404).json({ error: 'Media item not found.' });
      return;
    }
    item.altText = sanitizePlainText(req.body?.altText, 240);
    item.caption = sanitizePlainText(req.body?.caption, 300);
    await saveDb(db);
    res.json({ media: item });
  });

  app.delete('/api/admin/media/:id', requireAdmin, async (req, res) => {
    const db = getDb();
    const idx = db.media.findIndex((m) => m.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Media item not found.' });
      return;
    }
    const [removed] = db.media.splice(idx, 1);
    const resolved = path.resolve(UPLOADS_DIR, path.basename(removed.filename));
    if (resolved.startsWith(UPLOADS_DIR + path.sep) && fs.existsSync(resolved)) {
      fs.unlinkSync(resolved);
    }
    await saveDb(db);
    res.json({ ok: true });
  });

  // --- Subscribers & Messages ---
  app.get('/api/admin/subscribers', requireAdmin, (_req, res) => {
    res.json({ subscribers: getDb().subscribers });
  });

  app.delete('/api/admin/subscribers/:id', requireAdmin, async (req, res) => {
    const db = getDb();
    db.subscribers = db.subscribers.filter((s) => s.id !== req.params.id);
    await saveDb(db);
    res.json({ ok: true });
  });

  app.get('/api/admin/messages', requireAdmin, (_req, res) => {
    res.json({ messages: getDb().contactMessages });
  });

  app.patch('/api/admin/messages/:id/read', requireAdmin, async (req, res) => {
    const db = getDb();
    const msg = db.contactMessages.find((m) => m.id === req.params.id);
    if (!msg) {
      res.status(404).json({ error: 'Message not found.' });
      return;
    }
    msg.read = req.body?.read !== undefined ? Boolean(req.body.read) : true;
    await saveDb(db);
    res.json({ message: msg });
  });

  app.delete('/api/admin/messages/:id', requireAdmin, async (req, res) => {
    const db = getDb();
    db.contactMessages = db.contactMessages.filter((m) => m.id !== req.params.id);
    await saveDb(db);
    res.json({ ok: true });
  });

  // --- Appearance (Themes, Menus, Customizer) ---
  app.get('/api/admin/appearance', requireAdmin, (_req, res) => {
    res.json({ appearance: getDb().appearance });
  });

  app.put('/api/admin/appearance', requireAdmin, requireRole('owner', 'editor'), async (req: AuthedRequest, res) => {
    const db = getDb();
    const b = req.body || {};
    const themeId = VALID_THEMES.includes(b.themeId) ? (b.themeId as PublicThemeId) : db.appearance.themeId;
    const rawMenu = Array.isArray(b.menuItems) ? b.menuItems : db.appearance.menuItems;
    const menuItems = rawMenu
      .slice(0, 10)
      .filter((m: unknown) => m && typeof m === 'object')
      .map((m: { id?: unknown; label?: unknown; path?: unknown; isExternal?: unknown }) => ({
        id: sanitizePlainText(m.id, 40) || newId('menu'),
        label: sanitizePlainText(m.label, 30) || 'Link',
        path: sanitizeMenuPath(typeof m.path === 'string' ? m.path : '/'),
        isExternal: Boolean(m.isExternal),
      }));

    db.appearance = {
      themeId,
      accentColor: sanitizeAccentHex(b.accentColor),
      showDateRibbon: b.showDateRibbon !== false,
      menuItems: menuItems.length > 0 ? menuItems : db.appearance.menuItems,
    };
    logActivity(db, 'settings', `Updated appearance (theme: ${themeId})`, req.owner!.name);
    await saveDb(db);
    res.json({ appearance: db.appearance });
  });

  // --- Plugins / Integrations ---
  app.get('/api/admin/plugins', requireAdmin, (_req, res) => {
    res.json({ plugins: getDb().plugins });
  });

  app.put('/api/admin/plugins', requireAdmin, requireRole('owner'), async (req: AuthedRequest, res) => {
    const db = getDb();
    const b = req.body || {};
    db.plugins = {
      enableComments: b.enableComments !== false,
      autoApproveComments: Boolean(b.autoApproveComments),
      enableNewsletter: b.enableNewsletter !== false,
      enableReadingProgress: b.enableReadingProgress !== false,
      enableViewCounter: b.enableViewCounter !== false,
      enableSocialSharing: b.enableSocialSharing !== false,
      enableSchemaMarkup: b.enableSchemaMarkup !== false,
      enableSitemap: b.enableSitemap !== false,
    };
    logActivity(db, 'settings', 'Updated plugin modules configuration', req.owner!.name);
    await saveDb(db);
    res.json({ plugins: db.plugins });
  });

  // --- Users (Owner-only management) ---
  app.get('/api/admin/users', requireAdmin, (_req, res) => {
    res.json({ users: findAllUsers().map(toPublicOwner) });
  });

  app.post('/api/admin/users', requireAdmin, requireRole('owner'), async (req: AuthedRequest, res) => {
    const db = getDb();
    const name = sanitizePlainText(req.body?.name, 100);
    const email = sanitizePlainText(req.body?.email, 254).toLowerCase();
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const role: UserRole =
      req.body?.role === 'editor' || req.body?.role === 'author' ? req.body.role : 'author';

    if (!name || !isValidEmail(email) || password.length < 8) {
      res.status(400).json({ error: 'Name, valid email, and password (min 8 chars) are required.' });
      return;
    }
    if (findAllUsers().some((u) => u.email.toLowerCase() === email)) {
      res.status(409).json({ error: 'A user with this email already exists.' });
      return;
    }
    const { hash, salt } = await hashPassword(password);
    const now = new Date().toISOString();
    const user = {
      id: newId('usr'),
      name,
      email,
      bio: sanitizePlainText(req.body?.bio, 400),
      avatarUrl: '',
      role,
      passwordHash: hash,
      passwordSalt: salt,
      passwordVersion: crypto.randomBytes(8).toString('hex'),
      createdAt: now,
      updatedAt: now,
    };
    db.users.push(user);
    logActivity(db, 'user', `Added ${role} user "${name}"`, req.owner!.name);
    await saveDb(db);
    res.status(201).json({ user: toPublicOwner(user) });
  });

  app.delete('/api/admin/users/:id', requireAdmin, requireRole('owner'), async (req: AuthedRequest, res) => {
    const db = getDb();
    const target = db.users.find((u) => u.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    if (target.role === 'owner') {
      res.status(400).json({ error: 'The permanent owner account cannot be deleted.' });
      return;
    }
    db.users = db.users.filter((u) => u.id !== target.id);
    logActivity(db, 'user', `Removed user "${target.name}"`, req.owner!.name);
    await saveDb(db);
    res.json({ ok: true });
  });

  // --- Tools (Site Health, Export, Sitemap Check) ---
  app.get('/api/admin/tools/health', requireAdmin, (req, res) => {
    const db = getDb();
    const dbSize = fs.existsSync(DB_PATH) ? fs.statSync(DB_PATH).size : 0;
    const uploadsWritable = fs.existsSync(UPLOADS_DIR);
    const sitemapEntries = getSitemapEntries(req);
    const hasCustomDomain = Boolean(db.seoSettings.canonicalBaseUrl.trim());
    const hasGsc = Boolean(db.seoSettings.googleSiteVerification.trim());

    const checks: Array<{ name: string; status: 'pass' | 'warn'; detail: string }> = [
      {
        name: 'Database Persistence',
        status: dbSize > 0 ? 'pass' : 'warn',
        detail: `Active JSON store (${(dbSize / 1024).toFixed(1)} KB on disk).`,
      },
      {
        name: 'Media Upload Storage',
        status: uploadsWritable ? 'pass' : 'warn',
        detail: `${db.media.length} verified image file(s) in uploads directory.`,
      },
      {
        name: 'Dynamic XML Sitemap',
        status: db.plugins.enableSitemap ? 'pass' : 'warn',
        detail: db.plugins.enableSitemap
          ? `Serving ${sitemapEntries.length} public URLs at /sitemap.xml.`
          : 'Sitemap module is currently disabled.',
      },
      {
        name: 'Search Indexing',
        status: db.seoSettings.allowIndexing ? 'pass' : 'warn',
        detail: db.seoSettings.allowIndexing
          ? 'Public pages allow search engine indexing.'
          : 'robots.txt is currently blocking search engines.',
      },
      {
        name: 'Canonical Domain',
        status: hasCustomDomain ? 'pass' : 'warn',
        detail: hasCustomDomain
          ? `Configured as ${db.seoSettings.canonicalBaseUrl}.`
          : 'Not set yet — defaults to current host. Set your domain in SEO Settings when deploying.',
      },
      {
        name: 'Google Search Console',
        status: hasGsc ? 'pass' : 'warn',
        detail: hasGsc
          ? 'Verification meta tag is active.'
          : 'Optional verification code not yet configured.',
      },
    ];

    res.json({
      status: checks.every((c) => c.status === 'pass') ? 'good' : 'attention',
      checks,
      sitemapUrlCount: sitemapEntries.length,
      databaseSizeBytes: dbSize,
      uploadsCount: db.media.length,
    });
  });

  app.get('/api/admin/tools/sitemap-check', requireAdmin, (req, res) => {
    const entries = getSitemapEntries(req);
    const db = getDb();
    res.json({
      enabled: db.plugins.enableSitemap,
      urlCount: entries.length,
      entries: entries.slice(0, 100),
      robotsTxt: generateRobotsTxt(req),
    });
  });

  app.get('/api/admin/tools/export', requireAdmin, requireRole('owner'), (_req, res) => {
    const db = getDb();
    const safeExport = {
      exportedAt: new Date().toISOString(),
      siteName: db.settings.siteName,
      settings: db.settings,
      seoSettings: db.seoSettings,
      appearance: db.appearance,
      plugins: db.plugins,
      categories: db.categories,
      tags: db.tags,
      pages: db.pages,
      articles: db.articles,
      comments: db.comments,
      subscribers: db.subscribers,
      media: db.media,
    };
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="journalora-backup.json"');
    res.send(JSON.stringify(safeExport, null, 2));
  });

  // --- Website & SEO Settings ---
  app.get('/api/admin/settings', requireAdmin, (_req, res) => {
    const db = getDb();
    res.json({ settings: db.settings, seo: db.seoSettings });
  });

  app.put('/api/admin/settings', requireAdmin, requireRole('owner', 'editor'), async (req: AuthedRequest, res) => {
    const db = getDb();
    const b = req.body || {};
    db.settings = {
      siteName: sanitizePlainText(b.siteName, 80) || db.settings.siteName,
      tagline: sanitizePlainText(b.tagline, 140),
      siteDescription: sanitizePlainText(b.siteDescription, 400),
      contactEmail: isValidEmail(sanitizePlainText(b.contactEmail, 254))
        ? sanitizePlainText(b.contactEmail, 254)
        : db.settings.contactEmail,
      location: sanitizePlainText(b.location, 120),
      socialTwitter: sanitizeExternalUrl(b.socialTwitter || ''),
      socialFacebook: sanitizeExternalUrl(b.socialFacebook || ''),
      socialLinkedIn: sanitizeExternalUrl(b.socialLinkedIn || ''),
      socialInstagram: sanitizeExternalUrl(b.socialInstagram || ''),
      footerText: sanitizePlainText(b.footerText, 240),
      aboutHeading: sanitizePlainText(b.aboutHeading, 240),
      aboutBody: sanitizePlainText(b.aboutBody, 12000),
      privacyPolicyBody: sanitizePlainText(b.privacyPolicyBody, 16000),
      termsBody: sanitizePlainText(b.termsBody, 16000),
      postsPerPage: Math.min(36, Math.max(3, Number(b.postsPerPage) || 12)),
      timezone: sanitizePlainText(b.timezone, 60) || 'UTC',
      dateFormat: sanitizePlainText(b.dateFormat, 40) || 'MMMM D, YYYY',
    };
    logActivity(db, 'settings', 'Updated general website settings', req.owner!.name);
    await saveDb(db);
    res.json({ settings: db.settings });
  });

  app.put('/api/admin/seo', requireAdmin, requireRole('owner', 'editor'), async (req: AuthedRequest, res) => {
    const db = getDb();
    const b = req.body || {};
    db.seoSettings = {
      defaultMetaTitle: sanitizePlainText(b.defaultMetaTitle, 160),
      defaultMetaDescription: sanitizePlainText(b.defaultMetaDescription, 320),
      canonicalBaseUrl: sanitizeExternalUrl(b.canonicalBaseUrl || '').replace(/\/+$/, ''),
      googleSiteVerification: sanitizePlainText(b.googleSiteVerification, 200),
      ogDefaultImage: sanitizeImageUrl(b.ogDefaultImage || ''),
      twitterHandle: sanitizePlainText(b.twitterHandle, 60),
      robotsTxtCustom: sanitizePlainText(b.robotsTxtCustom, 2000),
      allowIndexing: b.allowIndexing !== false,
    };
    logActivity(db, 'settings', 'Updated SEO & sitemap settings', req.owner!.name);
    await saveDb(db);
    res.json({ seo: db.seoSettings });
  });

  // --- Profile ---
  app.put('/api/admin/profile', requireAdmin, async (req: AuthedRequest, res) => {
    const db = getDb();
    const user = findAllUsers().find((u) => u.id === req.owner!.id);
    if (!user) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }
    const name = sanitizePlainText(req.body?.name, 100);
    const email = sanitizePlainText(req.body?.email, 254).toLowerCase();
    const bio = sanitizePlainText(req.body?.bio, 600);
    const avatarUrl = sanitizeImageUrl(req.body?.avatarUrl || '');
    const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

    if (name) user.name = name;
    if (email) {
      if (!isValidEmail(email)) {
        res.status(400).json({ error: 'Please provide a valid email address.' });
        return;
      }
      user.email = email;
    }
    user.bio = bio;
    user.avatarUrl = avatarUrl;

    let refreshedToken: { token: string; expiresAt: string } | null = null;
    if (newPassword) {
      if (!currentPassword) {
        res.status(400).json({ error: 'Current password is required to set a new password.' });
        return;
      }
      const ok = await verifyPassword(currentPassword, user.passwordSalt, user.passwordHash);
      if (!ok) {
        res.status(403).json({ error: 'Current password is incorrect.' });
        return;
      }
      if (newPassword.length < 8 || newPassword.length > 128) {
        res.status(400).json({ error: 'New password must be between 8 and 128 characters.' });
        return;
      }
      const { hash, salt } = await hashPassword(newPassword);
      user.passwordHash = hash;
      user.passwordSalt = salt;
      user.passwordVersion = crypto.randomBytes(8).toString('hex');
      refreshedToken = issueToken(user);
    }

    user.updatedAt = new Date().toISOString();
    if (db.owner && db.owner.id === user.id) db.owner = user;
    await saveDb(db);
    res.json({
      owner: toPublicOwner(user),
      ...(refreshedToken ? { token: refreshedToken.token, expiresAt: refreshedToken.expiresAt } : {}),
    });
  });

  app.use('/api/*', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  // Frontend Serving
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'custom',
    });
    app.use(vite.middlewares);

    app.use('*', async (req: Request, res: Response) => {
      try {
        const url = req.originalUrl;
        const pathname = url.split('?')[0];
        const templatePath = path.resolve(process.cwd(), 'index.html');
        const rawTemplate = fs.readFileSync(templatePath, 'utf-8');
        const transformed = await vite.transformIndexHtml(url, rawTemplate);
        const html = injectSeoIntoHtml(transformed, pathname, req);
        res.status(200).set({ 'Content-Type': 'text/html' }).end(html);
      } catch (e) {
        vite.ssrFixStacktrace(e as Error);
        res.status(500).end((e as Error).message);
      }
    });
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir, { index: false }));

    app.get('*', (req: Request, res: Response) => {
      const pathname = req.originalUrl.split('?')[0];
      const indexPath = path.resolve(distDir, 'index.html');
      const rawHtml = fs.readFileSync(indexPath, 'utf-8');
      const html = injectSeoIntoHtml(rawHtml, pathname, req);
      res.status(200).set({ 'Content-Type': 'text/html' }).end(html);
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`JOURNALORA server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start JOURNALORA server:', err);
  process.exit(1);
});
