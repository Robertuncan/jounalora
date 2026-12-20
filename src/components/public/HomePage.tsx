import type { PublicBootstrap } from '../../types';
import { EDITORIAL_MASTHEAD_IMAGE } from '../../lib/utils';
import { SafeImage } from '../common/SafeImage';
import { ArticleCard } from './ArticleCard';
import { NewsletterSection } from './NewsletterSection';

interface HomePageProps {
  data: PublicBootstrap;
  onNavigate: (path: string) => void;
}

export function HomePage({ data, onNavigate }: HomePageProps) {
  const { settings, categories, featuredArticles, latestArticles, popularArticles, totalPublished } = data;

  const leadArticle = featuredArticles[0] || latestArticles[0] || null;
  const secondaryFeatured = (featuredArticles.length > 1 ? featuredArticles.slice(1, 4) : latestArticles.slice(1, 4)).filter(
    (a) => a.id !== leadArticle?.id
  );
  const usedIds = new Set([leadArticle?.id, ...secondaryFeatured.map((a) => a.id)]);
  const remainingLatest = latestArticles.filter((a) => !usedIds.has(a.id));

  const go = (e: React.MouseEvent, path: string) => {
    e.preventDefault();
    onNavigate(path);
  };

  return (
    <div>
      {/* Publication Masthead Banner */}
      {data.appearance?.showDateRibbon !== false && (
        <section className="border-b border-[#E6E2DC] bg-[#F8F7F4]">
          <div className="max-w-[1200px] mx-auto px-5 sm:px-8 py-6 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-[#57534E]">
            <span>{settings.tagline}</span>
            <span>
              {new Date().toLocaleDateString('en-US', {
                weekday: 'long',
                year: 'numeric',
                month: 'long',
                day: 'numeric',
              })}
              {totalPublished > 0 ? ` · ${totalPublished} published ${totalPublished === 1 ? 'article' : 'articles'}` : ''}
            </span>
          </div>
        </section>
      )}

      {/* Clean Owner-Ready Editorial Front Page when 0 articles are published */}
      {totalPublished === 0 ? (
        <section className="max-w-[1200px] mx-auto px-5 sm:px-8 py-14 sm:py-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
            <div className="lg:col-span-5 flex flex-col justify-center space-y-6">
              <p className="text-xs font-semibold tracking-widest uppercase text-[#1E3A8A]">
                Independent Editorial Press
              </p>
              <h1 className="font-serif text-4xl sm:text-5xl font-semibold leading-[1.1] tracking-tight text-[#171614]">
                {settings.aboutHeading || 'An independent publication built for deliberate reading.'}
              </h1>
              <p className="text-base leading-relaxed text-[#57534E]">
                {settings.siteDescription}
              </p>
              <p className="text-sm text-[#78716C] border-t border-[#E6E2DC] pt-5 leading-relaxed">
                No sample articles have been published yet. Sign in to your private Admin Dashboard to write, upload images, and publish your first essay manually.
              </p>
              <div className="flex flex-wrap items-center gap-4 pt-1">
                <a
                  href="/admin"
                  onClick={(e) => go(e, '/admin')}
                  className="inline-flex items-center justify-center px-6 py-3 text-sm font-semibold text-white bg-[#171614] hover:bg-[#1E3A8A] transition-colors rounded-sm"
                >
                  Open Admin Dashboard
                </a>
                <a
                  href="/about"
                  onClick={(e) => go(e, '/about')}
                  className="inline-flex items-center justify-center px-5 py-3 text-sm font-medium text-[#171614] border border-[#D6D3D1] hover:border-[#171614] transition-colors rounded-sm"
                >
                  About the Journal
                </a>
              </div>
            </div>

            <div className="lg:col-span-7">
              <div className="w-full h-full min-h-[300px] lg:min-h-[440px] border border-[#E6E2DC] bg-[#F2EFE9] overflow-hidden">
                <SafeImage
                  src={EDITORIAL_MASTHEAD_IMAGE}
                  alt="JOURNALORA editorial desk with linen-bound journals and morning window light"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
          </div>
        </section>
      ) : (
        <>
          {/* Tier 1: Lead Featured Story */}
          {leadArticle && (
            <section className="max-w-[1200px] mx-auto px-5 sm:px-8 pt-12 pb-14 border-b border-[#E6E2DC]">
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-xs font-semibold tracking-widest uppercase text-[#78716C]">
                  {featuredArticles.length > 0 ? 'Featured Story' : 'Lead Article'}
                </h2>
              </div>
              <ArticleCard article={leadArticle} onNavigate={onNavigate} variant="lead" />
            </section>
          )}

          {/* Tier 2: Secondary Features + Popular Sidebar */}
          {(secondaryFeatured.length > 0 || popularArticles.length > 0) && (
            <section className="max-w-[1200px] mx-auto px-5 sm:px-8 py-14 border-b border-[#E6E2DC]">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-12">
                <div className="lg:col-span-8">
                  <div className="flex items-center justify-between mb-6 border-b border-[#E6E2DC] pb-3">
                    <h2 className="font-serif text-2xl font-semibold text-[#171614]">
                      {featuredArticles.length > 1 ? 'Featured Essays' : 'Latest Releases'}
                    </h2>
                    <a
                      href="/search"
                      onClick={(e) => go(e, '/search')}
                      className="text-xs font-semibold text-[#1E3A8A] hover:underline"
                    >
                      Browse all
                    </a>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-8">
                    {(secondaryFeatured.length > 0 ? secondaryFeatured : latestArticles.slice(0, 2)).map((article) => (
                      <ArticleCard key={article.id} article={article} onNavigate={onNavigate} />
                    ))}
                  </div>
                </div>

                <aside className="lg:col-span-4">
                  <div className="flex items-center justify-between mb-4 border-b border-[#E6E2DC] pb-3">
                    <h2 className="font-serif text-2xl font-semibold text-[#171614]">
                      Popular Articles
                    </h2>
                  </div>
                  <div>
                    {popularArticles.map((article, idx) => (
                      <div key={article.id} className="flex gap-4 py-4 border-b border-[#E6E2DC] last:border-b-0">
                        <span className="font-serif text-2xl font-semibold text-[#D6D3D1] tabular-nums leading-none pt-1 shrink-0 w-7">
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        <div className="flex-1 min-w-0">
                          <div className="text-xs font-semibold text-[#1E3A8A] mb-1">
                            {article.category?.name || 'Journal'}
                          </div>
                          <h3 className="font-serif text-base font-semibold leading-snug text-[#171614]">
                            <a
                              href={`/article/${encodeURIComponent(article.slug)}`}
                              onClick={(e) => go(e, `/article/${encodeURIComponent(article.slug)}`)}
                              className="hover:text-[#1E3A8A] transition-colors"
                            >
                              {article.title}
                            </a>
                          </h3>
                          <p className="text-xs text-[#78716C] mt-1 tabular-nums">
                            {article.viewCount.toLocaleString()} views · {article.readTimeMinutes} min read
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </aside>
              </div>
            </section>
          )}

          {/* Tier 3: Latest Articles Grid */}
          {remainingLatest.length > 0 && (
            <section className="max-w-[1200px] mx-auto px-5 sm:px-8 py-14 border-b border-[#E6E2DC]">
              <div className="flex items-center justify-between mb-8">
                <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-[#171614]">
                  Latest Articles
                </h2>
                <a
                  href="/search"
                  onClick={(e) => go(e, '/search')}
                  className="text-xs font-semibold text-[#1E3A8A] hover:underline"
                >
                  View archive
                </a>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-x-8 gap-y-12">
                {remainingLatest.map((article) => (
                  <ArticleCard key={article.id} article={article} onNavigate={onNavigate} />
                ))}
              </div>
            </section>
          )}
        </>
      )}

      {/* Editorial Sections Directory */}
      <section className="max-w-[1200px] mx-auto px-5 sm:px-8 py-14">
        <div className="flex items-end justify-between gap-4 border-b border-[#E6E2DC] pb-4 mb-8">
          <div>
            <p className="text-xs font-semibold tracking-widest uppercase text-[#78716C] mb-1">
              Departments
            </p>
            <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-[#171614]">
              Explore by Category
            </h2>
          </div>
          <a
            href="/categories"
            onClick={(e) => go(e, '/categories')}
            className="text-xs font-semibold text-[#1E3A8A] hover:underline whitespace-nowrap shrink-0"
          >
            All categories
          </a>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-10 gap-y-8">
          {categories.map((cat) => (
            <a
              key={cat.id}
              href={`/category/${encodeURIComponent(cat.slug)}`}
              onClick={(e) => go(e, `/category/${encodeURIComponent(cat.slug)}`)}
              className="group block border-b border-[#E6E2DC] pb-5 transition-colors hover:border-[#1E3A8A]"
            >
              <div className="flex items-baseline justify-between gap-3 mb-1.5">
                <h3 className="font-serif text-xl font-semibold text-[#171614] group-hover:text-[#1E3A8A] transition-colors">
                  {cat.name}
                </h3>
                <span className="text-xs font-mono tabular-nums text-[#78716C] shrink-0">
                  {cat.articleCount ?? 0}
                </span>
              </div>
              <p className="text-sm text-[#57534E] leading-relaxed line-clamp-2">
                {cat.description || `Browse published essays in ${cat.name}.`}
              </p>
            </a>
          ))}
        </div>
      </section>

      {data.plugins?.enableNewsletter !== false && (
        <NewsletterSection siteName={settings.siteName || 'JOURNALORA'} />
      )}
    </div>
  );
}
