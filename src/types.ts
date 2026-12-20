export type ArticleStatus = 'draft' | 'published';

export interface OwnerPublic {
  id: string;
  name: string;
  email: string;
  bio: string;
  avatarUrl: string;
  role: 'owner';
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
  // Hydrated fields on public/admin responses
  category?: Category | null;
  tags?: Tag[];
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
  categories: Category[];
  tags: Tag[];
  featuredArticles: Article[];
  latestArticles: Article[];
  popularArticles: Article[];
  totalPublished: number;
  ownerDisplayName: string;
}

export interface AdminOverview {
  totalPublished: number;
  totalDrafts: number;
  totalArticles: number;
  totalCategories: number;
  totalTags: number;
  totalMedia: number;
  totalSubscribers: number;
  unreadMessages: number;
  totalViews: number;
  recentArticles: Article[];
}
