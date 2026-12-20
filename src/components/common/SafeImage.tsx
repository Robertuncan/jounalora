import { useState } from 'react';
import { BookOpen } from 'lucide-react';
import { safeImageSrc } from '../../lib/sanitize';

interface SafeImageProps {
  src?: string | null;
  alt: string;
  className?: string;
  containerClassName?: string;
  fallbackLabel?: string;
}

export function SafeImage({
  src,
  alt,
  className = 'w-full h-full object-cover',
  containerClassName = '',
  fallbackLabel,
}: SafeImageProps) {
  const [errored, setErrored] = useState(false);
  const validSrc = src ? safeImageSrc(src) : '';

  if (!validSrc || errored) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#F2EFE9] via-[#EAE5DC] to-[#DFD9CE] text-[#57534E] select-none ${containerClassName || 'w-full h-full'}`}
        role="img"
        aria-label={alt || fallbackLabel || 'Editorial image'}
      >
        <BookOpen className="w-6 h-6 opacity-50 mb-2" strokeWidth={1.5} />
        <span className="font-serif text-xs tracking-wide px-4 text-center line-clamp-2 opacity-75">
          {fallbackLabel || 'JOURNALORA'}
        </span>
      </div>
    );
  }

  return (
    <img
      src={validSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setErrored(true)}
      className={className}
      loading="lazy"
    />
  );
}
