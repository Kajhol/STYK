import './Logo.css'

/**
 * Znak STYK: dwa kręgi, Po drodze (zielony) i Razem (niebieski). Wspólne pole z ptaszkiem to fuzja,
 * czyli zgoda obu stron. Zawsze dekoracja (nazwa STYK jest tekstem obok albo w etykiecie linku).
 */
export function LogoMark({ size = 42, className = '' }: { size?: number; className?: string }) {
  return (
    <svg className={`logo-mark ${className}`} width={size} height={(size * 24) / 36} viewBox="0 0 36 24" aria-hidden="true" focusable="false">
      <circle cx="12" cy="12" r="9.6" className="logo-mark__ring logo-mark__ring--a" />
      <circle cx="24" cy="12" r="9.6" className="logo-mark__ring logo-mark__ring--b" />
      <path d="M18 4.5 A9.6 9.6 0 0 1 18 19.5 A9.6 9.6 0 0 1 18 4.5 Z" className="logo-mark__lens" />
      <path d="M15.6 12.3 L17.4 14.1 L20.4 9.9" className="logo-mark__check" />
    </svg>
  )
}
