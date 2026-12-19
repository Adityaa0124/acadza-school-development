import { api } from '../../coaching/services/endpoints';

// The coaching's own logo from Settings, or its first letter when there is no logo.
export function BrandMark({ name, hasLogo, size = 40, src, className = '' }) {
  const letter = (name || '?').trim()[0]?.toUpperCase() || '?';
  const style = { width: size, height: size };
  if (hasLogo || src) {
    return (
      <span style={style} className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-lg border border-disabled bg-white ${className}`}>
        <img src={src || api.logoUrl()} alt="" className="h-full w-full object-contain p-0.5" />
      </span>
    );
  }
  return (
    <span
      style={{ ...style, fontSize: Math.round(size * 0.45) }}
      aria-hidden="true"
      className={`inline-flex shrink-0 items-center justify-center rounded-lg bg-primary font-bold text-white ${className}`}
    >
      {letter}
    </span>
  );
}
