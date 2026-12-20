import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import multer from 'multer';
import { createServer as createViteServer } from 'vite';
import {
  getDb,
  newId,
  saveDb,
  toPublicOwner,
  UPLOADS_DIR,
} from './server/store';
import {
  hashPassword,
  issueToken,
  rateLimitAuth,
  requireAdmin,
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
  injectSeoIntoHtml,
} from './server/seo';
import type { Article, Category, MediaItem, Tag } from './src/types';

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

// Allowed image MIME types & extensions with magic-byte verification
const ALLOWED_IMAGE_TYPES: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
};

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
    if (!fs.existsSync(UPLOADS_DIR)) {
      fs.mkdirSync(UPLOADS_DIR, { recursive: true });
    }
    cb(null, UPLOADS_DIR);
  },
  filename: (_req, file, cb) => {
    const ext = ALLOWED_IMAGE_TYPES[file.mimetype] || '.bin';
    cb(null, `${crypto.randomUUID()}${ext}`);
  },
});

const upload = multer({
  storage: uploadStorage,
  limits: { fileSize: 8 * 1024 * 1024 }, // 8 MB max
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
  return { ...article, category, tags };
}

function uniqueSlug(baseInput: string, existingSlugs: Set<string>, fallback = 'item'): string {
  const base = slugify(baseInput) || fallback;
  if (!existingSlugs.has(base)) return base;
  let counter = 2;
  while (existingSlugs.has(`${base}-${counter}`)) {
    counter += 1;
  }
  return `${base}-${counter}`;
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  // Baseline security headers (avoid X-Frame-Options so preview iframe functions cleanly)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    next();
  });

  app.use(express.json({ limit: '2mb' }));

  // Initialize DB file early
  getDb();

  // Safe uploaded media serving with path-traversal protection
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

  // Dynamic SEO endpoints
  app.get('/sitemap.xml', (req, res) => {
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache');
    res.send(generateSitemapXml(req));
  });

  app.get('/robots.txt', (req, res) => {
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache');
    res.send(generateRobotsTxt(req));
  });

  // =========================================================================
  // AUTH ROUTES
  // =========================================================================

  app.get('/api/auth/status', (_req, res) => {
    const db = getDb();
    res.json({ setupRequired: db.owner === null });
  });

  app.post('/api/auth/setup', rateLimitAuth(15), async (req, res) => {
    const db = getDb();
    if (db.owner !== null) {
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
      id: newId('own'),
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
    await saveDb(db);
    const { token, expiresAt } = issueToken(owner);
    res.status(201).json({
      token,
      expiresAt,
      owner: toPublicOwner(owner),
    });
  });

  app.post('/api/auth/login', rateLimitAuth(15), async (req, res) => {
    const db = getDb();
    if (!db.owner) {
      res.status(400).json({ error: 'Owner account has not been created yet. Complete initial setup first.' });
      return;
    }

    const email = sanitizePlainText(req.body?.email, 254).toLowerCase();
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!email || !password) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }

    const emailMatches = email === db.owner.email.toLowerCase();
    const passwordMatches = await verifyPassword(password, db.owner.passwordSalt, db.owner.passwordHash);
    if (!emailMatches || !passwordMatches) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const { token, expiresAt } = issueToken(db.owner);
    res.json({
      token,
      expiresAt,
      owner: toPublicOwner(db.owner),
    });
  });

  app.get('/api/auth/me', requireAdmin, (req: AuthedRequest, res) => {
    res.json({ owner: toPublicOwner(req.owner!) });
  });

  // =========================================================================
  // PUBLIC API ROUTES (strictly published content only)
  // =========================================================================

  app.get('/api/public/bootstrap', (_req, res) => {
    const db = getDb();
    const published = db.articles.filter((a) => a.status === 'published');
    const countsByCat = new Map<string, number>();
    const countsByTag = new Map<string, number>();

    for (const a of published) {
      countsByCat.set(a.categoryId, (countsByCat.get(a.categoryId) || 0) + 1);
      for (const tid of a.tagIds) {
        countsByTag.set(tid, (countsByTag.get(tid) || 0) + 1);
      }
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
      categories: db.categories.map((c) => ({ ...c, articleCount: countsByCat.get(c.id) || 0 })),
      tags: db.tags.map((t) => ({ ...t, articleCount: countsByTag.get(t.id) || 0 })),
      featuredArticles: featured,
      latestArticles: latest,
      popularArticles: popular,
      totalPublished: published.length,
      ownerDisplayName: db.owner?.name || 'Editorial Desk',
    });
  });

  app.get('/api/public/articles', (req, res) => {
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
    if (featuredOnly) {
      items = items.filter((a) => a.isFeatured);
    }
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
    const paginated = items.slice(start, start + limit).map(hydrateArticle);

    res.json({ articles: paginated, total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) });
  });

  app.get('/api/public/articles/:slug', async (req, res) => {
    const db = getDb();
    const slug = sanitizePlainText(req.params.slug, 140);
    const article = db.articles.find((a) => a.slug === slug && a.status === 'published');
    if (!article) {
      res.status(404).json({ error: 'Article not found.' });
      return;
    }

    // Increment view count when reader loads article (skip prefetch via query param if needed)
    if (req.query.track !== 'false') {
      article.viewCount += 1;
      await saveDb(db);
    }

    const related = db.articles
      .filter((a) => a.status === 'published' && a.id !== article.id)
      .map((a) => {
        let score = 0;
        if (a.categoryId === article.categoryId) score += 3;
        const sharedTags = a.tagIds.filter((t) => article.tagIds.includes(t)).length;
        score += sharedTags * 2;
        return { a, score };
      })
      .sort((x, y) => y.score - x.score || (y.a.publishedAt || '').localeCompare(x.a.publishedAt || ''))
      .slice(0, 3)
      .map((entry) => hydrateArticle(entry.a));

    res.json({ article: hydrateArticle(article), relatedArticles: related });
  });

  app.post('/api/public/newsletter', async (req, res) => {
    const email = sanitizePlainText(req.body?.email, 254).toLowerCase();
    if (!isValidEmail(email)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    const db = getDb();
    if (db.subscribers.some((s) => s.email === email)) {
      res.json({ message: 'You are already subscribed to JOURNALORA dispatches.' });
      return;
    }
    db.subscribers.unshift({
      id: newId('sub'),
      email,
      subscribedAt: new Date().toISOString(),
    });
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
    await saveDb(db);
    res.status(201).json({ message: 'Your message has been delivered to the editorial desk.' });
  });

  // =========================================================================
  // PROTECTED ADMIN ROUTES
  // =========================================================================

  app.get('/api/admin/overview', requireAdmin, (_req, res) => {
    const db = getDb();
    const published = db.articles.filter((a) => a.status === 'published');
    const drafts = db.articles.filter((a) => a.status === 'draft');
    const totalViews = db.articles.reduce((sum, a) => sum + (a.viewCount || 0), 0);
    const recentArticles = [...db.articles]
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .slice(0, 6)
      .map(hydrateArticle);

    res.json({
      totalPublished: published.length,
      totalDrafts: drafts.length,
      totalArticles: db.articles.length,
      totalCategories: db.categories.length,
      totalTags: db.tags.length,
      totalMedia: db.media.length,
      totalSubscribers: db.subscribers.length,
      unreadMessages: db.contactMessages.filter((m) => !m.read).length,
      totalViews,
      recentArticles,
    });
  });

  // --- Articles ---
  app.get('/api/admin/articles', requireAdmin, (req, res) => {
    const db = getDb();
    const status = req.query.status === 'published' || req.query.status === 'draft' ? req.query.status : 'all';
    const search = sanitizePlainText(req.query.search, 120).toLowerCase();
    const categoryId = sanitizePlainText(req.query.categoryId, 80);

    let items = [...db.articles];
    if (status !== 'all') {
      items = items.filter((a) => a.status === status);
    }
    if (categoryId) {
      items = items.filter((a) => a.categoryId === categoryId);
    }
    if (search) {
      items = items.filter((a) => `${a.title} ${a.slug} ${a.excerpt}`.toLowerCase().includes(search));
    }
    items.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    res.json({ articles: items.map(hydrateArticle) });
  });

  app.get('/api/admin/articles/:id', requireAdmin, (req, res) => {
    const db = getDb();
    const article = db.articles.find((a) => a.id === req.params.id);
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

    const rawContent = typeof req.body?.contentHtml === 'string' ? req.body.contentHtml : '';
    const contentHtml = sanitizeRichText(rawContent);
    const status = req.body?.status === 'published' ? 'published' : 'draft';

    // Guard against accidental double-submission duplicate articles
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
    const slugInput = sanitizePlainText(req.body?.slug, 140) || title;
    const slug = uniqueSlug(slugInput, existingSlugs, 'article');

    const requestedCatId = sanitizePlainText(req.body?.categoryId, 80);
    const validCategory = db.categories.find((c) => c.id === requestedCatId) || db.categories[0];

    const rawTagIds = Array.isArray(req.body?.tagIds) ? req.body.tagIds : [];
    const tagIds = rawTagIds
      .filter((id: unknown): id is string => typeof id === 'string')
      .filter((id: string) => db.tags.some((t) => t.id === id));

    const now = new Date().toISOString();
    const excerpt =
      sanitizePlainText(req.body?.excerpt, 500) ||
      stripHtml(contentHtml).slice(0, 220);

    const article: Article = {
      id: newId('art'),
      title,
      slug,
      excerpt,
      contentHtml,
      featuredImage: sanitizeImageUrl(req.body?.featuredImage || ''),
      featuredImageAlt: sanitizePlainText(req.body?.featuredImageAlt, 240),
      categoryId: validCategory ? validCategory.id : '',
      tagIds: Array.from(new Set(tagIds)),
      status,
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
    const rawContent = typeof req.body?.contentHtml === 'string' ? req.body.contentHtml : current.contentHtml;
    const contentHtml = sanitizeRichText(rawContent);

    const status = req.body?.status === 'published' ? 'published' : req.body?.status === 'draft' ? 'draft' : current.status;
    const otherSlugs = new Set(db.articles.filter((a) => a.id !== current.id).map((a) => a.slug));
    const slugInput = sanitizePlainText(req.body?.slug, 140) || current.slug || title;
    const slug = uniqueSlug(slugInput, otherSlugs, 'article');

    const requestedCatId = sanitizePlainText(req.body?.categoryId, 80);
    const validCategory = db.categories.find((c) => c.id === requestedCatId);

    const rawTagIds = Array.isArray(req.body?.tagIds) ? req.body.tagIds : current.tagIds;
    const tagIds = rawTagIds
      .filter((id: unknown): id is string => typeof id === 'string')
      .filter((id: string) => db.tags.some((t) => t.id === id));

    const now = new Date().toISOString();
    const updated: Article = {
      ...current,
      title,
      slug,
      excerpt:
        req.body?.excerpt !== undefined
          ? sanitizePlainText(req.body.excerpt, 500)
          : current.excerpt,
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
      isFeatured: req.body?.isFeatured !== undefined ? Boolean(req.body.isFeatured) : current.isFeatured,
      readTimeMinutes: calculateReadTime(contentHtml),
      seoTitle:
        req.body?.seoTitle !== undefined ? sanitizePlainText(req.body.seoTitle, 160) : current.seoTitle,
      metaDescription:
        req.body?.metaDescription !== undefined
          ? sanitizePlainText(req.body.metaDescription, 320)
          : current.metaDescription,
      focusKeyword:
        req.body?.focusKeyword !== undefined
          ? sanitizePlainText(req.body.focusKeyword, 100)
          : current.focusKeyword,
      authorName:
        req.body?.authorName !== undefined
          ? sanitizePlainText(req.body.authorName, 100) || req.owner!.name
          : current.authorName,
      publishedAt:
        status === 'published' ? current.publishedAt || now : null,
      updatedAt: now,
    };

    db.articles[idx] = updated;
    await saveDb(db);
    res.json({ article: hydrateArticle(updated) });
  });

  app.patch('/api/admin/articles/:id/status', requireAdmin, async (req, res) => {
    const db = getDb();
    const article = db.articles.find((a) => a.id === req.params.id);
    if (!article) {
      res.status(404).json({ error: 'Article not found.' });
      return;
    }
    const status = req.body?.status === 'published' ? 'published' : 'draft';
    article.status = status;
    article.publishedAt = status === 'published' ? article.publishedAt || new Date().toISOString() : null;
    article.updatedAt = new Date().toISOString();
    await saveDb(db);
    res.json({ article: hydrateArticle(article) });
  });

  app.delete('/api/admin/articles/:id', requireAdmin, async (req, res) => {
    const db = getDb();
    const idx = db.articles.findIndex((a) => a.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Article not found.' });
      return;
    }
    db.articles.splice(idx, 1);
    await saveDb(db);
    res.json({ ok: true });
  });

  // --- Categories ---
  app.get('/api/admin/categories', requireAdmin, (_req, res) => {
    const db = getDb();
    const counts = new Map<string, number>();
    for (const a of db.articles) {
      counts.set(a.categoryId, (counts.get(a.categoryId) || 0) + 1);
    }
    res.json({
      categories: db.categories.map((c) => ({ ...c, articleCount: counts.get(c.id) || 0 })),
    });
  });

  app.post('/api/admin/categories', requireAdmin, async (req, res) => {
    const db = getDb();
    const name = sanitizePlainText(req.body?.name, 80);
    if (!name) {
      res.status(400).json({ error: 'Category name is required.' });
      return;
    }
    const existingSlugs = new Set(db.categories.map((c) => c.slug));
    const slug = uniqueSlug(sanitizePlainText(req.body?.slug, 80) || name, existingSlugs, 'category');
    const category: Category = {
      id: newId('cat'),
      name,
      slug,
      description: sanitizePlainText(req.body?.description, 300),
      createdAt: new Date().toISOString(),
    };
    db.categories.push(category);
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
    for (const a of db.articles) {
      if (a.categoryId === removed.id) {
        a.categoryId = fallbackCat.id;
      }
    }
    await saveDb(db);
    res.json({ ok: true, reassignedTo: fallbackCat.name });
  });

  // --- Tags ---
  app.get('/api/admin/tags', requireAdmin, (_req, res) => {
    const db = getDb();
    const counts = new Map<string, number>();
    for (const a of db.articles) {
      for (const tid of a.tagIds) {
        counts.set(tid, (counts.get(tid) || 0) + 1);
      }
    }
    res.json({
      tags: db.tags.map((t) => ({ ...t, articleCount: counts.get(t.id) || 0 })),
    });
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
    const tag: Tag = {
      id: newId('tag'),
      name,
      slug,
      createdAt: new Date().toISOString(),
    };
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
    for (const a of db.articles) {
      a.tagIds = a.tagIds.filter((id) => id !== removed.id);
    }
    await saveDb(db);
    res.json({ ok: true });
  });

  // --- Media Library ---
  app.get('/api/admin/media', requireAdmin, (_req, res) => {
    const db = getDb();
    res.json({ media: [...db.media].sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt)) });
  });

  app.post('/api/admin/media/upload', requireAdmin, (req, res) => {
    upload.single('file')(req, res, async (err: unknown) => {
      if (err) {
        const message = err instanceof Error ? err.message : 'Upload failed.';
        res.status(400).json({ error: message });
        return;
      }
      const file = req.file;
      if (!file) {
        res.status(400).json({ error: 'No image file provided.' });
        return;
      }

      // Magic-byte verification to prevent spoofed file uploads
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

  // --- Website & SEO Settings ---
  app.get('/api/admin/settings', requireAdmin, (_req, res) => {
    const db = getDb();
    res.json({ settings: db.settings, seo: db.seoSettings });
  });

  app.put('/api/admin/settings', requireAdmin, async (req, res) => {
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
    };
    await saveDb(db);
    res.json({ settings: db.settings });
  });

  app.put('/api/admin/seo', requireAdmin, async (req, res) => {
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
    await saveDb(db);
    res.json({ seo: db.seoSettings });
  });

  // --- Admin Profile Settings ---
  app.put('/api/admin/profile', requireAdmin, async (req: AuthedRequest, res) => {
    const db = getDb();
    const owner = db.owner!;
    const name = sanitizePlainText(req.body?.name, 100);
    const email = sanitizePlainText(req.body?.email, 254).toLowerCase();
    const bio = sanitizePlainText(req.body?.bio, 600);
    const avatarUrl = sanitizeImageUrl(req.body?.avatarUrl || '');
    const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

    if (name) owner.name = name;
    if (email) {
      if (!isValidEmail(email)) {
        res.status(400).json({ error: 'Please provide a valid email address.' });
        return;
      }
      owner.email = email;
    }
    owner.bio = bio;
    owner.avatarUrl = avatarUrl;

    let refreshedToken: { token: string; expiresAt: string } | null = null;
    if (newPassword) {
      if (!currentPassword) {
        res.status(400).json({ error: 'Current password is required to set a new password.' });
        return;
      }
      const ok = await verifyPassword(currentPassword, owner.passwordSalt, owner.passwordHash);
      if (!ok) {
        res.status(403).json({ error: 'Current password is incorrect.' });
        return;
      }
      if (newPassword.length < 8 || newPassword.length > 128) {
        res.status(400).json({ error: 'New password must be between 8 and 128 characters.' });
        return;
      }
      const { hash, salt } = await hashPassword(newPassword);
      owner.passwordHash = hash;
      owner.passwordSalt = salt;
      owner.passwordVersion = crypto.randomBytes(8).toString('hex');
      refreshedToken = issueToken(owner);
    }

    owner.updatedAt = new Date().toISOString();
    await saveDb(db);
    res.json({
      owner: toPublicOwner(owner),
      ...(refreshedToken ? { token: refreshedToken.token, expiresAt: refreshedToken.expiresAt } : {}),
    });
  });

  // Unknown API route 404
  app.use('/api/*', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  // =========================================================================
  // FRONTEND SERVING (Vite dev middleware vs production dist)
  // =========================================================================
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
