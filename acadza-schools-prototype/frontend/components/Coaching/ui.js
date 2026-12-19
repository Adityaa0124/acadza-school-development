import { createContext, useContext, useEffect, useRef } from 'react';
import Link from '@components/Coaching/Link';
import { STATUS_LABEL, errorText } from '../../coaching/utils/format';
import { Icon } from '@components/Coaching/Icon';
import { isTopModal, pushModal, tabTarget } from '../../coaching/utils/modalStack';
import { LOGIN_PATH } from '../../coaching/services/api';
import Typography from '@components/Custom/Typography';

// Look: the school palette (primary #1254FF, secondary #E06A19, red, green, muted, disabled,
// hotlightgreen) on the LMS layout ideas: cards, clean tables, tab rows, stat tiles.
const CHEVRON = { backgroundImage: "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%236E6D7A' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M6 9l6 6 6-6'/%3E%3C/svg%3E\")", backgroundRepeat: 'no-repeat', backgroundPosition: 'right 0.75rem center', backgroundSize: '16px' };
const CHECKER = { backgroundColor: '#fff', backgroundImage: 'linear-gradient(45deg, #F1F2F5 25%, transparent 25%), linear-gradient(-45deg, #F1F2F5 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #F1F2F5 75%), linear-gradient(-45deg, transparent 75%, #F1F2F5 75%)', backgroundSize: '16px 16px', backgroundPosition: '0 0, 0 8px, 8px -8px, -8px 0' };

/* ---------- Buttons and links ---------- */

const BUTTON_VARIANTS = {
  primary: 'bg-primary text-white shadow-[0_1px_2px_rgba(16,24,40,0.04)] hover:bg-primary-64',
  secondary: 'border border-disabled bg-white text-black hover:border-primary/40 hover:bg-primary-8 hover:text-primary',
  danger: 'bg-red text-white hover:bg-red/90',
  ghost: 'text-black/80 hover:bg-hotlightgreen hover:text-black',
  link: '!px-0 !py-0 !h-auto font-semibold text-primary underline-offset-2 hover:underline',
  dangerLink: '!px-0 !py-0 !h-auto font-semibold text-red underline-offset-2 hover:underline',
};

const BUTTON_SIZES = {
  sm: 'h-8 px-3 text-[13px] gap-1.5',
  md: 'h-10 px-4 text-sm gap-2',
};

export function buttonClass(variant = 'primary', size = 'md') {
  return `inline-flex items-center justify-center whitespace-nowrap rounded-lg font-bold tracking-wide transition-colors disabled:cursor-not-allowed disabled:opacity-55 ${BUTTON_SIZES[size]} ${BUTTON_VARIANTS[variant]}`;
}

export function Button({ variant = 'primary', size = 'md', icon, loading, children, className = '', type = 'button', ...props }) {
  return (
    <button
      type={type}
      {...props}
      disabled={loading || props.disabled}
      aria-busy={loading || undefined}
      className={`${buttonClass(variant, size)} ${className}`}
    >
      {loading ? (
        <>
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-r-transparent" aria-hidden="true" />
          Please wait…
        </>
      ) : (
        <>
          {icon && <Icon name={icon} className={size === 'sm' ? 'h-4 w-4' : 'h-[18px] w-[18px]'} />}
          {children}
        </>
      )}
    </button>
  );
}

export function ButtonLink({ href, variant = 'primary', size = 'md', icon, children, className = '', ...props }) {
  return (
    <Link href={href} {...props} className={`${buttonClass(variant, size)} ${className}`}>
      {icon && <Icon name={icon} className={size === 'sm' ? 'h-4 w-4' : 'h-[18px] w-[18px]'} />}
      {children}
    </Link>
  );
}

/** Text link style for links inside tables and sentences. */
export const LINK = 'font-semibold text-primary underline-offset-2 hover:underline';

/* ---------- Form controls ---------- */

export function Field({ label, error, hint, children, className = '' }) {
  return (
    <label className={`block text-sm ${className}`}>
      <span className="mb-1.5 block font-semibold text-black">{label}</span>
      {children}
      {hint && !error && <span className="mt-1.5 block text-xs leading-relaxed text-muted">{hint}</span>}
      {error && (
        <span role="alert" className="mt-1.5 flex items-start gap-1 text-xs font-medium text-red">
          <Icon name="alert" className="mt-px h-3.5 w-3.5" />
          {error}
        </span>
      )}
    </label>
  );
}

const CONTROL_BASE = 'h-10 rounded-lg border border-disabled bg-white px-3 text-sm text-black placeholder:text-muted/70 transition-colors hover:border-muted/60 focus:border-primary focus:outline-none focus:ring focus:ring-primary/15 disabled:cursor-not-allowed disabled:bg-hotlightgreen disabled:text-muted';

const CONTROL = `${CONTROL_BASE} w-full`;

// A width passed in className replaces the default full width.
function controlClass(extra = '') {
  return `${/(^|\s)w-/.test(extra) ? CONTROL_BASE : CONTROL} ${extra}`;
}

export function Input(props) {
  return <input {...props} className={controlClass(props.className)} />;
}

export function Select(props) {
  return <select {...props} style={{ ...CHEVRON, ...props.style }} className={`${controlClass(props.className)} appearance-none pr-9`} />;
}

export function Checkbox({ label, className = '', ...props }) {
  return (
    <label className={`inline-flex items-center gap-2.5 text-sm text-black ${className}`}>
      <input type="checkbox" {...props} className="h-4 w-4 rounded border-disabled" />
      <span>{label}</span>
    </label>
  );
}

/** Search box with a magnifier icon. */
export function SearchInput({ className = '', ...props }) {
  return (
    <span className={`relative block ${className}`}>
      <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-muted" />
      <input type="search" {...props} className={`${CONTROL} pl-10`} />
    </span>
  );
}

/* ---------- Layout ---------- */

const FlushContext = createContext(false);

export function Card({ title, subtitle, icon, actions, children, flush = false, className = '' }) {
  const hasHeader = title || actions;
  return (
    <section className={`rounded-2xl border border-disabled bg-white shadow-[0_1px_2px_rgba(16,24,40,0.04)] ${className}`}>
      {hasHeader && (
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-disabled px-6 py-4">
          <div className="flex min-w-0 items-center gap-3">
            {icon && (
              <span className="flex h-9 w-9 items-center justify-center rounded-md bg-primary-8 text-primary">
                <Icon name={icon} className="h-[18px] w-[18px]" />
              </span>
            )}
            <div className="min-w-0">
              {title && <h2 className="text-lg font-semibold leading-tight text-black">{title}</h2>}
              {subtitle && <p className="mt-0.5 text-sm text-muted">{subtitle}</p>}
            </div>
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </header>
      )}
      <FlushContext.Provider value={flush}>
        <div className={flush ? '' : 'p-6'}>{children}</div>
      </FlushContext.Provider>
    </section>
  );
}

export function BackLink({ href, label }) {
  return (
    <Link href={href} className="mb-3 inline-flex items-center gap-1.5 text-sm font-semibold text-muted hover:text-primary">
      <Icon name="arrowLeft" className="h-4 w-4" />
      {label}
    </Link>
  );
}

export function PageHeader({ title, subtitle, eyebrow, back, actions }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        {back && <div><BackLink href={back.href} label={back.label} /></div>}
        {eyebrow && <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-primary">{eyebrow}</p>}
        <Typography variant="h3" className="font-extrabold tracking-tight text-black">{title}</Typography>
        {subtitle && <p className="mt-1.5 text-sm text-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

/** White bar that holds search and filter controls above a list. */
export function FilterBar({ children, className = '' }) {
  return (
    <div className={`mb-5 rounded-lg border border-disabled bg-white p-4 shadow-[0_1px_2px_rgba(16,24,40,0.04)] ${className}`}>
      {children}
    </div>
  );
}

/* ---------- Data display ---------- */

export function Table({ columns, rows, empty = 'Nothing to show yet.', caption }) {
  const flush = useContext(FlushContext);
  return (
    <div className={`relative overflow-x-auto ${flush ? '' : 'rounded-lg border border-disabled bg-white'}`}>
      <table className="w-full border-collapse text-left text-sm">
        {caption && <caption className="sr-only">{caption}</caption>}
        <thead>
          <tr className="bg-hotlightgreen">
            {columns.map((col) => (
              <th
                key={col.key}
                scope="col"
                className={`whitespace-nowrap border-b border-disabled px-4 py-3 text-xs font-semibold uppercase tracking-wide text-muted first:pl-6 last:pr-6 ${col.align === 'right' ? 'text-right' : ''}`}
              >
                {col.label || <span className="sr-only">Actions</span>}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 && (
            <tr>
              <td colSpan={columns.length} className="px-6 py-10 text-center text-sm text-muted">{empty}</td>
            </tr>
          )}
          {rows.map((row, i) => (
            <tr key={row.id ?? i} className="border-b border-disabled transition-colors last:border-0 hover:bg-hotlightgreen">
              {columns.map((col) => (
                <td key={col.key} className={`px-4 py-3 align-middle first:pl-6 last:pr-6 ${col.align === 'right' ? 'text-right tabular-nums' : ''}`}>
                  {col.render ? col.render(row) : row[col.key]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const BADGE_TONES = {
  ok: 'bg-green/10 text-green border-green/25',
  warn: 'bg-secondary/10 text-secondary border-secondary/25',
  bad: 'bg-red/10 text-red border-red/25',
  info: 'bg-primary-8 text-primary border-primary/25',
  brand: 'bg-primary-8 text-primary border-primary/25',
  neutral: 'bg-hotlightgreen text-muted border-disabled',
};

export function Badge({ tone = 'neutral', icon, children, className = '' }) {
  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-md border px-2 py-0.5 text-xs font-semibold ${BADGE_TONES[tone]} ${className}`}>
      {icon && <Icon name={icon} className="h-3.5 w-3.5" strokeWidth={2.2} />}
      {children}
    </span>
  );
}

const STATUS_TONE = {
  admitted: ['ok', 'check'],
  continuing: ['brand', 'check'],
  awaiting_payment: ['warn', 'hourglass'],
  part_paid_not_admitted: ['warn', 'hourglass'],
  closed_never_paid: ['neutral', null],
};

export function StatusBadge({ status, overdue }) {
  const [tone, icon] = STATUS_TONE[status] || ['neutral', null];
  return (
    <span className="inline-flex flex-wrap gap-1">
      <Badge tone={tone} icon={icon}>{STATUS_LABEL[status] || status}</Badge>
      {overdue && <Badge tone="bad" icon="alert">Overdue</Badge>}
    </span>
  );
}

export function Avatar({ name, size = 'md', className = '' }) {
  const initials = String(name || '?').trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('') || '?';
  const dims = size === 'sm' ? 'h-8 w-8 text-xs' : size === 'lg' ? 'h-14 w-14 text-lg' : 'h-10 w-10 text-sm';
  return (
    <span aria-hidden="true" className={`inline-flex shrink-0 items-center justify-center rounded-full bg-primary-8 font-semibold text-primary ring-1 ring-primary/15 ${dims} ${className}`}>
      {initials}
    </span>
  );
}

/** Label and value pairs, laid out in a grid. items: [[label, value], …] */
export function DetailList({ items, columns = 3 }) {
  const cols = columns === 2 ? 'sm:grid-cols-2' : 'sm:grid-cols-2 lg:grid-cols-3';
  return (
    <dl className={`grid gap-x-8 gap-y-5 text-sm ${cols}`}>
      {items.map(([label, value]) => (
        <div key={label} className="min-w-0">
          <dt className="text-xs font-semibold uppercase tracking-wide text-muted">{label}</dt>
          <dd className="mt-1 break-words text-black">{value || '-'}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Segmented tabs, like the ManageBac+ toggles. items: [{ id, label }] */
export function Tabs({ items, value, onChange, label }) {
  return (
    <div role="tablist" aria-label={label} className="inline-flex max-w-full flex-wrap overflow-hidden rounded-md border border-disabled bg-white">
      {items.map((item) => {
        const active = item.id === value;
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(item.id)}
            className={`-ml-px border-l border-disabled px-4 py-2 text-sm font-semibold transition-colors first:ml-0 first:border-l-0 ${active ? 'bg-primary-8 text-primary shadow-[inset_0_-2px_0_#1254FF]' : 'text-muted hover:bg-hotlightgreen hover:text-black'}`}
          >
            {item.label}
          </button>
        );
      })}
    </div>
  );
}

/* ---------- Feedback ---------- */

const ALERT_TONES = {
  bad: ['border-red/30 bg-red/10', 'text-red', 'alert'],
  warn: ['border-secondary/30 bg-secondary/10', 'text-secondary', 'alert'],
  ok: ['border-green/30 bg-green/10', 'text-green', 'checkCircle'],
  info: ['border-primary/30 bg-primary-8', 'text-primary', 'info'],
};

export function Alert({ tone = 'info', title, children, actions, role, className = '' }) {
  const [box, accent, icon] = ALERT_TONES[tone];
  return (
    <div role={role} className={`flex flex-wrap items-start gap-3 rounded-lg border px-4 py-3 text-sm text-black ${box} ${className}`}>
      <Icon name={icon} className={`mt-0.5 h-5 w-5 ${accent}`} />
      <div className="min-w-0 flex-1">
        {title && <p className="font-semibold">{title}</p>}
        {children && <div className={title ? 'mt-0.5' : ''}>{children}</div>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function ErrorBanner({ error }) {
  if (!error) return null;
  // An expired sign-in keeps the page and its form: sign in in a new tab, then try again here.
  const signIn = error.code === 'UNAUTHENTICATED' && (
    <> <a href={LOGIN_PATH} target="_blank" rel="noopener" className={LINK}>Open the sign-in page</a> in a new tab, then try again here. Your entries are kept.</>
  );
  return <Alert tone="bad" role="alert" className="mb-4">{errorText(error)}{signIn}</Alert>;
}

export function EmptyState({ title, description, icon = 'search', action }) {
  return (
    <div className="flex flex-col items-center rounded-lg border border-dashed border-disabled bg-white px-6 py-12 text-center">
      <span className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-primary-8 text-primary">
        <Icon name={icon} className="h-6 w-6" />
      </span>
      <p className="text-base font-semibold text-black">{title}</p>
      {description && <p className="mt-1 max-w-md text-sm text-muted">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function Modal({ open, title, onClose, children, size = 'md' }) {
  const panel = useRef(null);
  const closeRef = useRef(onClose);
  useEffect(() => { closeRef.current = onClose; });

  // Runs only when the modal opens or closes, so typing inside never loses focus.
  useEffect(() => {
    if (!open) return undefined;
    const previous = document.activeElement; // the control that opened the modal gets focus back
    const me = panel.current;
    const unstack = pushModal(me);
    me?.focus();
    const onKey = (e) => {
      if (!me || !isTopModal(me)) return; // a modal opened on top of this one handles the keys
      if (e.key === 'Escape') { closeRef.current(); return; }
      if (e.key !== 'Tab') return;
      // Keep Tab and Shift+Tab inside this dialog: visible controls only, not those of a dialog inside it.
      const items = [...me.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')]
        .filter((el) => el.closest('[role="dialog"]') === me && el.getClientRects().length > 0);
      const target = tabTarget(items, document.activeElement, e.shiftKey);
      if (target) { e.preventDefault(); target.focus(); }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      unstack();
      if (previous instanceof HTMLElement && document.contains(previous)) previous.focus();
    };
  }, [open]);

  if (!open) return null;
  const width = size === 'lg' ? 'max-w-2xl' : 'max-w-lg';
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/45 p-4 sm:items-center">
      <div
        ref={panel}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`my-8 w-full ${width} rounded-lg border border-disabled bg-white shadow-[0_12px_32px_rgba(16,24,40,0.14)] focus:outline-none`}
      >
        <div className="flex items-center justify-between gap-4 border-b border-disabled px-6 py-4">
          <h2 className="text-lg font-semibold text-black">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-md p-1.5 text-muted hover:bg-hotlightgreen hover:text-black">
            <Icon name="x" />
          </button>
        </div>
        <div className="px-6 py-5">{children}</div>
      </div>
    </div>
  );
}

export function Spinner({ label = 'Loading…' }) {
  return (
    <div className="flex items-center justify-center gap-3 p-10 text-sm text-muted" role="status">
      <span className="h-5 w-5 animate-spin rounded-full border-2 border-primary border-r-transparent" aria-hidden="true" />
      {label}
    </div>
  );
}

/* ---------- Image upload ---------- */

/**
 * A preview box plus a button that opens the file picker.
 * The real <input type="file"> stays in the page for keyboard and screen-reader users.
 */
export function ImageUpload({ label, hint, previewSrc, previewAlt = '', emptyText = 'No image yet', buttonLabel, onChange, busy, error, accept = 'image/png,image/jpeg', shape = 'square', checker = false }) {
  const box = shape === 'portrait' ? 'h-28 w-24' : 'h-28 w-28';
  return (
    <div>
      {label && <p className="mb-1.5 text-sm font-semibold text-black">{label}</p>}
      <div className="flex flex-wrap items-center gap-5">
        <div className={`flex ${box} shrink-0 items-center justify-center overflow-hidden rounded-lg border border-disabled ${checker ? '' : 'bg-hotlightgreen'}`} style={checker ? CHECKER : undefined}>
          {previewSrc
            ? <img src={previewSrc} alt={previewAlt} className={`h-full w-full ${checker ? 'object-contain p-2' : 'object-cover'}`} />
            : (
              <span className="flex flex-col items-center gap-1 px-2 text-center text-xs text-muted">
                <Icon name="image" className="h-6 w-6" />
                {emptyText}
              </span>
            )}
        </div>
        <div className="min-w-0 flex-1 space-y-2">
          <label className={`${buttonClass('secondary')} relative focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-primary ${busy ? 'pointer-events-none opacity-55' : ''}`}>
            <Icon name="upload" className="h-[18px] w-[18px]" />
            {busy ? 'Uploading…' : buttonLabel}
            <input type="file" accept={accept} disabled={busy} onChange={onChange} className="sr-only" />
          </label>
          {hint && <p className="text-xs leading-relaxed text-muted">{hint}</p>}
          {error && (
            <p role="alert" className="flex items-start gap-1 text-xs font-medium text-red">
              <Icon name="alert" className="mt-px h-3.5 w-3.5" />
              {error}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
