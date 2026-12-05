import { useId, useRef, type KeyboardEvent, type ReactNode } from 'react'
import './Tabs.css'

export type TabItem = { id: string; label: string; count?: number; panel: ReactNode }

/** Zakładki wg wzorca WAI-ARIA: strzałki, Home, End; jedna zakładka w kolejności Tab. */
export function Tabs({
  items,
  selected,
  onSelect,
  label,
}: {
  items: TabItem[]
  selected: string
  onSelect: (id: string) => void
  label: string
}) {
  const base = useId()
  const refs = useRef<Record<string, HTMLButtonElement | null>>({})

  function onKeyDown(e: KeyboardEvent) {
    const i = items.findIndex((t) => t.id === selected)
    const to =
      e.key === 'ArrowRight' ? (i + 1) % items.length
      : e.key === 'ArrowLeft' ? (i - 1 + items.length) % items.length
      : e.key === 'Home' ? 0
      : e.key === 'End' ? items.length - 1
      : -1
    if (to < 0) return
    e.preventDefault()
    onSelect(items[to].id)
    refs.current[items[to].id]?.focus()
  }

  return (
    <div className="tabs">
      <div role="tablist" aria-label={label} className="tabs__list" onKeyDown={onKeyDown}>
        {items.map((t) => (
          <button
            key={t.id}
            ref={(el) => {
              refs.current[t.id] = el
            }}
            role="tab"
            type="button"
            id={`${base}-tab-${t.id}`}
            aria-controls={`${base}-panel-${t.id}`}
            aria-selected={t.id === selected}
            tabIndex={t.id === selected ? 0 : -1}
            className="tabs__tab"
            onClick={() => onSelect(t.id)}
          >
            {t.label}
            {t.count !== undefined ? <span className="tabs__count">{t.count}</span> : null}
          </button>
        ))}
      </div>
      {items.map((t) => (
        <div
          key={t.id}
          role="tabpanel"
          id={`${base}-panel-${t.id}`}
          aria-labelledby={`${base}-tab-${t.id}`}
          hidden={t.id !== selected}
          tabIndex={0}
          className="tabs__panel"
        >
          {t.id === selected ? t.panel : null}
        </div>
      ))}
    </div>
  )
}
