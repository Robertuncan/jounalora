export function formatDate(iso: string | null | undefined): string {
  if (!iso) return 'Unpublished';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}

export function formatShortDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function clientSlugify(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120);
}

export function countWordsFromHtml(html: string): number {
  const plain = html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
  if (!plain) return 0;
  return plain.split(/\s+/).filter(Boolean).length;
}

export function updateDocumentSeo(meta: {
  title: string;
  description?: string;
  canonical?: string;
  ogType?: string;
  ogImage?: string;
}): void {
  document.title = meta.title;

  const setMeta = (selector: string, attr: 'content' | 'href', value: string, create?: () => HTMLElement) => {
    let el = document.head.querySelector(selector) as HTMLElement | null;
    if (!el && create) {
      el = create();
      document.head.appendChild(el);
    }
    if (el) el.setAttribute(attr, value);
  };

  if (meta.description) {
    setMeta('meta[name="description"]', 'content', meta.description, () => {
      const m = document.createElement('meta');
      m.setAttribute('name', 'description');
      return m;
    });
    setMeta('meta[property="og:description"]', 'content', meta.description, () => {
      const m = document.createElement('meta');
      m.setAttribute('property', 'og:description');
      return m;
    });
  }

  setMeta('meta[property="og:title"]', 'content', meta.title, () => {
    const m = document.createElement('meta');
    m.setAttribute('property', 'og:title');
    return m;
  });

  if (meta.ogType) {
    setMeta('meta[property="og:type"]', 'content', meta.ogType, () => {
      const m = document.createElement('meta');
      m.setAttribute('property', 'og:type');
      return m;
    });
  }

  const canonical = meta.canonical || `${window.location.origin}${window.location.pathname}`;
  setMeta('link[rel="canonical"]', 'href', canonical, () => {
    const l = document.createElement('link');
    l.setAttribute('rel', 'canonical');
    return l;
  });
  setMeta('meta[property="og:url"]', 'content', canonical, () => {
    const m = document.createElement('meta');
    m.setAttribute('property', 'og:url');
    return m;
  });

  if (meta.ogImage) {
    const abs = meta.ogImage.startsWith('http') ? meta.ogImage : `${window.location.origin}${meta.ogImage}`;
    setMeta('meta[property="og:image"]', 'content', abs, () => {
      const m = document.createElement('meta');
      m.setAttribute('property', 'og:image');
      return m;
    });
  }
}

export const EDITORIAL_MASTHEAD_IMAGE = '/src/assets/images/journalora_masthead_studio_1797767748948.jpg';
export const EDITORIAL_LIBRARY_IMAGE = '/src/assets/images/journalora_archive_library_1797767749573.jpg';
