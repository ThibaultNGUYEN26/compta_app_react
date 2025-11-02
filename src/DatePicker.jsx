// DatePicker.jsx
import { useState, useRef, useEffect, useMemo } from "react"

export default function DatePicker({ value, onChange, locale = 'en-US', weekdays, placeholder }) {
  const [open, setOpen] = useState(false)
  const [current, setCurrent] = useState(value ?? new Date())
  const wrapperRef = useRef(null)

  const WEEKDAYS = useMemo(() => {
    if (Array.isArray(weekdays) && weekdays.length === 7) return weekdays
    // Fallbacks by locale
    if (String(locale).toLowerCase().startsWith('fr')) return ["lu","ma","me","je","ve","sa","di"]
    return ["Mo","Tu","We","Th","Fr","Sa","Su"]
  }, [weekdays, locale])

  const ph = useMemo(() => {
    if (placeholder) return placeholder
    return String(locale).toLowerCase().startsWith('fr') ? 'jj/mm/aaaa' : 'mm/dd/yyyy'
  }, [placeholder, locale])

  // close on click outside
  useEffect(() => {
    function handleClickOutside(e) {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target)) {
        setOpen(false)
      }
    }
    document.addEventListener("mousedown", handleClickOutside)
    return () => document.removeEventListener("mousedown", handleClickOutside)
  }, [])

  const year = current.getFullYear()
  const month = current.getMonth()

  const first = new Date(year, month, 1)
  const startDay = (first.getDay() + 6) % 7   // Lundi=0

  const daysInMonth = new Date(year, month + 1, 0).getDate()

  const handleSelect = (day) => {
    const d = new Date(year, month, day)
    onChange?.(d)
    setOpen(false)
  }

  return (
    <div className="dp-wrapper" ref={wrapperRef}>
      <button
        type="button"
        className="dp-trigger"
        onClick={() => setOpen(o => !o)}
      >
        {value ? value.toLocaleDateString(locale) : ph}
        <span className="dp-icon">📅</span>
      </button>

      {open && (
        <div className="dp-popup">
          <div className="dp-header">
            <button onClick={() => setCurrent(new Date(year, month - 1, 1))}>‹</button>
            <span>
              {current.toLocaleString(locale, { month: "long", year: "numeric" })}
            </span>
            <button onClick={() => setCurrent(new Date(year, month + 1, 1))}>›</button>
          </div>
          <div className="dp-grid">
            {WEEKDAYS.map(d => (
              <span key={d} className="dp-weekday">{d}</span>
            ))}
            {Array.from({ length: startDay }).map((_, i) => (
              <span key={"e"+i} className="dp-empty"></span>
            ))}
            {Array.from({ length: daysInMonth }).map((_, i) => {
              const day = i + 1
              const isSelected =
                value &&
                value.getFullYear() === year &&
                value.getMonth() === month &&
                value.getDate() === day
              return (
                <button
                  key={day}
                  className={isSelected ? "dp-day dp-day--selected" : "dp-day"}
                  onClick={() => handleSelect(day)}
                >
                  {day}
                </button>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
