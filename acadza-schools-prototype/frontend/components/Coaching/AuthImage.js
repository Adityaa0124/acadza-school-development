import { useEffect, useState } from 'react';

// load: a function from services/endpoints.js that returns the image blob (keep it stable with useCallback).
export function AuthImage({ load, alt = '', className = '' }) {
  const [src, setSrc] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let url;
    let cancelled = false;
    load()
      .then((blob) => {
        if (cancelled) return;
        url = URL.createObjectURL(blob);
        setSrc(url);
      })
      .catch(() => { if (!cancelled) setFailed(true); });
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [load]);

  if (failed) return <div className={`flex items-center justify-center bg-hotlightgreen text-xs text-muted ${className}`}>No photo</div>;
  if (!src) return <div className={`animate-pulse bg-hotlightgreen ${className}`} />;
  return <img src={src} alt={alt} className={className} />;
}
