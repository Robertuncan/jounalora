export type ArticleStatus = 'draft' | 'published' | 'scheduled';
export type PageStatus = 'draft' | 'published';
export type CommentStatus = 'pending' | 'approved' | 'spam' | 'trash';
export type UserRole = 'owner' | 'editor' | 'author';
export type PublicThemeId = 'broadsheet' | 'archival' | 'modern-ink';

export interface OwnerPublic {
  id: string;
  name: string;
  email: string;
  bio: string;
  avatarUrl: string;
  role: UserRole;
  createdAt: string;
  updatedAt: string;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  description: string;
  createdAt: string;
  articleCount?: number;
}

export interface Tag {
  id: string;
  name: string;
  slug: string;
  createdAt: string;
  articleCount?: number;
}

export interface Article {
  id: string;
  title: string;
  slug: string;
  excerpt: string;
  contentHtml: string;
  featuredImage: string;
  featuredImageAlt: string;
  categoryId: string;
  tagIds: string[];
  status: ArticleStatus;
  scheduledFor: string | null;
  isFeatured: boolean;
  viewCount: number;
  readTimeMinutes: number;
  seoTitle: string;
  metaDescription: string;
  focusKeyword: string;
  authorName: string;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
  category?: Category | null;
  tags?: Tag[];
  commentCount?: number;
}

export interface SitePage {
  id: string;
  title: string;
  slug: string;
  contentHtml: string;
  excerpt: string;
  status: PageStatus;
  isSystem: boolean; // True for About Us, Contact Us, Privacy Policy, Terms
  systemKey?: 'about' | 'contact' | 'privacy-policy' | 'terms';
  seoTitle: string;
  metaDescription: string;
  authorName: string;
  createdAt: string;
  updatedAt: string;
}

export interface ArticleComment {
  id: string;
  articleId: string;
  articleTitle?: string;
  articleSlug?: string;
  authorName: string;
  authorEmail: string;
  content: string;
  status: CommentStatus;
  parentId: string | null;
  isAdminReply: boolean;
  createdAt: string;
}

export interface MediaItem {
  id: string;
  filename: string;
  originalName: string;
  mimeType: string;
  size: number;
  url: string;
  altText: string;
  caption: string;
  uploadedAt: string;
}

export interface NewsletterSubscriber {
  id: string;
  email: string;
  subscribedAt: string;
}

export interface ContactMessage {
  id: string;
  name: string;
  email: string;
  subject: string;
  message: string;
  read: boolean;
  createdAt: string;
}

export interface MenuItem {
  id: string;
  label: string;
  path: string;
  isExternal?: boolean;
}

export interface PluginSettings {
  enableComments: boolean;
  autoApproveComments: boolean;
  enableNewsletter: boolean;
  enableReadingProgress: boolean;
  enableViewCounter: boolean;
  enableSocialSharing: boolean;
  enableSchemaMarkup: boolean;
  enableSitemap: boolean;
}

export interface AppearanceSettings {
  themeId: PublicThemeId;
  accentColor: string;
  showDateRibbon: boolean;
  menuItems: MenuItem[];
}

export interface SiteSettings {
  siteName: string;
  tagline: string;
  siteDescription: string;
  contactEmail: string;
  location: string;
  socialTwitter: string;
  socialFacebook: string;
  socialLinkedIn: string;
  socialInstagram: string;
  footerText: string;
  aboutHeading: string;
  aboutBody: string;
  privacyPolicyBody: string;
  termsBody: string;
  postsPerPage: number;
  timezone: string;
  dateFormat: string;
}

export interface SeoSettings {
  defaultMetaTitle: string;
  defaultMetaDescription: string;
  canonicalBaseUrl: string;
  googleSiteVerification: string;
  ogDefaultImage: string;
  twitterHandle: string;
  robotsTxtCustom: string;
  allowIndexing: boolean;
}

export interface PublicBootstrap {
  settings: SiteSettings;
  seo: SeoSettings;
  appearance: AppearanceSettings;
  plugins: PluginSettings;
  categories: Category[];
  tags: Tag[];
  pages: SitePage[];
  featuredArticles: Article[];
  latestArticles: Article[];
  popularArticles: Article[];
  totalPublished: number;
  ownerDisplayName: string;
}

export interface AdminOverview {
  totalPublished: number;
  totalDrafts: number;
  totalScheduled: number;
  totalArticles: number;
  totalPages: number;
  publishedPages: number;
  totalCategories: number;
  totalTags: number;
  totalMedia: number;
  totalSubscribers: number;
  unreadMessages: number;
  pendingComments: number;
  approvedComments: number;
  totalComments: number;
  totalViews: number;
  recentArticles: Article[];
  recentComments: ArticleComment[];
  scheduledArticles: Article[];
  categoryStats: Array<{ id: string; name: string; count: number }>;
  monthlyPublishing: Array<{ label: string; published: number; drafts: number }>;
}

export interface ActivityEvent {
  id: string;
  type: 'post' | 'page' | 'media' | 'comment' | 'user' | 'settings';
  message: string;
  actor: string;
  createdAt: string;
}

export interface SiteHealthReport {
  status: 'good' | 'attention';
  checks: Array<{
    name: string;
    status: 'pass' | 'warn';
    detail: string;
  }>;
  sitemapUrlCount: number;
  databaseSizeBytes: number;
  uploadsCount: number;
}
