import { useState } from 'react';
import { blobUrl } from '../../blobUrl';

/**
 * A movie/show poster. Shows the film-strip placeholder when there is no
 * image, or when the image fails to load (a broken or expired link), instead
 * of the browser's broken-image icon.
 */
export function PosterImage({ url, alt = '', className }: { url: string | null | undefined; alt?: string; className: string }) {
  const src = blobUrl(url);
  // Remember which src failed, so a new URL gets a fresh try.
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  if (src && src !== failedSrc) {
    return <img src={src} alt={alt} className={className} loading="lazy" onError={() => setFailedSrc(src)} />;
  }
  return (
    <span className={`${className} ${className}--empty`} aria-hidden="true">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><rect x="2" y="2" width="20" height="20" rx="2.18" /><line x1="7" y1="2" x2="7" y2="22" /><line x1="17" y1="2" x2="17" y2="22" /><line x1="2" y1="12" x2="22" y2="12" /><line x1="2" y1="7" x2="7" y2="7" /><line x1="2" y1="17" x2="7" y2="17" /><line x1="17" y1="17" x2="22" y2="17" /><line x1="17" y1="7" x2="22" y2="7" /></svg>
    </span>
  );
}
