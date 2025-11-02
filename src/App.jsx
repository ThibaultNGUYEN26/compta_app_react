import './App.css'
import React, { useEffect, useState, useRef } from 'react'
import settings from './settings.json'
import Dropdown from './Dropdown.jsx'
import DatePicker from './DatePicker.jsx'
import LanguageToggle from './LanguageToggle.jsx'
import ToggleSwitch from './ToggleSwitch.jsx'
import darkIcon from './assets/dark_mode_icon.png'
import lightIcon from './assets/light_mode_icon.png'

const translations = {
  en: {
    appTitle: 'COMPTA APP',
    labelLibelle: 'Label',
    labelMontant: 'Amount',
    labelCategory: 'Category',
    labelDate: 'Date',
    datePlaceholder: 'mm/dd/yyyy',
    placeholderLibelle: 'Transaction name',
    placeholderMontant: '0.00',
    menuTitle: 'Menu',
    languageTitle: 'Language',
  themeTitle: 'Theme',
    addRow: 'Add row',
    locationTitle: 'Location',
    changeLocation: 'Change location',
    openFolder: 'Open folder',
    ok: 'OK',
  save: 'Save',
  saved: 'Saved',
  alreadyExists: 'Account already added',
  discard: "Don't save",
  cancel: 'Cancel',
    weekdays: ['Mo','Tu','We','Th','Fr','Sa','Su'],
  labelSavings: 'Savings',
  manageTitle: 'Accounts',
  currentAccountsTitle: 'Current accounts',
  savingsAccountsTitle: 'Savings accounts',
  addPlaceholder: 'New account name',
  add: 'Add',
  remove: 'Remove',
  savingsOptions: ['Livret A', 'Livret Jeune'],
  categorySavings: 'Savings',
    labelEntryExit: 'Income/Expense',
    entryExitLeft: 'Income',
    entryExitRight: 'Expense',
    labelPrelevements: 'Direct debit',
    prelevLeft: 'No',
    prelevRight: 'Yes',
    categories: [
      'Rent','Groceries','Leisure','Transport','Health','Subscriptions','Restaurants','Gifts','Savings','Salary','Refund','Other',
    ],
  },
  fr: {
    appTitle: 'COMPTA APP',
    labelLibelle: 'Libellé',
    labelMontant: 'Montant',
    labelCategory: 'Catégorie',
    labelDate: 'Date',
    datePlaceholder: 'jj/mm/aaaa',
    placeholderLibelle: 'Nom de la transaction',
    placeholderMontant: '0.00',
    menuTitle: 'Menu',
    languageTitle: 'Langue',
  themeTitle: 'Thème',
    addRow: 'Ajouter la ligne',
    locationTitle: 'Emplacement',
    changeLocation: "Changer l’emplacement",
    openFolder: 'Ouvrir le dossier',
    ok: 'Valider',
  save: 'Enregistrer',
  saved: 'Enregistré',
  alreadyExists: 'Compte déjà ajouté',
  discard: "Ne pas enregistrer",
  cancel: 'Annuler',
    weekdays: ['lu','ma','me','je','ve','sa','di'],
  manageTitle: 'Comptes',
  currentAccountsTitle: 'Comptes courants',
  savingsAccountsTitle: 'Comptes épargne',
  addPlaceholder: 'Nom du compte',
  add: 'Ajouter',
  remove: 'Supprimer',
    labelSavings: 'Épargne',
    savingsOptions: ['Livret A', 'Livret Jeune'],
  categorySavings: 'Épargne',
    labelEntryExit: 'Entrée/Sortie',
    entryExitLeft: 'Entrée',
    entryExitRight: 'Sortie',
    labelPrelevements: 'Prélèvements',
    prelevLeft: 'Non',
    prelevRight: 'Oui',
    categories: [
      'Loyer','Courses','Loisirs','Transport','Santé','Abonnements','Restaurants','Cadeaux','Épargne','Salaire','Remboursement','Autre',
    ],
  },
}

function App() {

  const [menuOpen, setMenuOpen] = useState(false)
  const [language, setLanguage] = useState(() => {
    try {
      return (settings?.language && (settings.language === 'fr' || settings.language === 'en'))
        ? settings.language
        : (localStorage.getItem('lang') || 'en')
    } catch { return settings?.language || 'en' }
  })

  const [appSettings, setAppSettings] = useState(settings)
  const [selected, setSelected] = useState(() => {
    const opts = Array.isArray(settings?.current_accounts) ? settings.current_accounts : []
    if (!opts || opts.length === 0) return ''
    const preferred = settings?.selected_current_account
    if (preferred && opts.includes(preferred)) return preferred
    return opts[0]
  })
  // Track category selection by index so it stays consistent across languages
  const [selectedCategoryIndex, setSelectedCategoryIndex] = useState(0)
  const [txDate, setTxDate] = useState(new Date())
  const [libelle, setLibelle] = useState('')
  const [amount, setAmount] = useState('')
  const [selectedSavingsIndex, setSelectedSavingsIndex] = useState(() => {
    const sOpts = Array.isArray(settings?.savings_accounts) ? settings.savings_accounts : []
    if (!sOpts || sOpts.length === 0) return 0
    const preferred = settings?.selected_savings_account
    const idx = preferred ? sOpts.indexOf(preferred) : -1
    return idx >= 0 ? idx : 0
  })
  const [isExpense, setIsExpense] = useState(true) // default to Expense (Sortie)
  const [hasPrelevement, setHasPrelevement] = useState(false)
  const amountRef = useRef(null)
  const libelleRef = useRef(null)
  const [isDarkMode, setIsDarkMode] = useState(!!settings?.is_dark_mode)
  const [savePath, setSavePath] = useState(settings?.chosen_parent_dir || settings?.save_location || '')
  const comptaPath = React.useMemo(() => {
    const base = savePath || ''
    if (!base) return ''
    // choose separator based on existing path style
    const sep = base.includes('\\') ? '\\' : '/'
    const trimmed = base.endsWith(sep) ? base.slice(0, -1) : base
    return `${trimmed}${sep}compta`
  }, [savePath])

  const opts = Array.isArray(appSettings?.current_accounts) ? appSettings.current_accounts : []
  const savingsOpts = Array.isArray(appSettings?.savings_accounts) ? appSettings.savings_accounts : []

  const [settingsLoaded, setSettingsLoaded] = useState(false)

  useEffect(() => {
    try { localStorage.setItem('lang', language) } catch {}
    try { document.documentElement.setAttribute('lang', language) } catch {}
    // Persist language when it differs from file value; run after settings load as well
    const persist = async () => {
      if (!window.api?.writeSettings) return
      if (appSettings?.language === language) return
      const merged = { ...appSettings, language }
      try { await window.api.writeSettings(merged) } catch {}
      setAppSettings(merged)
    }
    persist()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [language, settingsLoaded, appSettings?.language])

  // Persist selected current account when changed from the top-left selector
  useEffect(() => {
    const persistSelection = async () => {
      if (!window.api?.writeSettings) return
      if (!selected) return
      if (appSettings?.selected_current_account === selected) return
      const merged = { ...appSettings, selected_current_account: selected }
      try { await window.api.writeSettings(merged) } catch {}
      setAppSettings(merged)
    }
    persistSelection()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected, appSettings?.selected_current_account])

  // Persist selected savings account when changed from the savings dropdown
  useEffect(() => {
    const persistSavings = async () => {
      if (!window.api?.writeSettings) return
      const val = savingsOpts?.[selectedSavingsIndex]
      if (!val) return
      if (appSettings?.selected_savings_account === val) return
      const merged = { ...appSettings, selected_savings_account: val }
      try { await window.api.writeSettings(merged) } catch {}
      setAppSettings(merged)
    }
    persistSavings()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedSavingsIndex, appSettings?.selected_savings_account, savingsOpts])

  // Load settings via Electron API when available
  useEffect(() => {
    const load = async () => {
      try {
        const s = await window.api?.readSettings?.()
        if (s && typeof s === 'object') {
          setAppSettings(prev => ({ ...prev, ...s }))
          // apply stored language if present
          if (s.language && (s.language === 'fr' || s.language === 'en')) {
            setLanguage(s.language)
          }
          // apply stored dark mode if present
          if (typeof s.is_dark_mode === 'boolean') {
            setIsDarkMode(!!s.is_dark_mode)
          }
          // adjust selected account if needed
          const ca = Array.isArray(s.current_accounts) ? s.current_accounts : opts
          const preferred = s.selected_current_account
          if (preferred && ca.includes(preferred)) setSelected(preferred)
          else if (ca && ca.length && !ca.includes(selected)) setSelected(ca[0])

          const sa = Array.isArray(s.savings_accounts) ? s.savings_accounts : savingsOpts
          const p2 = s.selected_savings_account
          const idx = p2 ? sa.indexOf(p2) : -1
          if (idx >= 0) setSelectedSavingsIndex(idx)
          else if (sa && sa.length && selectedSavingsIndex >= sa.length) setSelectedSavingsIndex(0)
          // chosen location if present (migrate old key if needed)
          if (typeof s.chosen_parent_dir === 'string') setSavePath(s.chosen_parent_dir)
          else if (typeof s.save_location === 'string') setSavePath(s.save_location)
        }
      } catch {}
      finally { setSettingsLoaded(true) }
    }
    load()
    // Also retrieve the path to the settings file (dev aid)
    const getPath = async () => {
      try {
        const p = await window.api?.getSettingsPath?.()
        if (p) setSettingsPath(p)
      } catch {}
    }
    getPath()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Reflect dark mode in DOM attribute for potential theming
  useEffect(() => {
    try {
      const root = document.documentElement
      if (isDarkMode) root.setAttribute('data-theme', 'dark')
      else root.removeAttribute('data-theme')
    } catch {}
  }, [isDarkMode])

  // Persist dark mode change
  useEffect(() => {
    const persistDark = async () => {
      if (!settingsLoaded) return
      if (!window.api?.writeSettings) return
      if (appSettings?.is_dark_mode === isDarkMode) return
      const merged = { ...appSettings, is_dark_mode: isDarkMode }
      try { await window.api.writeSettings(merged) } catch {}
      setAppSettings(merged)
    }
    persistDark()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isDarkMode, settingsLoaded, appSettings?.is_dark_mode])

  const t = translations[language] ?? translations.en
  const showSavings = (t.categories?.[selectedCategoryIndex] === t.categorySavings)

  const [pendingDraft, setPendingDraft] = useState(null)
  const [isDirty, setIsDirty] = useState(false)
  const [showConfirm, setShowConfirm] = useState(false)
  const [toast, setToast] = useState(null) // { message, variant: 'success'|'error' }
  const [settingsPath, setSettingsPath] = useState('')
  const [rows, setRows] = useState([])

  const requestCloseMenu = async () => {
    if (isDirty && pendingDraft) {
      setShowConfirm(true)
      return
    }
    setIsDirty(false)
    setPendingDraft(null)
    setMenuOpen(false)
  }

  const handleConfirmSave = async () => {
    const merged = { ...appSettings, ...pendingDraft }
    try {
      await window.api?.writeSettings?.(merged)
      // verify write in dev by re-reading
      const after = await window.api?.readSettings?.()
      if (after && typeof after === 'object') {
        setAppSettings(after)
      } else {
        setAppSettings(merged)
      }
      setToast({ message: (language === 'fr' ? 'Modifications enregistrées' : 'Changes saved'), variant: 'success' })
      setTimeout(() => setToast(null), 1600)
    } catch {
      setAppSettings(merged)
      setToast({ message: (language === 'fr' ? "Échec de l'enregistrement" : 'Failed to save'), variant: 'error' })
      setTimeout(() => setToast(null), 1800)
    }
    setIsDirty(false)
    setPendingDraft(null)
    setShowConfirm(false)
    setMenuOpen(false)
  }

  const handleConfirmDiscard = () => {
    setIsDirty(false)
    setPendingDraft(null)
    setShowConfirm(false)
    setMenuOpen(false)
  }

  const handleConfirmCancel = () => {
    setShowConfirm(false)
  }

  return (
    <>
      {!menuOpen && (
        <>
          <div className='header'>
            <div className='settings-dropdown'>
              <Dropdown options={opts} value={selected} onChange={setSelected} />
            </div>
            <h1 className='title'>{t.appTitle}</h1>
            <button
              className='menu-button'
              aria-label='Open menu'
              onClick={() => setMenuOpen(true)}
            >
              <span className='menu-bar' />
              <span className='menu-bar' />
              <span className='menu-bar' />
            </button>
          </div>
          <div className='main-container'>
            <div className='field'>
                <div className="field-box field-date">
                    <label>{t.labelDate}</label>
                    <DatePicker
                      value={txDate}
                      onChange={setTxDate}
                      locale={language === 'fr' ? 'fr-FR' : 'en-US'}
                      weekdays={t.weekdays}
                      placeholder={t.datePlaceholder}
                    />
                </div>

                <div className="field-box field-libelle">
                    <label>{t.labelLibelle}</label>
                    <input
                      ref={libelleRef}
                      type="text"
                      placeholder={t.placeholderLibelle}
                      autoFocus
                      value={libelle}
                      onChange={(e) => setLibelle(e.target.value)}
                    />
                </div>

                <div className="field-box field-montant">
                    <label>{t.labelMontant}</label>
                    <div className="number-input">
                      <input
                        ref={amountRef}
                        type="number"
                        step="0.01"
                        placeholder={t.placeholderMontant}
                        value={amount}
                        onChange={(e) => setAmount(e.target.value)}
                      />
                      <div className="num-steps" aria-hidden="true">
                        <button
                          type="button"
                          className="num-step up"
                          onClick={() => {
                            const el = amountRef.current
                            if (!el) return
                            const step = Number(el.step || 1)
                            const cur = Number(el.value || 0)
                            const next = (cur + step)
                            el.value = Number.isFinite(next) ? next.toFixed(2) : ''
                          }}
                          tabIndex={-1}
                          title={language === 'fr' ? 'Augmenter' : 'Increase'}
                        >▲</button>
                        <button
                          type="button"
                          className="num-step down"
                          onClick={() => {
                            const el = amountRef.current
                            if (!el) return
                            const step = Number(el.step || 1)
                            const cur = Number(el.value || 0)
                            const next = (cur - step)
                            el.value = Number.isFinite(next) ? next.toFixed(2) : ''
                          }}
                          tabIndex={-1}
                          title={language === 'fr' ? 'Diminuer' : 'Decrease'}
                        >▼</button>
                      </div>
                    </div>
                </div>

                <div className="field-box field-categorie">
                    <label>{t.labelCategory}</label>
                    <Dropdown
                        options={t.categories}
                        value={t.categories[selectedCategoryIndex] ?? ''}
                        onChange={(val) => {
                          const idx = (t.categories || []).indexOf(val)
                          setSelectedCategoryIndex(idx >= 0 ? idx : 0)
                        }}
                    />
                </div>

                <div className={`field-box field-savings ${showSavings ? '' : 'is-hidden'}`}>
                    <label>{t.labelSavings}</label>
                    <Dropdown
                      options={savingsOpts}
                      value={savingsOpts[selectedSavingsIndex] ?? ''}
                      onChange={(val) => {
                        const idx = (savingsOpts || []).indexOf(val)
                        setSelectedSavingsIndex(idx >= 0 ? idx : 0)
                      }}
                    />
                </div>

                <div className="field-box field-entreesorties">
                    <label>{t.labelEntryExit}</label>
                    <ToggleSwitch
                      value={isExpense}
                      onChange={setIsExpense}
                      leftLabel={t.entryExitLeft}
                      rightLabel={t.entryExitRight}
                      ariaLabel={t.labelEntryExit}
                      // In dark mode, use more opaque pastels so it doesn't look gray
                      leftColor={isDarkMode ? '#b6f3dc' : '#d1fae5'}
                      rightColor={isDarkMode ? '#ffd6d6' : '#fee2e2'}
                      selectedTextDark={true}
                    />
                </div>

                <div className="field-box field-prelevements">
                    <label>{t.labelPrelevements}</label>
                    <ToggleSwitch
                      value={hasPrelevement}
                      onChange={setHasPrelevement}
                      leftLabel={t.prelevLeft}
                      rightLabel={t.prelevRight}
                      ariaLabel={t.labelPrelevements}
                    />
                </div>

                {/* Row 3: centered add-row button */}
                <div className="field-addrow">
                  {(() => {
                    // Dynamic label: Add income/expense (EN) or Ajouter une entrée/sortie (FR)
                    return null
                  })()}
                  <button
                    type="button"
                    className="btn primary add-row-btn"
                    aria-label={language === 'fr' ? (isExpense ? 'Ajouter une sortie' : 'Ajouter une entrée') : (isExpense ? 'Add expense' : 'Add income')}
                    onClick={() => {
                      const dateObj = txDate instanceof Date ? txDate : new Date()
                      const yyyy = String(dateObj.getFullYear())
                      const mm = String(dateObj.getMonth() + 1).padStart(2, '0')
                      const dd = String(dateObj.getDate()).padStart(2, '0')
                      const dateISO = `${yyyy}-${mm}-${dd}`
                      const cat = (t.categories || [])[selectedCategoryIndex] || ''
                      const typeStr = language === 'fr' ? (isExpense ? 'Sortie' : 'Entrée') : (isExpense ? 'Expense' : 'Income')
                      const prelevStr = language === 'fr' ? (hasPrelevement ? 'Oui' : 'Non') : (hasPrelevement ? 'Yes' : 'No')
                      const headers = language === 'fr'
                        ? ['Date', 'Libellé', 'Montant', 'Catégorie', 'Type', 'Prélèvement']
                        : ['Date', 'Label', 'Amount', 'Category', 'Type', 'Direct debit']
                      const categoriesFr = translations.fr.categories
                      const categoriesEn = translations.en.categories
                      const num = Number(amount)
                      if (!libelle || !Number.isFinite(num)) {
                        setToast({ message: language === 'fr' ? 'Veuillez remplir libellé et montant' : 'Please fill label and amount', variant: 'error' })
                        setTimeout(() => setToast(null), 1500)
                        return
                      }
                      window.api?.addExcelRow?.({
                        chosenDir: savePath,
                        dateISO,
                        libelle,
                        montant: num,
                        categorie: cat,
                        typeStr,
                        prelevStr,
                        lang: language,
                        headers,
                        categoriesFr,
                        categoriesEn,
                        isExpense,
                        hasPrelevement,
                      }).then((res) => {
                        if (res?.ok) {
                          // Store language-agnostic fields so logger can re-translate on language switch
                          setRows(prev => [
                            {
                              date: dateISO,
                              libelle,
                              montant: num,
                              categorieIndex: selectedCategoryIndex,
                              isExpense: isExpense,
                              hasPrelevement: hasPrelevement,
                              // keep current strings for backward compatibility
                              categorie: cat,
                              type: typeStr,
                              prelev: prelevStr,
                            },
                            ...prev
                          ].slice(0, 3))
                          setToast({ message: language === 'fr' ? 'Ligne ajoutée' : 'Row added', variant: 'success' })
                          setTimeout(() => setToast(null), 1200)
                          // optional reset libelle/amount
                          setLibelle('')
                          setAmount('')
                          if (amountRef.current) amountRef.current.value = ''
                          try { libelleRef.current?.focus() } catch {}
                        } else if (res?.errorCode === 'FILE_LOCKED') {
                          const msg = language === 'fr'
                            ? 'Veuillez fermer le fichier Excel puis réessayez.'
                            : 'Please close the Excel file and try again.'
                          setToast({ message: msg, variant: 'error' })
                          setTimeout(() => setToast(null), 2200)
                        } else {
                          setToast({ message: language === 'fr' ? "Échec de l'enregistrement" : 'Failed to save', variant: 'error' })
                          setTimeout(() => setToast(null), 1600)
                        }
                      })
                    }}
                  >
                    {language === 'fr' ? (isExpense ? 'Ajouter une sortie' : 'Ajouter une entrée') : (isExpense ? 'Add expense' : 'Add income')}
                  </button>
                </div>

                {/* Row 4: save location controls */}
                <div className="field-box field-location">
                  <label>{t.locationTitle}</label>
                  <div className="location-row">
                    <div
                      className="location-display"
                      title={comptaPath || ''}
                    >
                      {comptaPath || (language === 'fr' ? 'Non défini' : 'Not set')}
                    </div>
                    <div className="location-actions">
                      <button
                        type="button"
                        className="btn"
                        onClick={async () => {
                          const picked = await window.api?.chooseDirectory?.()
                          if (!picked) return
                          try {
                            const res = await window.api?.changeLocation?.(picked)
                            const newDir = res?.chosen_parent_dir || picked
                            setSavePath(newDir)
                            const merged = { ...appSettings, chosen_parent_dir: newDir }
                            setAppSettings(merged)
                            if (res?.ok) {
                              const moved = Number(res?.movedCount || 0)
                              const msg = language === 'fr'
                                ? `Emplacement mis à jour${moved ? ` – ${moved} élément(s) migré(s)` : ''}`
                                : `Location updated${moved ? ` – ${moved} item(s) migrated` : ''}`
                              setToast({ message: msg, variant: 'success' })
                              setTimeout(() => setToast(null), 1600)
                            } else {
                              const msg = language === 'fr'
                                ? "Échec partiel de la migration. Certains fichiers peuvent rester dans l'ancien dossier."
                                : 'Partial migration failed. Some files may remain in the old folder.'
                              setToast({ message: msg, variant: 'error' })
                              setTimeout(() => setToast(null), 2200)
                            }
                          } catch {
                            setToast({ message: language === 'fr' ? "Impossible de changer l’emplacement" : 'Unable to change location', variant: 'error' })
                            setTimeout(() => setToast(null), 2000)
                          }
                        }}
                      >{t.changeLocation}</button>
                      <button
                        type="button"
                        className="btn primary"
                        onClick={async () => {
                          if (!comptaPath) return
                          await window.api?.openPath?.(comptaPath)
                        }}
                      >{t.openFolder}</button>
                    </div>
                  </div>
                </div>
            </div>
            <div className='logger'>
                <TransactionsTable
                  t={t}
                  language={language}
                  rows={rows}
                />
            </div>
          </div>
        </>
      )}
      {menuOpen && (
        <div className='menu-overlay' role='dialog' aria-modal='true'>
          <div className='menu-card'>
            <div className='menu-header'>
              <h2 className='menu-title'>{t.menuTitle}</h2>
              <button className='menu-close' aria-label='Close menu' onClick={requestCloseMenu}>✕</button>
            </div>
            <div className='menu-section'>
              <div className='section-row'>
                <h3 className='section-title'>{t.languageTitle}</h3>
                <span className='section-title theme-inline-label'>{t.themeTitle}</span>
              </div>
              <div className='lang-options'>
                <LanguageToggle value={language} onChange={setLanguage} />
                <button
                  className='theme-toggle'
                  aria-label={language === 'fr' ? (isDarkMode ? 'Passer en mode clair' : 'Passer en mode sombre') : (isDarkMode ? 'Switch to light mode' : 'Switch to dark mode')}
                  onClick={async () => {
                    const next = !isDarkMode
                    setIsDarkMode(next)
                    // Persist immediately
                    try {
                      const merged = { ...appSettings, is_dark_mode: next }
                      await window.api?.writeSettings?.(merged)
                      setAppSettings(merged)
                    } catch {}
                  }}
                  title={language === 'fr' ? (isDarkMode ? 'Mode clair' : 'Mode sombre') : (isDarkMode ? 'Light mode' : 'Dark mode')}
                >
                  <img src={isDarkMode ? lightIcon : darkIcon} alt='' />
                </button>
              </div>
            </div>
            <AccountsManager
              t={t}
              settings={appSettings}
              onDraftChange={(draft, dirty) => { setPendingDraft(draft); setIsDirty(!!dirty) }}
              onNotify={(message, variant = 'error') => { setToast({ message, variant }); setTimeout(() => setToast(null), 1600) }}
              onSave={async (nextSettings) => {
                const merged = { ...appSettings, ...nextSettings }
                // keep selected accounts valid
                if (merged.current_accounts?.length) {
                  if (!merged.current_accounts.includes(merged.selected_current_account)) {
                    merged.selected_current_account = merged.current_accounts[0]
                  }
                }
                if (merged.savings_accounts?.length) {
                  if (!merged.savings_accounts.includes(merged.selected_savings_account)) {
                    merged.selected_savings_account = merged.savings_accounts[0]
                  }
                }
                try {
                  await window.api?.writeSettings?.(merged)
                  const after = await window.api?.readSettings?.()
                  setAppSettings(after && typeof after === 'object' ? after : merged)
                  setToast({ message: t.saved, variant: 'success' })
                  setTimeout(() => setToast(null), 1600)
                } catch {
                  setAppSettings(merged)
                  setToast({ message: (language === 'fr' ? "Échec de l'enregistrement" : 'Failed to save'), variant: 'error' })
                  setTimeout(() => setToast(null), 1800)
                }
                setIsDirty(false)
                setPendingDraft(null)
                // reflect selection in UI
                if (merged.selected_current_account) setSelected(merged.selected_current_account)
                if (merged.selected_savings_account) {
                  const idx = merged.savings_accounts?.indexOf(merged.selected_savings_account) ?? -1
                  if (idx >= 0) setSelectedSavingsIndex(idx)
                }
              }}
            />
          </div>
        </div>
      )}
      {showConfirm && (
        <ConfirmModal
          title={t.save}
          message={language === 'fr' ? 'Enregistrer les modifications avant de fermer ?' : 'Save changes before closing?'}
          saveLabel={t.save}
          discardLabel={t.discard}
          cancelLabel={t.cancel}
          onSave={handleConfirmSave}
          onDiscard={handleConfirmDiscard}
          onCancel={handleConfirmCancel}
        />
      )}
      <div className='footer'></div>
      {toast && (
        <div className={`toast ${toast.variant || ''}`} role='status' aria-live='polite'>
          {toast.message}
        </div>
      )}
    </>
  )
}

export default App

// Minimal transactions table shown in the logger area
function TransactionsTable({ t, language, rows }) {
  const headers = [
    language === 'fr' ? 'Date' : 'Date',
    t.labelLibelle,
    t.labelMontant,
    t.labelCategory,
    t.labelEntryExit,
    t.labelPrelevements,
  ]
  return (
    <div style={{ width: '100%', padding: '0.5rem 1rem' }}>
      <div className='tx-table'>
        <div className='tx-row tx-head'>
          {headers.map(h => (<div className='tx-cell' key={h}>{h}</div>))}
        </div>
        {rows?.map((r, idx) => {
          const catName = (typeof r.categorieIndex === 'number' && Array.isArray(t.categories) && t.categories[r.categorieIndex])
            ? t.categories[r.categorieIndex]
            : (r.categorie || '')
          const typeName = (typeof r.isExpense === 'boolean')
            ? (language === 'fr' ? (r.isExpense ? 'Sortie' : 'Entrée') : (r.isExpense ? 'Expense' : 'Income'))
            : (r.type || '')
          const prelevName = (typeof r.hasPrelevement === 'boolean')
            ? (language === 'fr' ? (r.hasPrelevement ? 'Oui' : 'Non') : (r.hasPrelevement ? 'Yes' : 'No'))
            : (r.prelev || '')
          return (
            <div className='tx-row' key={idx}>
              <div className='tx-cell'>{r.date}</div>
              <div className='tx-cell'>{r.libelle}</div>
              <div className='tx-cell'>{Number(r.montant).toFixed(2)}</div>
              <div className='tx-cell'>{catName}</div>
              <div className='tx-cell'>{typeName}</div>
              <div className='tx-cell'>{prelevName}</div>
            </div>
          )
        })}
        {(!rows || rows.length === 0) && (
          <div className='tx-empty'>{language === 'fr' ? 'Aucune ligne pour le moment' : 'No rows yet'}</div>
        )}
      </div>
    </div>
  )}

// Inline account manager section for the menu
function AccountsManager({ t, settings, onSave, onDraftChange, onNotify }) {
// function signature updated below
  const [cur, setCur] = React.useState(() => Array.isArray(settings?.current_accounts) ? settings.current_accounts : [])
  const [sav, setSav] = React.useState(() => Array.isArray(settings?.savings_accounts) ? settings.savings_accounts : [])
  const [newCur, setNewCur] = React.useState('')
  const [newSav, setNewSav] = React.useState('')

  React.useEffect(() => {
    setCur(Array.isArray(settings?.current_accounts) ? settings.current_accounts : [])
    setSav(Array.isArray(settings?.savings_accounts) ? settings.savings_accounts : [])
  }, [settings])

  const emitDraft = (curList, savList) => {
    const nextSelCur = (settings?.selected_current_account && curList.includes(settings.selected_current_account))
      ? settings.selected_current_account
      : (curList[0] || '')
    const nextSelSav = (settings?.selected_savings_account && savList.includes(settings.selected_savings_account))
      ? settings.selected_savings_account
      : (savList[0] || '')
    const next = {
      ...settings,
      current_accounts: curList,
      savings_accounts: savList,
      selected_current_account: nextSelCur,
      selected_savings_account: nextSelSav,
    }
    // Mark as dirty; the user can Save or be prompted on close
    onDraftChange?.(next, true)
  }

  const addItem = (list, setList, name) => {
    const n = (name || '').trim()
    if (!n) return
    if (list.includes(n)) {
      onNotify?.(t.alreadyExists, 'error')
      return
    }
    const updated = [...list, n]
    setList(updated)
    const otherUpdatedCur = setList === setCur ? updated : cur
    const otherUpdatedSav = setList === setCur ? sav : updated
    emitDraft(otherUpdatedCur, otherUpdatedSav)
  }
  const removeItem = (list, setList, name) => {
    const updated = list.filter(x => x !== name)
    setList(updated)
    const otherUpdatedCur = setList === setCur ? updated : cur
    const otherUpdatedSav = setList === setCur ? sav : updated
    emitDraft(otherUpdatedCur, otherUpdatedSav)
  }

  const save = () => {
    const nextSelCur = (settings?.selected_current_account && cur.includes(settings.selected_current_account))
      ? settings.selected_current_account
      : (cur[0] || '')
    const nextSelSav = (settings?.selected_savings_account && sav.includes(settings.selected_savings_account))
      ? settings.selected_savings_account
      : (sav[0] || '')
    const next = {
      ...settings,
      current_accounts: cur,
      savings_accounts: sav,
      selected_current_account: nextSelCur,
      selected_savings_account: nextSelSav,
    }
    onSave?.(next)
    onDraftChange?.(next, false)
  }

  return (
    <div className='menu-section accounts-manager'>
      <h3 className='section-title'>{t.manageTitle}</h3>
      <div className='account-grid'>
        <div className='account-card'>
          <h4 className='account-title'>{t.currentAccountsTitle}</h4>
          <div className='account-list'>
            {cur.map((name) => (
              <div className='account-row' key={name}>
                <span className='account-name' title={name}>{name}</span>
                <button className='account-remove' onClick={() => removeItem(cur, setCur, name)}>{t.remove}</button>
              </div>
            ))}
          </div>
          <div className='account-add'>
            <input
              value={newCur}
              onChange={(e) => setNewCur(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  addItem(cur, setCur, newCur)
                  setNewCur('')
                }
              }}
              placeholder={t.addPlaceholder}
            />
            <button onClick={() => { addItem(cur, setCur, newCur); setNewCur('') }}>{t.add}</button>
          </div>
        </div>

        <div className='account-card'>
          <h4 className='account-title'>{t.savingsAccountsTitle}</h4>
          <div className='account-list'>
            {sav.map((name) => (
              <div className='account-row' key={name}>
                <span className='account-name' title={name}>{name}</span>
                <button className='account-remove' onClick={() => removeItem(sav, setSav, name)}>{t.remove}</button>
              </div>
            ))}
          </div>
          <div className='account-add'>
            <input
              value={newSav}
              onChange={(e) => setNewSav(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  addItem(sav, setSav, newSav)
                  setNewSav('')
                }
              }}
              placeholder={t.addPlaceholder}
            />
            <button onClick={() => { addItem(sav, setSav, newSav); setNewSav('') }}>{t.add}</button>
          </div>
        </div>
      </div>
      <div className='menu-actions' style={{ justifyContent: 'flex-end' }}>
        <button className='primary' onClick={save}>{t.save}</button>
      </div>
    </div>
  )
}

// Simple reusable confirmation modal
function ConfirmModal({ title, message, saveLabel, discardLabel, cancelLabel, onSave, onDiscard, onCancel }) {
  return (
    <div className='modal-overlay' role='dialog' aria-modal='true' onClick={onCancel}>
      <div className='modal-card' onClick={(e) => e.stopPropagation()}>
        <h3 className='modal-title'>{title}</h3>
        {message && <p className='modal-message'>{message}</p>}
        <div className='modal-actions'>
          <button className='btn' onClick={onCancel}>{cancelLabel}</button>
          <button className='btn danger' onClick={onDiscard}>{discardLabel}</button>
          <button className='btn primary' onClick={onSave}>{saveLabel}</button>
        </div>
      </div>
    </div>
  )
}
