import type { Request } from 'express';
import { getDb } from './store';
import { stripHtml } from './sanitize';

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function escapeAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function safeJsonLd(obj: unknown): string {
  return JSON.stringify(obj).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026');
}

function toW3cDate(iso: string | null | undefined, fallback: string): string {
  if (!iso) return fallback;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return fallback;
  return d.toISOString();
}

export function resolveBaseUrl(req?: Request): string {
  const db = getDb();
  const configured = db.seoSettings.canonicalBaseUrl.trim().replace(/\/+$/, '');
  if (configured && /^https?:\/\//i.test(configured)) {
    return configured;
  }
  const envUrl = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
  if (envUrl && /^https?:\/\//i.test(envUrl)) {
    return envUrl;
  }
  if (req) {
    const proto = (req.headers['x-forwarded-proto'] as string)?.split(',')[0]?.trim() || req.protocol || 'https';
    const host = (req.headers['x-forwarded-host'] as string)?.split(',')[0]?.trim() || req.headers.host || 'localhost:3000';
    return `${proto}://${host}`;
  }
  return 'http://localhost:3000';
}

export interface SitemapEntry {
  loc: string;
  lastmod: string;
  changefreq: string;
  priority: string;
}

export function getSitemapEntries(req?: Request): SitemapEntry[] {
  const db = getDb();
  const baseUrl = resolveBaseUrl(req);
  const fallbackNow = new Date().toISOString();

  const publishedPosts = db.articles
    .filter((a) => a.status === 'published')
    .sort((a, b) => (b.updatedAt || b.publishedAt || '').localeCompare(a.updatedAt || a.publishedAt || ''));

  const latestSiteMod = publishedPosts[0]?.updatedAt || publishedPosts[0]?.publishedAt || fallbackNow;

  const urls: SitemapEntry[] = [
    { loc: `${baseUrl}/`, lastmod: toW3cDate(latestSiteMod, fallbackNow), changefreq: 'daily', priority: '1.0' },
    { loc: `${baseUrl}/categories`, lastmod: toW3cDate(latestSiteMod, fallbackNow), changefreq: 'weekly', priority: '0.8' },
  ];

  // Published public website pages (system + custom; strictly excludes drafts & admin)
  const publishedPages = db.pages.filter((p) => p.status === 'published');
  for (const page of publishedPages) {
    let pagePath = `/page/${encodeURIComponent(page.slug)}`;
    let priority = '0.6';
    let changefreq = 'monthly';
    if (page.systemKey === 'about') {
      pagePath = '/about';
      priority = '0.6';
    } else if (page.systemKey === 'contact') {
      pagePath = '/contact';
      priority = '0.5';
    } else if (page.systemKey === 'privacy-policy') {
      pagePath = '/privacy-policy';
      priority = '0.3';
      changefreq = 'yearly';
    } else if (page.systemKey === 'terms') {
      pagePath = '/terms';
      priority = '0.3';
      changefreq = 'yearly';
    }
    urls.push({
      loc: `${baseUrl}${pagePath}`,
      lastmod: toW3cDate(page.updatedAt || page.createdAt, fallbackNow),
      changefreq,
      priority,
    });
  }

  // Public category archive pages with accurate lastmod from newest published post in that category
  for (const cat of db.categories) {
    const newestInCat = publishedPosts.find((p) => p.categoryId === cat.id);
    urls.push({
      loc: `${baseUrl}/category/${encodeURIComponent(cat.slug)}`,
      lastmod: toW3cDate(newestInCat?.updatedAt || newestInCat?.publishedAt || cat.createdAt, fallbackNow),
      changefreq: 'weekly',
      priority: '0.7',
    });
  }

  // Published articles ONLY (drafts, scheduled, and admin routes are strictly excluded)
  for (const article of publishedPosts) {
    urls.push({
      loc: `${baseUrl}/article/${encodeURIComponent(article.slug)}`,
      lastmod: toW3cDate(article.updatedAt || article.publishedAt || article.createdAt, fallbackNow),
      changefreq: 'weekly',
      priority: article.isFeatured ? '0.9' : '0.8',
    });
  }

  return urls;
}

export function generateSitemapXml(req?: Request): string {
  const entries = getSitemapEntries(req);
  const xmlItems = entries
    .map(
      (u) => `  <url>
    <loc>${escapeXml(u.loc)}</loc>
    <lastmod>${escapeXml(u.lastmod)}</lastmod>
    <changefreq>${escapeXml(u.changefreq)}</changefreq>
    <priority>${escapeXml(u.priority)}</priority>
  </url>`
    )
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${xmlItems}
</urlset>
`;
}

export function generateRobotsTxt(req?: Request): string {
  const db = getDb();
  const baseUrl = resolveBaseUrl(req);
  if (!db.seoSettings.allowIndexing) {
    return `User-agent: *\nDisallow: /\n`;
  }
  const lines = [
    'User-agent: *',
    'Allow: /',
    'Disallow: /admin',
    'Disallow: /api/admin',
    '',
    `Sitemap: ${baseUrl}/sitemap.xml`,
  ];
  if (db.seoSettings.robotsTxtCustom.trim()) {
    lines.push('', db.seoSettings.robotsTxtCustom.trim());
  }
  return lines.join('\n') + '\n';
}

export function buildDynamicSeoHead(pathname: string, req: Request): string {
  const db = getDb();
  const baseUrl = resolveBaseUrl(req);
  const siteName = db.settings.siteName || 'JOURNALORA';
  const seo = db.seoSettings;
  const schemaEnabled = db.plugins.enableSchemaMarkup;

  let title = seo.defaultMetaTitle || `${siteName} — ${db.settings.tagline}`;
  let description = seo.defaultMetaDescription || db.settings.siteDescription;
  let canonical = `${baseUrl}${pathname === '/' ? '/' : pathname}`;
  let ogType = 'website';
  let ogImage = seo.ogDefaultImage
    ? seo.ogDefaultImage.startsWith('http')
      ? seo.ogDefaultImage
      : `${baseUrl}${seo.ogDefaultImage}`
    : '';
  const schemas: unknown[] = [];

  if (schemaEnabled) {
    schemas.push({
      '@context': 'https://schema.org',
      '@type': 'Organization',
      name: siteName,
      url: baseUrl,
      description: db.settings.siteDescription,
    });
  }

  if (pathname.startsWith('/article/')) {
    const slug = decodeURIComponent(pathname.replace(/^\/article\//, '').split('/')[0] || '');
    const article = db.articles.find((a) => a.slug === slug && a.status === 'published');
    if (article) {
      const category = db.categories.find((c) => c.id === article.categoryId);
      title = article.seoTitle || `${article.title} — ${siteName}`;
      description = article.metaDescription || article.excerpt || stripHtml(article.contentHtml).slice(0, 155);
      canonical = `${baseUrl}/article/${encodeURIComponent(article.slug)}`;
      ogType = 'article';
      if (article.featuredImage) {
        ogImage = article.featuredImage.startsWith('http')
          ? article.featuredImage
          : `${baseUrl}${article.featuredImage}`;
      }

      if (schemaEnabled) {
        schemas.push({
          '@context': 'https://schema.org',
          '@type': 'Article',
          headline: article.title,
          description,
          image: ogImage ? [ogImage] : undefined,
          datePublished: article.publishedAt || article.createdAt,
          dateModified: article.updatedAt,
          author: {
            '@type': 'Person',
            name: article.authorName || db.owner?.name || siteName,
          },
          publisher: {
            '@type': 'Organization',
            name: siteName,
            url: baseUrl,
          },
          mainEntityOfPage: {
            '@type': 'WebPage',
            '@id': canonical,
          },
          articleSection: category?.name,
          keywords: article.focusKeyword || undefined,
        });

        schemas.push({
          '@context': 'https://schema.org',
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'Home', item: `${baseUrl}/` },
            ...(category
              ? [{ '@type': 'ListItem', position: 2, name: category.name, item: `${baseUrl}/category/${encodeURIComponent(category.slug)}` }]
              : []),
            { '@type': 'ListItem', position: category ? 3 : 2, name: article.title, item: canonical },
          ],
        });
      }
    }
  } else if (pathname.startsWith('/page/')) {
    const slug = decodeURIComponent(pathname.replace(/^\/page\//, '').split('/')[0] || '');
    const page = db.pages.find((p) => p.slug === slug && p.status === 'published');
    if (page) {
      title = page.seoTitle || `${page.title} — ${siteName}`;
      description = page.metaDescription || page.excerpt || stripHtml(page.contentHtml).slice(0, 155);
      canonical = `${baseUrl}/page/${encodeURIComponent(page.slug)}`;
    }
  } else if (pathname.startsWith('/category/')) {
    const slug = decodeURIComponent(pathname.replace(/^\/category\//, '').split('/')[0] || '');
    const cat = db.categories.find((c) => c.slug === slug);
    if (cat) {
      title = `${cat.name} — ${siteName}`;
      description = cat.description || `Browse published ${cat.name} articles on ${siteName}.`;
      canonical = `${baseUrl}/category/${encodeURIComponent(cat.slug)}`;
    }
  } else if (pathname === '/about') {
    title = `About Us — ${siteName}`;
    description = db.settings.aboutHeading;
  } else if (pathname === '/contact') {
    title = `Contact Us — ${siteName}`;
    description = `Reach the editorial desk at ${siteName}.`;
  } else if (pathname === '/privacy-policy') {
    title = `Privacy Policy — ${siteName}`;
  } else if (pathname === '/terms') {
    title = `Terms & Conditions — ${siteName}`;
  } else if (pathname.startsWith('/admin')) {
    title = `wp-admin — ${siteName}`;
  }

  const robotsContent = pathname.startsWith('/admin')
    ? 'noindex, nofollow'
    : seo.allowIndexing
      ? 'index, follow'
      : 'noindex, nofollow';

  const tags: string[] = [
    `<link rel="canonical" href="${escapeAttr(canonical)}" />`,
    `<meta name="robots" content="${robotsContent}" />`,
    `<meta property="og:url" content="${escapeAttr(canonical)}" />`,
    `<meta property="og:type" content="${ogType}" />`,
    `<meta property="og:title" content="${escapeAttr(title)}" />`,
    `<meta property="og:description" content="${escapeAttr(description)}" />`,
    `<meta property="og:site_name" content="${escapeAttr(siteName)}" />`,
    `<meta name="twitter:title" content="${escapeAttr(title)}" />`,
    `<meta name="twitter:description" content="${escapeAttr(description)}" />`,
  ];

  if (ogImage) {
    tags.push(`<meta property="og:image" content="${escapeAttr(ogImage)}" />`);
    tags.push(`<meta name="twitter:image" content="${escapeAttr(ogImage)}" />`);
  }
  if (seo.twitterHandle) {
    tags.push(`<meta name="twitter:site" content="${escapeAttr(seo.twitterHandle)}" />`);
  }
  if (seo.googleSiteVerification) {
    tags.push(`<meta name="google-site-verification" content="${escapeAttr(seo.googleSiteVerification)}" />`);
  }
  for (const schema of schemas) {
    tags.push(`<script type="application/ld+json">${safeJsonLd(schema)}</script>`);
  }

  return tags.join('\n    ');
}

export function injectSeoIntoHtml(html: string, pathname: string, req: Request): string {
  const db = getDb();
  const siteName = db.settings.siteName || 'JOURNALORA';
  let pageTitle = db.seoSettings.defaultMetaTitle || `${siteName} — ${db.settings.tagline}`;
  let pageDesc = db.seoSettings.defaultMetaDescription || db.settings.siteDescription;

  if (pathname.startsWith('/article/')) {
    const slug = decodeURIComponent(pathname.replace(/^\/article\//, '').split('/')[0] || '');
    const article = db.articles.find((a) => a.slug === slug && a.status === 'published');
    if (article) {
      pageTitle = article.seoTitle || `${article.title} — ${siteName}`;
      pageDesc = article.metaDescription || article.excerpt || stripHtml(article.contentHtml).slice(0, 155);
    }
  } else if (pathname.startsWith('/page/')) {
    const slug = decodeURIComponent(pathname.replace(/^\/page\//, '').split('/')[0] || '');
    const page = db.pages.find((p) => p.slug === slug && p.status === 'published');
    if (page) {
      pageTitle = page.seoTitle || `${page.title} — ${siteName}`;
      pageDesc = page.metaDescription || page.excerpt || stripHtml(page.contentHtml).slice(0, 155);
    }
  } else if (pathname.startsWith('/category/')) {
    const slug = decodeURIComponent(pathname.replace(/^\/category\//, '').split('/')[0] || '');
    const cat = db.categories.find((c) => c.slug === slug);
    if (cat) {
      pageTitle = `${cat.name} — ${siteName}`;
      pageDesc = cat.description;
    }
  } else if (pathname === '/about') {
    pageTitle = `About Us — ${siteName}`;
  } else if (pathname === '/contact') {
    pageTitle = `Contact Us — ${siteName}`;
  } else if (pathname === '/privacy-policy') {
    pageTitle = `Privacy Policy — ${siteName}`;
  } else if (pathname === '/terms') {
    pageTitle = `Terms & Conditions — ${siteName}`;
  } else if (pathname.startsWith('/admin')) {
    pageTitle = `wp-admin — ${siteName}`;
  }

  const headBlock = buildDynamicSeoHead(pathname, req);
  return html
    .replace(/<title>[^<]*<\/title>/i, `<title>${escapeAttr(pageTitle)}</title>`)
    .replace(/<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i, `<meta name="description" content="${escapeAttr(pageDesc)}" />`)
    .replace('<!--JOURNALORA_SEO_HEAD-->', headBlock);
}
