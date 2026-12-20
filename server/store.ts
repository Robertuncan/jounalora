import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import type {
  Article,
  Category,
  ContactMessage,
  MediaItem,
  NewsletterSubscriber,
  OwnerPublic,
  SeoSettings,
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
  articles: Article[];
  categories: Category[];
  tags: Tag[];
  media: MediaItem[];
  subscribers: NewsletterSubscriber[];
  contactMessages: ContactMessage[];
  settings: SiteSettings;
  seoSettings: SeoSettings;
}

export const DATA_DIR = path.resolve(process.cwd(), 'data');
export const UPLOADS_DIR = path.resolve(DATA_DIR, 'uploads');
const DB_PATH = path.resolve(DATA_DIR, 'journalora.json');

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

function createDefaultState(): DatabaseState {
  const now = new Date().toISOString();
  return {
    owner: null,
    // Strictly zero auto-generated or sample articles. Owner writes and publishes manually.
    articles: [],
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
    settings: {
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
        'JOURNALORA is an owner-operated digital journal dedicated to clear reporting, reasoned commentary, and lasting essays across business, technology, sports, entertainment, education, lifestyle, health, and travel.\n\nEvery article published here is authored, reviewed, and curated manually by the editorial desk. We prioritize clarity over urgency, depth over noise, and direct accountability to our readers.\n\nYou can edit this About page directly from the Admin Dashboard under Website Settings.',
      privacyPolicyBody:
        'JOURNALORA respects reader privacy and collects only the information necessary to operate the publication.\n\nNewsletter Subscriptions\nWhen you voluntarily subscribe to our newsletter, we store your email address solely to send publication updates. You may request removal at any time via the Contact page.\n\nContact Form Submissions\nMessages sent through the Contact Us page are stored securely for the editorial administrator to read and respond. We do not sell or share contact details with third parties.\n\nCookies & Storage\nPublic reading requires no account and sets no advertising tracking cookies. Article view counts are incremented anonymously to surface popular essays.\n\nYou can update this Privacy Policy anytime from Admin Dashboard → Website Settings.',
      termsBody:
        'By accessing and reading JOURNALORA, you agree to the following terms.\n\nEditorial Content\nAll published articles, photographs, and essays are the intellectual property of JOURNALORA and their respective authors unless otherwise noted. Brief quotations with clear attribution and a link to the original article are welcome.\n\nAccuracy & Commentary\nContent is provided for informational and editorial purposes. Opinions expressed in essays represent the views of the publication at the time of writing.\n\nExternal Links\nArticles may reference external sources for citation and further reading. JOURNALORA is not responsible for the content or practices of external websites.\n\nYou can update these Terms and Conditions anytime from Admin Dashboard → Website Settings.',
      postsPerPage: 12,
    },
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
    cachedState = {
      owner: parsed.owner ?? null,
      articles: Array.isArray(parsed.articles) ? parsed.articles : [],
      categories: Array.isArray(parsed.categories) && parsed.categories.length > 0 ? parsed.categories : defaults.categories,
      tags: Array.isArray(parsed.tags) ? parsed.tags : [],
      media: Array.isArray(parsed.media) ? parsed.media : [],
      subscribers: Array.isArray(parsed.subscribers) ? parsed.subscribers : [],
      contactMessages: Array.isArray(parsed.contactMessages) ? parsed.contactMessages : [],
      settings: { ...defaults.settings, ...(parsed.settings || {}) },
      seoSettings: { ...defaults.seoSettings, ...(parsed.seoSettings || {}) },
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
    role: 'owner',
    createdAt: owner.createdAt,
    updatedAt: owner.updatedAt,
  };
}
