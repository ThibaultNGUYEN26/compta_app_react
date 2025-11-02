import React from 'react'

export default function LanguageToggle({ value = 'en', onChange }) {
  const isEN = value === 'en'
  return (
    <div className='lang-toggle' role='tablist' aria-label='Language selector'>
      <div
        className='lang-indicator'
        aria-hidden='true'
        style={{ transform: isEN ? 'translateX(0%)' : 'translateX(100%)' }}
      />
      <button
        type='button'
        role='tab'
        aria-selected={isEN}
        className='lang-btn'
        onClick={() => onChange?.('en')}
      >
        EN
      </button>
      <button
        type='button'
        role='tab'
        aria-selected={!isEN}
        className='lang-btn'
        onClick={() => onChange?.('fr')}
      >
        FR
      </button>
    </div>
  )
}
