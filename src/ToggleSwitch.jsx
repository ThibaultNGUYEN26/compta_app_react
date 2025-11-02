import React from 'react'

export default function ToggleSwitch({
  value = false,
  onChange,
  leftLabel = 'Off',
  rightLabel = 'On',
  ariaLabel,
  className = '',
  leftColor = 'var(--accent)',
  rightColor = 'var(--accent)',
  selectedTextDark = false,
}) {
  const isRight = !!value
  return (
    <div className={`switch-toggle ${selectedTextDark ? 'switch--darkText' : ''} ${className}`} role="tablist" aria-label={ariaLabel || `${leftLabel}/${rightLabel}`}>
      <div
        className='switch-indicator'
        aria-hidden='true'
        style={{
          transform: isRight ? 'translateX(100%)' : 'translateX(0%)',
          background: isRight ? rightColor : leftColor,
        }}
      />
      <button
        type='button'
        role='tab'
        aria-selected={!isRight}
        className='switch-btn'
        onClick={() => onChange?.(false)}
      >
        {leftLabel}
      </button>
      <button
        type='button'
        role='tab'
        aria-selected={isRight}
        className='switch-btn'
        onClick={() => onChange?.(true)}
      >
        {rightLabel}
      </button>
    </div>
  )
}
