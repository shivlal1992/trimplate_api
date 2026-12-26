import { useState } from 'react';
import { UtensilsCrossed } from 'lucide-react';
import { menuImageUrl } from '../api/menuImageUrl';

export default function MenuImage({ value, alt, className, fallbackClassName, ...props }) {
  const url = menuImageUrl(value, import.meta.env.VITE_API_BASE_URL, window.location.origin);
  const [failedUrl, setFailedUrl] = useState(null);
  if (!url || failedUrl === url) {
    return (
      <span className={fallbackClassName} role="img" aria-label={`${alt || 'Menu item'} — image unavailable`}>
        <UtensilsCrossed size={22} aria-hidden="true" />
      </span>
    );
  }
  return <img {...props} src={url} alt={alt || ''} className={className} loading="lazy" onError={() => setFailedUrl(url)} />;
}
