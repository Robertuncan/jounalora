import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import type {
  ActivityEvent,
  AppearanceSettings,
  Article,
  ArticleComment,
  Category,
  ContactMessage,
  MediaItem,
  NewsletterSubscriber,
  OwnerPublic,
  PluginSettings,
  SeoSettings,
  SitePage,
  SiteSettings,
  Tag,
} from '../src/types';

export interface OwnerRecord extends OwnerPublic {
  passwordHash: string;
  passwordSalt: string;
  passwordVersion: string;
}

export interface DatabaseState {
  owner: OwnerRecord | null;
  users: OwnerRecord[];
  articles: Article[];
  pages: SitePage[];
  comments: ArticleComment[];
  categories: Category[];
  tags: Tag[];
  media: MediaItem[];
  subscribers: NewsletterSubscriber[];
  contactMessages: ContactMessage[];
  activity: ActivityEvent[];
  settings: SiteSettings;
  seoSettings: SeoSettings;
  appearance: AppearanceSettings;
  plugins: PluginSettings;
}

export const DATA_DIR = path.resolve(process.cwd(), 'data');
export const UPLOADS_DIR = path.resolve(DATA_DIR, 'uploads');
export const DB_PATH = path.resolve(DATA_DIR, 'journalora.json');

const INITIAL_CATEGORY_NAMES: Array<{ name: string; slug: string; description: string }> = [
  { name: 'Business', slug: 'business', description: 'Markets, enterprise strategy, leadership, and economic commentary.' },
  { name: 'Technology', slug: 'technology', description: 'Software engineering, hardware, science, and digital infrastructure.' },
  { name: 'Sports', slug: 'sports', description: 'Athletics, competition analysis, tactics, and sporting culture.' },
  { name: 'Entertainment', slug: 'entertainment', description: 'Film, television, literature, music, and contemporary arts.' },
  { name: 'Education', slug: 'education', description: 'Learning methods, academic research, pedagogy, and institutional reform.' },
  { name: 'Lifestyle', slug: 'lifestyle', description: 'Design, architecture, living well, and thoughtful daily routines.' },
  { name: 'Health', slug: 'health', description: 'Medicine, nutrition, mental clarity, and public wellness.' },
  { name: 'Travel', slug: 'travel', description: 'Dispatches, destinations, geography, and field notes from abroad.' },
  { name: 'General Journal', slug: 'general-journal', description: 'Essays, editorials, reflections, and interdisciplinary notes.' },
];

function paragraphsToHtml(text: string): string {
  return text
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean)
    .map((block) => {
      const lines = block.split('\n');
      if (lines.length > 1 && lines[0].length < 60 && !lines[0].endsWith('.')) {
        return `<h2>${lines[0]}</h2><p>${lines.slice(1).join(' ')}</p>`;
      }
      return `<p>${block}</p>`;
    })
    .join('\n');
}

export function createDefaultAppearance(): AppearanceSettings {
  return {
    themeId: 'broadsheet',
    accentColor: '#1E3A8A',
    showDateRibbon: true,
    menuItems: [
      { id: 'menu_home', label: 'Home', path: '/' },
      { id: 'menu_categories', label: 'Categories', path: '/categories' },
      { id: 'menu_about', label: 'About', path: '/about' },
      { id: 'menu_contact', label: 'Contact', path: '/contact' },
      { id: 'menu_search', label: 'Search', path: '/search' },
    ],
  };
}

export function createDefaultPlugins(): PluginSettings {
  return {
    enableComments: true,
    autoApproveComments: false,
    enableNewsletter: true,
    enableReadingProgress: true,
    enableViewCounter: true,
    enableSocialSharing: true,
    enableSchemaMarkup: true,
    enableSitemap: true,
  };
}

export function createDefaultSystemPages(settings: SiteSettings, now = new Date().toISOString()): SitePage[] {
  return [
    {
      id: 'page_about',
      title: 'About Us',
      slug: 'about',
      excerpt: settings.aboutHeading,
      contentHtml: paragraphsToHtml(settings.aboutBody),
      status: 'published',
      isSystem: true,
      systemKey: 'about',
      seoTitle: `About Us — ${settings.siteName}`,
      metaDescription: settings.aboutHeading,
      authorName: settings.siteName,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'page_contact',
      title: 'Contact Us',
      slug: 'contact',
      excerpt: 'Reach the editorial desk directly.',
      contentHtml: `<p>Send story inquiries, corrections, licensing questions, or reader correspondence directly to the ${settings.siteName} administration inbox.</p>`,
      status: 'published',
      isSystem: true,
      systemKey: 'contact',
      seoTitle: `Contact Us — ${settings.siteName}`,
      metaDescription: `Contact the editorial desk at ${settings.siteName}.`,
      authorName: settings.siteName,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'page_privacy',
      title: 'Privacy Policy',
      slug: 'privacy-policy',
      excerpt: 'How reader data and messages are handled.',
      contentHtml: paragraphsToHtml(settings.privacyPolicyBody),
      status: 'published',
      isSystem: true,
      systemKey: 'privacy-policy',
      seoTitle: `Privacy Policy — ${settings.siteName}`,
      metaDescription: `Read the privacy policy for ${settings.siteName}.`,
      authorName: settings.siteName,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'page_terms',
      title: 'Terms & Conditions',
      slug: 'terms',
      excerpt: 'Terms governing use of this publication.',
      contentHtml: paragraphsToHtml(settings.termsBody),
      status: 'published',
      isSystem: true,
      systemKey: 'terms',
      seoTitle: `Terms & Conditions — ${settings.siteName}`,
      metaDescription: `Terms and conditions for reading ${settings.siteName}.`,
      authorName: settings.siteName,
      createdAt: now,
      updatedAt: now,
    },
  ];
}

function createDefaultState(): DatabaseState {
  const now = new Date().toISOString();
  const settings: SiteSettings = {
    siteName: 'JOURNALORA',
    tagline: 'Independent Editorial Journal',
    siteDescription:
      'Independent perspectives across business, technology, culture, health, education, and global affairs.',
    contactEmail: 'editorial@journalora.com',
    location: 'Independent Editorial Press',
    socialTwitter: '',
    socialFacebook: '',
    socialLinkedIn: '',
    socialInstagram: '',
    footerText: 'All rights reserved. Independently owned and published.',
    aboutHeading: 'An independent publication built for deliberate reading.',
    aboutBody:
      'JOURNALORA is an owner-operated digital journal dedicated to clear reporting, reasoned commentary, and lasting essays across business, technology, sports, entertainment, education, lifestyle, health, and travel.\n\nEvery article published here is authored, reviewed, and curated manually by the editorial desk. We prioritize clarity over urgency, depth over noise, and direct accountability to our readers.\n\nYou can edit this About page directly from wp-admin → Pages.',
    privacyPolicyBody:
      'JOURNALORA respects reader privacy and collects only the information necessary to operate the publication.\n\nNewsletter Subscriptions\nWhen you voluntarily subscribe to our newsletter, we store your email address solely to send publication updates. You may request removal at any time via the Contact page.\n\nContact Form Submissions\nMessages sent through the Contact Us page are stored securely for the editorial administrator to read and respond. We do not sell or share contact details with third parties.\n\nCookies & Storage\nPublic reading requires no account and sets no advertising tracking cookies. Article view counts are incremented anonymously to surface popular essays.',
    termsBody:
      'By accessing and reading JOURNALORA, you agree to the following terms.\n\nEditorial Content\nAll published articles, photographs, and essays are the intellectual property of JOURNALORA and their respective authors unless otherwise noted. Brief quotations with clear attribution and a link to the original article are welcome.\n\nAccuracy & Commentary\nContent is provided for informational and editorial purposes. Opinions expressed in essays represent the views of the publication at the time of writing.\n\nExternal Links\nArticles may reference external sources for citation and further reading. JOURNALORA is not responsible for the content or practices of external websites.',
    postsPerPage: 12,
    timezone: 'UTC',
    dateFormat: 'MMMM D, YYYY',
  };

  return {
    owner: null,
    users: [],
    // Zero sample articles — owner authors and publishes everything manually.
    articles: [],
    pages: createDefaultSystemPages(settings, now),
    comments: [],
    categories: INITIAL_CATEGORY_NAMES.map((cat) => ({
      id: `cat_${cat.slug}`,
      name: cat.name,
      slug: cat.slug,
      description: cat.description,
      createdAt: now,
    })),
    tags: [],
    media: [],
    subscribers: [],
    contactMessages: [],
    activity: [],
    settings,
    seoSettings: {
      defaultMetaTitle: 'JOURNALORA — Independent Editorial Journal',
      defaultMetaDescription:
        'Independent perspectives across business, technology, culture, health, education, and global affairs on JOURNALORA.',
      canonicalBaseUrl: process.env.APP_URL || '',
      googleSiteVerification: '',
      ogDefaultImage: '/src/assets/images/journalora_masthead_studio_1797767748948.jpg',
      twitterHandle: '',
      robotsTxtCustom: '',
      allowIndexing: true,
    },
    appearance: createDefaultAppearance(),
    plugins: createDefaultPlugins(),
  };
}

let cachedState: DatabaseState | null = null;
let writeChain: Promise<void> = Promise.resolve();

function ensureDirectories(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(UPLOADS_DIR)) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  }
}

export function getDb(): DatabaseState {
  if (cachedState) return cachedState;
  ensureDirectories();
  if (!fs.existsSync(DB_PATH)) {
    const initial = createDefaultState();
    atomicWriteSync(initial);
    cachedState = initial;
    return cachedState;
  }
  try {
    const raw = fs.readFileSync(DB_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<DatabaseState>;
    const defaults = createDefaultState();
    const settings: SiteSettings = { ...defaults.settings, ...(parsed.settings || {}) };

    // Non-destructive migration for existing records
    const owner = parsed.owner ?? null;
    const users = Array.isArray(parsed.users) && parsed.users.length > 0
      ? parsed.users
      : owner
        ? [owner]
        : [];

    const articles = Array.isArray(parsed.articles)
      ? parsed.articles.map((a) => ({
          ...a,
          scheduledFor: a.scheduledFor ?? null,
        }))
      : [];

    let pages = Array.isArray(parsed.pages) && parsed.pages.length > 0
      ? parsed.pages
      : createDefaultSystemPages(settings);

    // Ensure all 4 system pages exist without overwriting existing edits
    const defaultSystem = createDefaultSystemPages(settings);
    for (const sys of defaultSystem) {
      if (!pages.some((p) => p.systemKey === sys.systemKey || p.slug === sys.slug)) {
        pages.push(sys);
      }
    }

    cachedState = {
      owner,
      users,
      articles,
      pages,
      comments: Array.isArray(parsed.comments) ? parsed.comments : [],
      categories:
        Array.isArray(parsed.categories) && parsed.categories.length > 0
          ? parsed.categories
          : defaults.categories,
      tags: Array.isArray(parsed.tags) ? parsed.tags : [],
      media: Array.isArray(parsed.media) ? parsed.media : [],
      subscribers: Array.isArray(parsed.subscribers) ? parsed.subscribers : [],
      contactMessages: Array.isArray(parsed.contactMessages) ? parsed.contactMessages : [],
      activity: Array.isArray(parsed.activity) ? parsed.activity : [],
      settings,
      seoSettings: { ...defaults.seoSettings, ...(parsed.seoSettings || {}) },
      appearance: {
        ...defaults.appearance,
        ...(parsed.appearance || {}),
        menuItems:
          Array.isArray(parsed.appearance?.menuItems) && parsed.appearance.menuItems.length > 0
            ? parsed.appearance.menuItems
            : defaults.appearance.menuItems,
      },
      plugins: { ...defaults.plugins, ...(parsed.plugins || {}) },
    };
    return cachedState;
  } catch {
    const fallback = createDefaultState();
    atomicWriteSync(fallback);
    cachedState = fallback;
    return cachedState;
  }
}

function atomicWriteSync(state: DatabaseState): void {
  ensureDirectories();
  const tmpPath = `${DB_PATH}.${crypto.randomBytes(6).toString('hex')}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(state, null, 2), { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(tmpPath, DB_PATH);
}

export async function saveDb(state: DatabaseState): Promise<void> {
  cachedState = state;
  writeChain = writeChain.then(async () => {
    ensureDirectories();
    const tmpPath = `${DB_PATH}.${crypto.randomBytes(6).toString('hex')}.tmp`;
    await fs.promises.writeFile(tmpPath, JSON.stringify(state, null, 2), { encoding: 'utf8', mode: 0o600 });
    await fs.promises.rename(tmpPath, DB_PATH);
  });
  return writeChain;
}

export function logActivity(
  state: DatabaseState,
  type: ActivityEvent['type'],
  message: string,
  actor: string
): void {
  state.activity.unshift({
    id: newId('act'),
    type,
    message,
    actor,
    createdAt: new Date().toISOString(),
  });
  if (state.activity.length > 100) {
    state.activity = state.activity.slice(0, 100);
  }
}

/** Promotes any scheduled articles whose scheduledFor timestamp has passed. */
export async function promoteDueScheduledArticles(): Promise<number> {
  const db = getDb();
  const nowMs = Date.now();
  let changed = 0;
  for (const article of db.articles) {
    if (article.status === 'scheduled' && article.scheduledFor) {
      const targetMs = new Date(article.scheduledFor).getTime();
      if (!Number.isNaN(targetMs) && targetMs <= nowMs) {
        article.status = 'published';
        article.publishedAt = article.scheduledFor;
        article.updatedAt = new Date().toISOString();
        logActivity(db, 'post', `Scheduled post published: "${article.title}"`, 'Scheduler');
        changed += 1;
      }
    }
  }
  if (changed > 0) {
    await saveDb(db);
  }
  return changed;
}

export function newId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
}

export function toPublicOwner(owner: OwnerRecord): OwnerPublic {
  return {
    id: owner.id,
    name: owner.name,
    email: owner.email,
    bio: owner.bio,
    avatarUrl: owner.avatarUrl,
    role: owner.role || 'owner',
    createdAt: owner.createdAt,
    updatedAt: owner.updatedAt,
  };
}
