import type { Article } from '../../types';
import { formatShortDate } from '../../lib/utils';
import { SafeImage } from '../common/SafeImage';

interface ArticleCardProps {
  article: Article;
  onNavigate: (path: string) => void;
  variant?: 'standard' | 'compact' | 'lead';
}

export function ArticleCard({ article, onNavigate, variant = 'standard' }: ArticleCardProps) {
  const href = `/article/${encodeURIComponent(article.slug)}`;
  const handleClick = (e: React.MouseEvent) => {
    e.preventDefault();
    onNavigate(href);
  };

  if (variant === 'lead') {
    return (
      <article className="group grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        <a
          href={href}
          onClick={handleClick}
          className="lg:col-span-7 block overflow-hidden bg-[#F2EFE9] border border-[#E6E2DC] aspect-[16/10] lg:aspect-auto lg:min-h-[380px]"
        >
          <SafeImage
            src={article.featuredImage}
            alt={article.featuredImageAlt || article.title}
            fallbackLabel={article.category?.name || article.title}
            className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.02]"
          />
        </a>
        <div className="lg:col-span-5 flex flex-col justify-center space-y-4">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#57534E]">
            <span className="font-semibold text-[#1E3A8A]">
              {article.category?.name || 'Journal'}
            </span>
            <span aria-hidden="true">·</span>
            <span>{formatShortDate(article.publishedAt || article.createdAt)}</span>
            <span aria-hidden="true">·</span>
            <span>{article.readTimeMinutes} min read</span>
          </div>
          <h2 className="font-serif text-3xl sm:text-4xl font-semibold leading-[1.16] tracking-tight text-[#171614]">
            <a href={href} onClick={handleClick} className="hover:text-[#1E3A8A] transition-colors">
              {article.title}
            </a>
          </h2>
          {article.excerpt && (
            <p className="text-base leading-relaxed text-[#57534E] line-clamp-3">
              {article.excerpt}
            </p>
          )}
          <div className="pt-2 flex items-center gap-3 text-xs text-[#78716C]">
            <span>By {article.authorName}</span>
          </div>
        </div>
      </article>
    );
  }

  if (variant === 'compact') {
    return (
      <article className="group py-4 border-b border-[#E6E2DC] last:border-b-0 space-y-1.5">
        <div className="flex items-center gap-2 text-xs text-[#57534E]">
          <span className="font-semibold text-[#1E3A8A]">
            {article.category?.name || 'Journal'}
          </span>
          <span aria-hidden="true">·</span>
          <span>{formatShortDate(article.publishedAt || article.createdAt)}</span>
        </div>
        <h3 className="font-serif text-lg font-semibold leading-snug text-[#171614]">
          <a href={href} onClick={handleClick} className="hover:text-[#1E3A8A] transition-colors">
            {article.title}
          </a>
        </h3>
        <div className="text-xs text-[#78716C] tabular-nums">
          {article.readTimeMinutes} min read · {article.viewCount.toLocaleString()} views
        </div>
      </article>
    );
  }

  return (
    <article className="group flex flex-col">
      <a
        href={href}
        onClick={handleClick}
        className="block overflow-hidden bg-[#F2EFE9] border border-[#E6E2DC] aspect-[4/3] mb-4"
      >
        <SafeImage
          src={article.featuredImage}
          alt={article.featuredImageAlt || article.title}
          fallbackLabel={article.category?.name || article.title}
          className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.02]"
        />
      </a>
      <div className="flex items-center gap-2 text-xs text-[#57534E] mb-2">
        <span className="font-semibold text-[#1E3A8A]">
          {article.category?.name || 'Journal'}
        </span>
        <span aria-hidden="true">·</span>
        <span>{formatShortDate(article.publishedAt || article.createdAt)}</span>
      </div>
      <h3 className="font-serif text-xl font-semibold leading-snug text-[#171614] mb-2">
        <a href={href} onClick={handleClick} className="hover:text-[#1E3A8A] transition-colors">
          {article.title}
        </a>
      </h3>
      {article.excerpt && (
        <p className="text-sm leading-relaxed text-[#57534E] line-clamp-2 mb-3">
          {article.excerpt}
        </p>
      )}
      <div className="mt-auto text-xs text-[#78716C]">
        By {article.authorName} · {article.readTimeMinutes} min read
      </div>
    </article>
  );
}
