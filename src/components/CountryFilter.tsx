import { useEffect, useMemo, useRef, useState } from 'react'
import { Check, ChevronDown } from 'lucide-react'
import { countryFilterLabel } from '../lib/gscView'

let regionNames: Intl.DisplayNames | null | undefined

/** "AU" → "Australia"; the code itself when the browser can't name it. */
export function countryName(code: string): string {
  if (regionNames === undefined) {
    try {
      regionNames = new Intl.DisplayNames(['en'], { type: 'region' })
    } catch {
      regionNames = null
    }
  }
  try {
    return regionNames?.of(code) ?? code
  } catch {
    return code
  }
}

/**
 * The Google tab's country picker: a button that opens a list with a search box, "All countries",
 * an "Our markets" shortcut and a tick box per country. Looks like the Rankings tab's Sites dropdown.
 * An empty selection means every country.
 */
export function CountryFilter({
  options,
  selected,
  markets,
  onChange,
}: {
  /** Countries in the data, most impressions first. */
  options: string[]
  selected: string[]
  /** The brand's markets, for the "Our markets" shortcut. */
  markets: string[]
  onChange: (next: string[]) => void
}) {
  const [open, setOpen] = useState(false)
  const [find, setFind] = useState('')
  const ref = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!open) {
      setFind('')
      return
    }
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    // Escape hands focus back to the button, so keyboard users don't land on the page body.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      setOpen(false)
      buttonRef.current?.focus()
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const label = countryFilterLabel(selected, markets)
  const shown = useMemo(() => {
    const q = find.trim().toLowerCase()
    if (!q) return options
    return options.filter((c) => c.toLowerCase().includes(q) || countryName(c).toLowerCase().includes(q))
  }, [options, find])
  const toggle = (c: string) => onChange(selected.includes(c) ? selected.filter((x) => x !== c) : [...selected, c])

  return (
    <div ref={ref} className="relative">
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className={`flex items-center gap-2 bg-[var(--surface)] border rounded-lg pl-2.5 pr-2 py-1.5 text-[12px] text-[var(--ink)] transition-colors max-w-[240px] ${
          open ? 'border-[var(--ink)]' : 'border-[var(--border)] hover:border-[var(--border-strong)]'
        }`}
      >
        <span className="text-[var(--muted)]">Countries:</span>
        <span className="font-medium min-w-0 truncate">{label}</span>
        <ChevronDown
          size={13}
          strokeWidth={2.25}
          className={`text-[var(--muted)] shrink-0 transition-transform duration-150 ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open && (
        <div className="absolute left-0 top-full mt-1.5 bg-[var(--surface)] border border-[var(--border)] rounded-md shadow-[0_12px_32px_rgba(15,23,42,0.12)] overflow-hidden z-20 w-[260px] max-w-[calc(100vw-32px)] animate-[modalIn_0.12s_ease]">
          <div className="p-2 border-b border-[var(--border)]">
            <input
              type="search"
              autoFocus
              aria-label="Find a country"
              placeholder="Find a country"
              value={find}
              onChange={(e) => setFind(e.target.value)}
              className="w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-[12px] text-[var(--ink)] outline-none focus:border-[var(--border-strong)]"
            />
          </div>
          <div role="menu" aria-label="Countries">
            <Option label="All countries" selected={selected.length === 0} onClick={() => onChange([])} />
            {markets.length > 0 && (
              <Option
                label={`Our markets (${markets.join(', ')})`}
                selected={label === 'Our markets'}
                onClick={() => onChange([...markets])}
              />
            )}
            <div role="separator" className="border-t border-[var(--border)]" />
            <div className="max-h-64 overflow-y-auto">
              {shown.map((c) => (
                <Option key={c} code={c} label={countryName(c)} selected={selected.includes(c)} onClick={() => toggle(c)} />
              ))}
              {shown.length === 0 && <p className="px-3 py-2 text-[12px] text-[var(--muted)]">No country matches</p>}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function Option({ code, label, selected, onClick }: { code?: string; label: string; selected: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      role="menuitemcheckbox"
      aria-checked={selected}
      onClick={onClick}
      className={`w-full flex items-center justify-between gap-2 px-3 py-2 text-[12px] text-left transition-colors ${
        selected ? 'bg-[var(--mx-selected-bg)] text-[var(--ink)]' : 'text-[var(--ink)] hover:bg-[var(--surface-3)]'
      }`}
    >
      <span className="min-w-0 truncate">
        {code && <span className="font-mono text-[11px] text-[var(--muted)] mr-2">{code}</span>}
        <span className="font-medium">{label}</span>
      </span>
      <div
        className={`w-[13px] h-[13px] shrink-0 rounded-[3px] border flex items-center justify-center ${
          selected ? 'bg-[var(--btn-ink)] border-[var(--ink)]' : 'border-[var(--border-strong)] bg-[var(--surface)]'
        }`}
      >
        {selected && <Check size={9} strokeWidth={3} className="text-white" />}
      </div>
    </button>
  )
}
