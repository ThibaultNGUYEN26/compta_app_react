import React, { useId, useState, useMemo, useRef, useEffect } from 'react'

// Normalize incoming options: strings or objects with { value, label }
function normalizeOptions(options) {
  const arr = Array.isArray(options) ? options : options?.items || options?.options || []
  return arr.map((opt) => {
    if (typeof opt === 'string') return { value: opt, label: opt }
    const value = opt.value ?? opt.id ?? opt.name ?? JSON.stringify(opt)
    const label = opt.label ?? opt.name ?? String(value)
    return { value, label }
  })
}

export default function Dropdown({ options, value, onChange, className = '' }) {
  const uid = useId()
  const [expanded, setExpanded] = useState(false)
  const containerRef = useRef(null)
  const opts = useMemo(() => normalizeOptions(options), [options])
  const current = useMemo(() => opts.find(o => o.value === value) || opts[0] || { value: '', label: 'Select...' }, [opts, value])

  const toggle = () => setExpanded(x => !x)
  const close = () => setExpanded(false)
  const select = (val) => {
    if (val !== value) onChange?.(val)
    close()
  }

  // Close on outside click
  useEffect(() => {
    if (!expanded) return
    const onDocClick = (e) => {
      if (!containerRef.current) return
      if (!containerRef.current.contains(e.target)) close()
    }
    document.addEventListener('mousedown', onDocClick)
    return () => document.removeEventListener('mousedown', onDocClick)
  }, [expanded])

  return (
    <div
      ref={containerRef}
      className={`dropdown-el ${expanded ? 'expanded' : ''} ${className}`}
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault(); toggle()
        } else if ((e.key === 'Escape' || e.key === 'Esc') && expanded) {
          e.preventDefault(); close()
        }
      }}
      onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) close() }}
    >
      <button
        type="button"
        className="dropdown-trigger"
        aria-haspopup="listbox"
        aria-expanded={expanded}
        aria-controls={`${uid}-menu`}
        onClick={toggle}
      >
        {current.label}
      </button>

      {expanded && (
        <div id={`${uid}-menu`} role="listbox" className="dropdown-menu">
          {opts.map((opt, i) => {
            const selected = value === opt.value
            return (
              <div
                key={`${uid}-opt-${i}`}
                role="option"
                aria-selected={selected}
                className={`dropdown-option${selected ? ' selected' : ''}`}
                tabIndex={-1}
                onClick={() => select(opt.value)}
              >
                {opt.label}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
