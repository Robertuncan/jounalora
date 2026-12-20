import { useEffect, useState } from 'react';
import { Search as SearchIcon } from 'lucide-react';
import type { Article, Category, Tag } from '../../types';
import { publicApi } from '../../lib/api';
import { ArticleCard } from './ArticleCard';

interface ArchivePageProps {
  mode: 'categories' | 'category' | 'tag' | 'search';
  slug?: string;
  initialQuery?: string;
  categories: Category[];
  tags: Tag[];
  onNavigate: (path: string) => void;
}

export function ArchivePage({
  mode,
  slug,
  initialQuery = '',
  categories,
  tags,
  onNavigate,
}: ArchivePageProps) {
  const [articles, setArticles] = useState<Article[]>([]);
  const [loading, setLoading] = useState(false);
  const [query, setQuery] = useState(initialQuery);
  const [activeQuery, setActiveQuery] = useState(initialQuery);
  const [sort, setSort] = useState<'latest' | 'popular'>('latest');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  const activeCategory = mode === 'category' ? categories.find((c) => c.slug === slug) : undefined;
  const activeTag = mode === 'tag' ? tags.find((t) => t.slug === slug) : undefined;

  useEffect(() => {
    setPage(1);
  }, [mode, slug, activeQuery, sort]);

  useEffect(() => {
    if (mode === 'categories') return;
    let cancelled = false;
    setLoading(true);
    publicApi
      .listArticles({
        category: mode === 'category' ? slug : undefined,
        tag: mode === 'tag' ? slug : undefined,
        search: mode === 'search' ? activeQuery : undefined,
        sort,
        page,
        limit: 12,
      })
      .then((res) => {
        if (cancelled) return;
        setArticles(res.articles);
        setTotalPages(res.totalPages);
        setTotal(res.total);
      })
      .catch(() => {
        if (!cancelled) setArticles([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [mode, slug, activeQuery, sort, page]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setActiveQuery(query.trim());
  };

  if (mode === 'categories') {
    return (
      <div className="max-w-[1200px] mx-auto px-5 sm:px-8 py-14">
        <div className="max-w-2xl mb-12 space-y-3">
          <p className="text-xs font-semibold tracking-widest uppercase text-[#78716C]">
            Sections &amp; Index
          </p>
          <h1 className="font-serif text-4xl sm:text-5xl font-semibold text-[#171614]">
            Article Categories
          </h1>
          <p className="text-base text-[#57534E] leading-relaxed">
            Explore published journalism, essays, and commentary organized across every editorial desk.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-10 gap-y-10">
          {categories.map((cat) => (
            <a
              key={cat.id}
              href={`/category/${encodeURIComponent(cat.slug)}`}
              onClick={(e) => {
                e.preventDefault();
                onNavigate(`/category/${encodeURIComponent(cat.slug)}`);
              }}
              className="group block border-t border-[#171614]/20 hover:border-[#1E3A8A] pt-5 transition-colors"
            >
              <div className="flex items-baseline justify-between gap-4 mb-2">
                <h2 className="font-serif text-2xl font-semibold text-[#171614] group-hover:text-[#1E3A8A] transition-colors">
                  {cat.name}
                </h2>
                <span className="font-mono text-xs tabular-nums text-[#78716C]">
                  {cat.articleCount ?? 0} {(cat.articleCount ?? 0) === 1 ? 'article' : 'articles'}
                </span>
              </div>
              <p className="text-sm text-[#57534E] leading-relaxed">
                {cat.description || `Essays and dispatches filed under ${cat.name}.`}
              </p>
            </a>
          ))}
        </div>

        {tags.length > 0 && (
          <div className="mt-16 pt-10 border-t border-[#E6E2DC]">
            <h2 className="font-serif text-2xl font-semibold text-[#171614] mb-5">Topics &amp; Tags</h2>
            <div className="flex flex-wrap gap-x-6 gap-y-3 text-sm">
              {tags.map((tag) => (
                <a
                  key={tag.id}
                  href={`/tag/${encodeURIComponent(tag.slug)}`}
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate(`/tag/${encodeURIComponent(tag.slug)}`);
                  }}
                  className="text-[#171614] hover:text-[#1E3A8A] underline underline-offset-4 decoration-[#D6D3D1]"
                >
                  {tag.name} <span className="text-xs font-mono text-[#78716C]">({tag.articleCount ?? 0})</span>
                </a>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="max-w-[1200px] mx-auto px-5 sm:px-8 py-12 sm:py-16">
      {/* Breadcrumb */}
      <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-[#78716C] mb-6">
        <a
          href="/"
          onClick={(e) => {
            e.preventDefault();
            onNavigate('/');
          }}
          className="hover:text-[#1E3A8A]"
        >
          Home
        </a>
        <span>/</span>
        <span className="text-[#171614]">
          {mode === 'category'
            ? activeCategory?.name || 'Category'
            : mode === 'tag'
              ? activeTag?.name || 'Tag'
              : 'Search'}
        </span>
      </nav>

      <div className="border-b border-[#E6E2DC] pb-8 mb-10 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
        <div className="space-y-2 max-w-2xl">
          <p className="text-xs font-semibold tracking-widest uppercase text-[#1E3A8A]">
            {mode === 'category' ? 'Category' : mode === 'tag' ? 'Topic' : 'Archive Search'}
          </p>
          <h1 className="font-serif text-4xl font-semibold text-[#171614]">
            {mode === 'category'
              ? activeCategory?.name || 'Section Not Found'
              : mode === 'tag'
                ? activeTag?.name || 'Topic Not Found'
                : 'Search Articles'}
          </h1>
          {mode === 'category' && activeCategory?.description && (
            <p className="text-base text-[#57534E]">{activeCategory.description}</p>
          )}
          <p className="text-xs text-[#78716C] tabular-nums">
            {total} published {total === 1 ? 'article' : 'articles'}
            {mode === 'search' && activeQuery ? ` matching “${activeQuery}”` : ''}
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#F2EFE9] rounded-sm self-start lg:self-end">
          <button
            type="button"
            onClick={() => setSort('latest')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-sm transition-colors cursor-pointer ${
              sort === 'latest' ? 'bg-white text-[#171614] shadow-sm' : 'text-[#57534E] hover:text-[#171614]'
            }`}
          >
            Latest
          </button>
          <button
            type="button"
            onClick={() => setSort('popular')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-sm transition-colors cursor-pointer ${
              sort === 'popular' ? 'bg-white text-[#171614] shadow-sm' : 'text-[#57534E] hover:text-[#171614]'
            }`}
          >
            Popular
          </button>
        </div>
      </div>

      {mode === 'search' && (
        <form onSubmit={handleSearchSubmit} className="mb-10 max-w-xl flex gap-2">
          <div className="relative flex-1">
            <SearchIcon className="w-4 h-4 text-[#78716C] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search titles, excerpts, keywords..."
              aria-label="Search articles"
              className="w-full min-h-[44px] pl-10 pr-4 text-sm border border-[#D6D3D1] rounded-sm focus:outline-none focus:border-[#1E3A8A]"
            />
          </div>
          <button
            type="submit"
            className="min-h-[44px] px-5 text-sm font-semibold text-white bg-[#171614] hover:bg-[#1E3A8A] rounded-sm cursor-pointer"
          >
            Search
          </button>
        </form>
      )}

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          {[1, 2, 3].map((i) => (
            <div key={i} className="space-y-3 animate-pulse">
              <div className="aspect-[4/3] bg-[#F2EFE9]" />
              <div className="h-4 w-24 bg-[#F2EFE9]" />
              <div className="h-6 w-full bg-[#F2EFE9]" />
            </div>
          ))}
        </div>
      ) : articles.length === 0 ? (
        <div className="border border-[#E6E2DC] bg-[#F8F7F4] p-12 text-center space-y-4">
          <h2 className="font-serif text-2xl font-semibold text-[#171614]">
            No published articles here yet
          </h2>
          <p className="text-sm text-[#57534E] max-w-md mx-auto">
            {mode === 'search' && activeQuery
              ? 'Try another keyword or browse our categories.'
              : 'When articles are published in this section from the Admin Dashboard, they will appear here automatically.'}
          </p>
          <button
            type="button"
            onClick={() => onNavigate('/categories')}
            className="px-5 py-2.5 text-sm font-semibold text-[#171614] border border-[#171614] hover:bg-[#171614] hover:text-white transition-colors rounded-sm cursor-pointer"
          >
            Browse All Categories
          </button>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-x-8 gap-y-12">
            {articles.map((article) => (
              <ArticleCard key={article.id} article={article} onNavigate={onNavigate} />
            ))}
          </div>

          {totalPages > 1 && (
            <div className="mt-12 pt-6 border-t border-[#E6E2DC] flex items-center justify-between text-sm">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
                className="px-4 py-2 border border-[#D6D3D1] disabled:opacity-40 hover:border-[#171614] rounded-sm cursor-pointer"
              >
                Previous
              </button>
              <span className="text-xs font-mono tabular-nums text-[#57534E]">
                Page {page} of {totalPages}
              </span>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="px-4 py-2 border border-[#D6D3D1] disabled:opacity-40 hover:border-[#171614] rounded-sm cursor-pointer"
              >
                Next
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
