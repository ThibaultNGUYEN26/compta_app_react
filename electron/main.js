// electron/main.js
import { app, BrowserWindow, Menu, ipcMain, dialog, shell } from 'electron';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fsPromises from 'node:fs/promises'
import fs from 'node:fs'
import * as XLSX from 'xlsx/xlsx.mjs'
// For ESM build, wire Node fs so writeFile works in Node/Electron (kept for backward compatibility)
if (typeof XLSX.set_fs === 'function') {
  XLSX.set_fs(fs)
}
import ExcelJS from 'exceljs'

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const isDev = !app.isPackaged;

function getSettingsPath() {
  if (isDev) {
    return path.join(__dirname, '..', 'src', 'settings.json')
  }
  return path.join(app.getPath('userData'), 'settings.json')
}

async function readSettings() {
  const p = getSettingsPath()
  try {
    const data = await fsPromises.readFile(p, 'utf-8')
    console.log('[settings:read]', p)
    const obj = JSON.parse(data) || {}
    const defaultRoot = path.resolve(__dirname, '..')
    // Migration: if old key exists, migrate to chosen_parent_dir
    if (typeof obj.save_location === 'string' && (!obj.chosen_parent_dir || obj.chosen_parent_dir.trim() === '')) {
      obj.chosen_parent_dir = obj.save_location
      delete obj.save_location
      try { await writeSettings(obj) } catch {}
    }
    // Ensure default chosen_parent_dir present
    if (typeof obj.chosen_parent_dir !== 'string' || obj.chosen_parent_dir.trim() === '') {
      obj.chosen_parent_dir = defaultRoot
      try { await writeSettings(obj) } catch {}
    }
    // Ensure the /compta subfolder exists so Open won't fail on first run
    try { await fsPromises.mkdir(path.join(obj.chosen_parent_dir, 'compta'), { recursive: true }) } catch {}
    return obj
  } catch (e) {
    console.warn('[settings:read] failed', p, e?.message)
    // When file missing or invalid, create a default with chosen_parent_dir at project root
    const root = path.resolve(__dirname, '..')
    const obj = { chosen_parent_dir: root }
    try { await writeSettings(obj) } catch {}
    try { await fsPromises.mkdir(path.join(root, 'compta'), { recursive: true }) } catch {}
    return obj
  }
}

async function writeSettings(obj) {
  const p = getSettingsPath()
  const json = JSON.stringify(obj ?? {}, null, 2)
  await fsPromises.mkdir(path.dirname(p), { recursive: true })
  await fsPromises.writeFile(p, json, 'utf-8')
  console.log('[settings:wrote]', p)
  return true
}

let mainWindow = null

// --- helpers for safe move/copy across devices ---
async function pathExists(p) {
  try { await fsPromises.access(p); return true } catch { return false }
}

function splitName(p) {
  const dir = path.dirname(p)
  const base = path.basename(p)
  const i = base.lastIndexOf('.')
  if (i <= 0) return { dir, name: base, ext: '' }
  return { dir, name: base.slice(0, i), ext: base.slice(i) }
}

async function uniqueDestPath(destPath) {
  if (!(await pathExists(destPath))) return destPath
  const { dir, name, ext } = splitName(destPath)
  let n = 1
  while (true) {
    const candidate = path.join(dir, `${name} (migrated ${n})${ext}`)
    if (!(await pathExists(candidate))) return candidate
    n++
  }
}

async function copyFileOrDir(src, dest) {
  const st = await fsPromises.stat(src)
  if (st.isDirectory()) {
    await fsPromises.mkdir(dest, { recursive: true })
    const entries = await fsPromises.readdir(src, { withFileTypes: true })
    for (const ent of entries) {
      const s = path.join(src, ent.name)
      const d0 = path.join(dest, ent.name)
      const d = (await pathExists(d0)) ? await uniqueDestPath(d0) : d0
      await copyFileOrDir(s, d)
    }
  } else {
    await fsPromises.mkdir(path.dirname(dest), { recursive: true })
    const finalDest = (await pathExists(dest)) ? await uniqueDestPath(dest) : dest
    await fsPromises.copyFile(src, finalDest)
  }
}

async function moveFileOrDir(src, dest) {
  try {
    await fsPromises.mkdir(path.dirname(dest), { recursive: true })
    const finalDest = (await pathExists(dest)) ? await uniqueDestPath(dest) : dest
    await fsPromises.rename(src, finalDest)
  } catch (e) {
    // Cross-device or other rename failures -> copy then remove
    if (e && (e.code === 'EXDEV' || e.code === 'EACCES' || e.code === 'EPERM')) {
      await copyFileOrDir(src, dest)
      await fsPromises.rm(src, { recursive: true, force: true })
    } else {
      throw e
    }
  }
}

function isLockError(e) {
  if (!e) return false
  const code = e.code || ''
  const msg = String(e.message || '').toLowerCase()
  return (
    code === 'EBUSY' || code === 'EPERM' || code === 'EACCES' ||
    msg.includes('being used by another process') ||
    msg.includes('permission')
  )
}

app.whenReady().then(async () => {
  // Completely remove the app menu (File/Edit/View/Window/Help)
  Menu.setApplicationMenu(null);

const { screen } = await import('electron');
const { width: screenWidth, height: screenHeight } = screen.getPrimaryDisplay().workAreaSize;
mainWindow = new BrowserWindow({
    width: Math.floor(screenWidth / 2),
    height: Math.floor(screenHeight / 2),
    // Hides the menu bar on Windows/Linux
    autoHideMenuBar: true,
  // Use the app icon from assets (PNG works in dev; for best results on Windows, provide an .ico in packaging)
  icon: path.join(__dirname, '..', 'src', 'assets', 'compta_app_logo.png'),
    webPreferences: {
    preload: path.join(__dirname, 'preload.js'),
        sandbox: true,
    },
});

  // Also ensure it can’t be shown with Alt
  mainWindow.setMenuBarVisibility(false);

  if (isDev) {
    await mainWindow.loadURL('http://localhost:5173');
  } else {
    await mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }

  // IPC handlers for settings
  ipcMain.handle('settings:read', async () => {
    return await readSettings()
  })
  ipcMain.handle('settings:write', async (_evt, data) => {
    return await writeSettings(data)
  })
  ipcMain.handle('settings:path', async () => {
    return getSettingsPath()
  })

  // Choose a directory (for save location)
  ipcMain.handle('dialog:choose-dir', async () => {
    try {
      const res = await dialog.showOpenDialog(mainWindow, {
        title: 'Choose folder',
        properties: ['openDirectory', 'createDirectory'],
      })
      if (res.canceled || !res.filePaths?.length) return null
      return res.filePaths[0]
    } catch {
      return null
    }
  })

  // Open a path in the file explorer
  ipcMain.handle('shell:open-path', async (_evt, targetPath) => {
    if (!targetPath) return false
    try {
      // Ensure directory exists when opening folders like /compta
      try { await fsPromises.mkdir(targetPath, { recursive: true }) } catch {}
      const result = await shell.openPath(targetPath)
      // openPath returns empty string on success
      return result === ''
    } catch {
      return false
    }
  })

  // Change save location: migrate /compta contents to the new location safely, then update settings
  ipcMain.handle('location:change', async (_evt, newParentDirRaw) => {
    try {
      const newParentDir = String(newParentDirRaw || '').trim()
      if (!newParentDir) return { ok: false, error: 'No destination provided' }
      const settingsObj = await readSettings()
      const oldParentDir = String(settingsObj?.chosen_parent_dir || '').trim()
      const oldResolved = oldParentDir ? path.resolve(oldParentDir) : ''
      const newResolved = path.resolve(newParentDir)

      const oldCompta = oldResolved ? path.join(oldResolved, 'compta') : ''
      const newCompta = path.join(newResolved, 'compta')
      await fsPromises.mkdir(newCompta, { recursive: true })

      let movedCount = 0
      let hadErrors = false

      if (oldResolved && oldResolved.toLowerCase() !== newResolved.toLowerCase()) {
        // Migrate contents if old /compta exists
        if (await pathExists(oldCompta)) {
          const entries = await fsPromises.readdir(oldCompta, { withFileTypes: true })
          for (const ent of entries) {
            try {
              const src = path.join(oldCompta, ent.name)
              const dest0 = path.join(newCompta, ent.name)
              await moveFileOrDir(src, dest0)
              movedCount++
            } catch (e) {
              console.error('[location:change] move failed', e?.message)
              hadErrors = true
            }
          }
          // Remove old /compta folder if empty and no errors
          if (!hadErrors) {
            try {
              const remain = await fsPromises.readdir(oldCompta)
              if (remain.length === 0) {
                await fsPromises.rm(oldCompta, { recursive: true, force: true })
              }
            } catch {}
          }
        }
      }

      // Update settings to new location
      const next = { ...settingsObj, chosen_parent_dir: newResolved }
      await writeSettings(next)
      return { ok: !hadErrors, movedCount, chosen_parent_dir: newResolved }
    } catch (e) {
      return { ok: false, error: e?.message || 'Unknown error' }
    }
  })

  // Append a row to a yearly Excel file under chosen parent dir /compta
  ipcMain.handle('excel:add-row', async (_evt, payload) => {
    try {
      const {
        chosenDir, // base directory
        dateISO,   // YYYY-MM-DD
        libelle,
        montant,
        categorie,
        typeStr,
        prelevStr,
        lang,
        headers,
        categoriesFr,
        categoriesEn,
        isExpense: isExpenseFlag,
        hasPrelevement: hasPrelevFlag,
      } = payload || {}
  const base = chosenDir || path.resolve(__dirname, '..')
      const targetDir = path.join(base, 'compta')
      await fsPromises.mkdir(targetDir, { recursive: true })

      const year = (dateISO || '').slice(0, 4) || String(new Date().getFullYear())
      const baseName = (String(lang).toLowerCase() === 'en') ? 'Accounting' : 'Compta'
      const otherBase = baseName === 'Compta' ? 'Accounting' : 'Compta'
      const filePath = path.join(targetDir, `${baseName}_${year}.xlsx`)
      const oldLangPath = path.join(targetDir, `${otherBase}_${year}.xlsx`)
      // If switching language and the old-language file exists while the new one doesn't, rename it
      try {
        if (!(await pathExists(filePath)) && await pathExists(oldLangPath)) {
          await moveFileOrDir(oldLangPath, filePath)
        }
      } catch {}

      // Safe write helper: write to temp then replace
      const safeReplaceWithExcelJS = async (workbook) => {
        const tmp = filePath + '.tmp'
        try { await fsPromises.rm(tmp, { force: true }) } catch {}
        await workbook.xlsx.writeFile(tmp)
        try {
          await fsPromises.rename(tmp, filePath)
        } catch (e) {
          if (e && e.code === 'EEXIST') {
            try { await fsPromises.rm(filePath, { force: true }) } catch {}
            await fsPromises.rename(tmp, filePath)
          } else if (isLockError(e)) {
            try { await fsPromises.rm(tmp, { force: true }) } catch {}
            const err = new Error('FILE_LOCKED')
            err.code = 'FILE_LOCKED'
            throw err
          } else {
            throw e
          }
        }
      }

      const appendWithExcelJS = async () => {
        const wb = new ExcelJS.Workbook()
        let ws
        if (await pathExists(filePath)) {
          await wb.xlsx.readFile(filePath)
          ws = wb.getWorksheet('Transactions') || wb.worksheets[0]
        }
        const hdr = Array.isArray(headers) && headers.length === 6
          ? headers
          : (String(lang).toLowerCase() === 'en'
            ? ['Date', 'Label', 'Amount', 'Category', 'Type', 'Direct debit']
            : ['Date', 'Libellé', 'Montant', 'Catégorie', 'Type', 'Prélèvement'])
        if (!ws) {
          ws = wb.addWorksheet('Transactions')
          ws.addRow(hdr)
        }
        // Ensure column widths (1..6) are set to 20 and align right + vertically center
        for (let c = 1; c <= 6; c++) {
          try {
            const col = ws.getColumn(c)
            col.width = 20
            col.alignment = { horizontal: 'right', vertical: 'middle' }
          } catch {}
        }
        // Stats columns on the same sheet: H (30, left) and I (20, right)
        try { const colH = ws.getColumn(8); colH.width = 30; colH.alignment = { horizontal: 'left', vertical: 'middle' } } catch {}
        try { const colI = ws.getColumn(9); colI.width = 20; colI.alignment = { horizontal: 'right', vertical: 'middle' } } catch {}
  // Excel displays row height smaller than the point value written by ExcelJS (~0.8x).
  // To achieve an on-screen height of ~20 in Excel UI, set ~25pt in the file.
  const TARGET_UI_HEIGHT = 20
  const POINTS_PER_UI = 1.25 // 20 UI ~= 25pt
  const ROW_HEIGHT_PT = Math.round(TARGET_UI_HEIGHT * POINTS_PER_UI * 10) / 10 // 25.0
  try { ws.properties.defaultRowHeight = ROW_HEIGHT_PT } catch {}
        const headerRow = ws.getRow(1)
        // Force header text to current language
        for (let c = 1; c <= 6; c++) {
          try { headerRow.getCell(c).value = hdr[c - 1] } catch {}
        }
  headerRow.font = { bold: true, size: 14 }
  headerRow.alignment = { horizontal: 'right', vertical: 'middle' }
  try { headerRow.height = ROW_HEIGHT_PT } catch {}
        headerRow.commit?.()
        // Write the statistics block in columns H and I on the same sheet
        const statsLabels = (String(lang).toLowerCase() === 'en')
          ? ['Statistics','Current account balance','Savings balance','Expense count','Income count','Total expenses amount','Total income amount','Direct debits count','Total direct debits amount']
          : ['Statistiques','Solde Compte Courant','Solde Épargne','Nombre Sorties','Nombre Entrées','Montant Total Sorties','Montant Total Entrées','Nombre Prélèvements','Montant Total Prélèvements']
        for (let r = 1; r <= statsLabels.length; r++) {
          try {
            const hcell = ws.getCell(r, 8)
            hcell.value = statsLabels[r - 1]
            hcell.alignment = { horizontal: 'left', vertical: 'middle' }
            if (r === 1) hcell.font = { ...(hcell.font || {}), bold: true, size: 14 }
          } catch {}
          try {
            const icell = ws.getCell(r, 9)
            if (icell.value == null) icell.value = ''
            icell.alignment = { horizontal: 'right', vertical: 'middle' }
          } catch {}
        }
        // No queue flush; user will close Excel and retry
        // Translate existing values in Category/Type/Prelevement to current language
        const toEN = String(lang).toLowerCase() === 'en'
        const catsFR = Array.isArray(categoriesFr) ? categoriesFr : []
        const catsEN = Array.isArray(categoriesEn) ? categoriesEn : []
        const translateByIndex = (val, fromArr, toArr) => {
          if (typeof val !== 'string') return val
          const idx = fromArr.findIndex(x => String(x).toLowerCase() === val.toLowerCase())
          return (idx >= 0 && idx < toArr.length) ? toArr[idx] : val
        }
        const mapType = (v) => {
          const s = String(v || '').toLowerCase()
          if (toEN) return (s === 'entrée') ? 'Income' : (s === 'sortie' ? 'Expense' : v)
          return (s === 'income') ? 'Entrée' : (s === 'expense' ? 'Sortie' : v)
        }
        const mapPrelev = (v) => {
          const s = String(v || '').toLowerCase()
          if (toEN) return (s === 'oui') ? 'Yes' : (s === 'non' ? 'No' : v)
          return (s === 'yes') ? 'Oui' : (s === 'no' ? 'Non' : v)
        }
        for (let r = 2; r <= ws.rowCount; r++) {
          const catCell = ws.getCell(r, 4)
          const typeCell = ws.getCell(r, 5)
          const prevCell = ws.getCell(r, 6)
          if (typeof catCell.value === 'string') {
            catCell.value = toEN
              ? translateByIndex(catCell.value, catsFR, catsEN)
              : translateByIndex(catCell.value, catsEN, catsFR)
          }
          if (typeof typeCell.value === 'string') typeCell.value = mapType(typeCell.value)
          if (typeof prevCell.value === 'string') prevCell.value = mapPrelev(prevCell.value)
        }

        // Compose new row translated to current language
        const outCategory = typeof categorie === 'string'
          ? (toEN ? translateByIndex(categorie, catsFR, catsEN) : translateByIndex(categorie, catsEN, catsFR))
          : (categorie ?? '')
        const outType = mapType(typeStr)
        const outPrelev = mapPrelev(prelevStr)

        // Find next transaction row ignoring any content in H/I
        const findLastTxRow = () => {
          let last = 1
          const maxr = Math.max(ws.rowCount, 100)
          for (let r = 2; r <= maxr; r++) {
            let has = false
            for (let c = 1; c <= 6; c++) {
              const v = ws.getCell(r, c).value
              if (v !== undefined && v !== null && !(typeof v === 'string' && v === '')) { has = true; break }
            }
            if (has) last = r
          }
          return last
        }
        const nextRowIdx = Math.max(2, findLastTxRow() + 1)
        // Write cells A..F at nextRowIdx
        try {
          ws.getCell(nextRowIdx, 1).value = dateISO
          ws.getCell(nextRowIdx, 2).value = libelle ?? ''
          ws.getCell(nextRowIdx, 3).value = Number(montant ?? 0)
          ws.getCell(nextRowIdx, 4).value = outCategory
          ws.getCell(nextRowIdx, 5).value = outType
          ws.getCell(nextRowIdx, 6).value = outPrelev
        } catch {}
        // Ensure the just-added row is right aligned
        const dataRow = ws.getRow(nextRowIdx)
        for (let c = 1; c <= 6; c++) {
          try { dataRow.getCell(c).alignment = { horizontal: 'right', vertical: 'middle' } } catch {}
        }
        try { dataRow.height = ROW_HEIGHT_PT } catch {}
        dataRow.commit?.()
  // Apply row colors similar to Excel conditional formatting palette (light fill + dark text)
  const RED_FILL = 'FFFFC7CE'     // #FFC7CE
  const RED_TEXT = 'FF9C0006'     // #9C0006
  const GREEN_FILL = 'FFC6EFCE'   // #C6EFCE
  const GREEN_TEXT = 'FF006100'   // #006100
  const YELLOW_FILL = 'FFFFF2CC'  // #FFF2CC
  const YELLOW_TEXT = 'FF9C5700'  // #9C5700
        const applyFill = (row, fillColor, fontColor) => {
          if (!row) return
          for (let c = 1; c <= 6; c++) {
            try {
              const cell = row.getCell(c)
              cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: fillColor } }
              if (fontColor) cell.font = { ...(cell.font || {}), color: { argb: fontColor } }
            } catch {}
          }
          row.commit?.()
        }
        // Color all existing data rows based on current strings and set height (only rows with values in A..F)
        const lastTxRow = (() => {
          let last = 1
          for (let r = 2; r <= Math.max(ws.rowCount, nextRowIdx); r++) {
            let has = false
            for (let c = 1; c <= 6; c++) {
              const v = ws.getCell(r, c).value
              if (v !== undefined && v !== null && !(typeof v === 'string' && v === '')) { has = true; break }
            }
            if (has) last = r
          }
          return last
        })()
        for (let r = 2; r <= lastTxRow; r++) {
          const row = ws.getRow(r)
          try { row.height = ROW_HEIGHT_PT } catch {}
          // Ensure vertical middle alignment for all cells in data rows
          for (let c = 1; c <= 6; c++) {
            try {
              row.getCell(c).alignment = { horizontal: 'right', vertical: 'middle' }
            } catch {}
          }
          const typeV = String(row.getCell(5)?.value ?? '').toLowerCase()
          const prevV = String(row.getCell(6)?.value ?? '').toLowerCase()
          const isPrev = (prevV === 'oui' || prevV === 'yes')
          const isExp = (typeV === 'sortie' || typeV === 'expense')
          const isEnt = (typeV === 'entrée' || typeV === 'income')
          if (isPrev) applyFill(row, YELLOW_FILL, YELLOW_TEXT)
          else if (isExp) applyFill(row, RED_FILL, RED_TEXT)
          else if (isEnt) applyFill(row, GREEN_FILL, GREEN_TEXT)
        }
        await safeReplaceWithExcelJS(wb)
      }

      try {
        await appendWithExcelJS()
        return { ok: true, filePath }
      } catch (exjsErr) {
        console.warn('[excel:add-row] ExcelJS failed, falling back to SheetJS', exjsErr?.message)
        // Fallback to SheetJS
        let wb, ws
        const hdr = Array.isArray(headers) && headers.length === 6
          ? headers
          : (String(lang).toLowerCase() === 'en'
            ? ['Date', 'Label', 'Amount', 'Category', 'Type', 'Direct debit']
            : ['Date', 'Libellé', 'Montant', 'Catégorie', 'Type', 'Prélèvement'])
        try {
          const ab = await fsPromises.readFile(filePath)
          wb = XLSX.read(ab)
          const name = wb.SheetNames[0] || 'Transactions'
          ws = wb.Sheets[name]
          if (!ws) {
            ws = XLSX.utils.aoa_to_sheet([])
            XLSX.utils.book_append_sheet(wb, ws, 'Transactions')
          }
        } catch {
          wb = XLSX.utils.book_new()
          ws = XLSX.utils.aoa_to_sheet([ hdr ])
          XLSX.utils.book_append_sheet(wb, ws, 'Transactions')
        }
        // Force header text to current language in SheetJS path as well
        try {
          for (let c = 0; c < 6; c++) {
            const addr = XLSX.utils.encode_cell({ c, r: 0 })
            ws[addr] = ws[addr] || { t: 's', v: '' }
            ws[addr].t = 's'
            ws[addr].v = hdr[c]
          }
          // Ensure ref covers at least up to I9 for the stats block on the same sheet
          const desiredRef = 'A1:I9'
          if (!ws['!ref']) ws['!ref'] = desiredRef
          else {
            const r1 = XLSX.utils.decode_range(ws['!ref'])
            const r2 = XLSX.utils.decode_range(desiredRef)
            const merged = {
              s: { c: Math.min(r1.s.c, r2.s.c), r: Math.min(r1.s.r, r2.s.r) },
              e: { c: Math.max(r1.e.c, r2.e.c), r: Math.max(r1.e.r, r2.e.r) },
            }
            ws['!ref'] = XLSX.utils.encode_range(merged)
          }
        } catch {}
        // Set column widths: A..F = 20, H = 30, I = 20
        try {
          const cols = Array.from({ length: 9 }, (_, idx) => {
            if (idx === 7) return { wch: 30 } // H
            if (idx === 8) return { wch: 20 } // I
            return { wch: 20 }
          })
          ws['!cols'] = cols
        } catch {}
        // Translate existing rows in D/E/F
        try {
          const toEN = String(lang).toLowerCase() === 'en'
          const catsFR = Array.isArray(categoriesFr) ? categoriesFr : []
          const catsEN = Array.isArray(categoriesEn) ? categoriesEn : []
          const translateByIndex = (val, fromArr, toArr) => {
            if (typeof val !== 'string') return val
            const idx = fromArr.findIndex(x => String(x).toLowerCase() === val.toLowerCase())
            return (idx >= 0 && idx < toArr.length) ? toArr[idx] : val
          }
          const mapType = (v) => {
            const s = String(v || '').toLowerCase()
            if (toEN) return (s === 'entrée') ? 'Income' : (s === 'sortie' ? 'Expense' : v)
            return (s === 'income') ? 'Entrée' : (s === 'expense' ? 'Sortie' : v)
          }
          const mapPrelev = (v) => {
            const s = String(v || '').toLowerCase()
            if (toEN) return (s === 'oui') ? 'Yes' : (s === 'non' ? 'No' : v)
            return (s === 'yes') ? 'Oui' : (s === 'no' ? 'Non' : v)
          }
          const range = XLSX.utils.decode_range(ws['!ref'] || 'A1:F1')
          for (let r = Math.max(1, range.s.r + 1); r <= range.e.r; r++) {
            const catAddr = XLSX.utils.encode_cell({ c: 3, r })
            const typeAddr = XLSX.utils.encode_cell({ c: 4, r })
            const prevAddr = XLSX.utils.encode_cell({ c: 5, r })
            if (ws[catAddr] && typeof ws[catAddr].v === 'string') {
              ws[catAddr].v = toEN
                ? translateByIndex(ws[catAddr].v, catsFR, catsEN)
                : translateByIndex(ws[catAddr].v, catsEN, catsFR)
            }
            if (ws[typeAddr] && typeof ws[typeAddr].v === 'string') {
              ws[typeAddr].v = mapType(ws[typeAddr].v)
            }
            if (ws[prevAddr] && typeof ws[prevAddr].v === 'string') {
              ws[prevAddr].v = mapPrelev(ws[prevAddr].v)
            }
          }
        } catch {}
        // Write stats labels in H1..H9 and ensure I1..I9 exist
        try {
          const statsH = (String(lang).toLowerCase() === 'en')
            ? ['Statistics','Current account balance','Savings balance','Expense count','Income count','Total expenses amount','Total income amount','Direct debits count','Total direct debits amount']
            : ['Statistiques','Solde Compte Courant','Solde Épargne','Nombre Sorties','Nombre Entrées','Montant Total Sorties','Montant Total Entrées','Nombre Prélèvements','Montant Total Prélèvements']
          for (let r = 0; r < statsH.length; r++) {
            const hAddr = XLSX.utils.encode_cell({ c: 7, r })
            ws[hAddr] = ws[hAddr] || { t: 's', v: '' }
            ws[hAddr].t = 's'
            ws[hAddr].v = statsH[r]
            const iAddr = XLSX.utils.encode_cell({ c: 8, r })
            if (!ws[iAddr]) ws[iAddr] = { t: 's', v: '' }
          }
        } catch {}
        // Append new translated row
        const toEN2 = String(lang).toLowerCase() === 'en'
        const catsFR2 = Array.isArray(categoriesFr) ? categoriesFr : []
        const catsEN2 = Array.isArray(categoriesEn) ? categoriesEn : []
        const translateByIndex2 = (val, fromArr, toArr) => {
          if (typeof val !== 'string') return val
          const idx = fromArr.findIndex(x => String(x).toLowerCase() === val.toLowerCase())
          return (idx >= 0 && idx < toArr.length) ? toArr[idx] : val
        }
        const mapType2 = (v) => {
          const s = String(v || '').toLowerCase()
          if (toEN2) return (s === 'entrée') ? 'Income' : (s === 'sortie' ? 'Expense' : v)
          return (s === 'income') ? 'Entrée' : (s === 'expense' ? 'Sortie' : v)
        }
        const mapPrelev2 = (v) => {
          const s = String(v || '').toLowerCase()
          if (toEN2) return (s === 'oui') ? 'Yes' : (s === 'non' ? 'No' : v)
          return (s === 'yes') ? 'Oui' : (s === 'no' ? 'Non' : v)
        }
        const outCategory2 = typeof categorie === 'string'
          ? (toEN2 ? translateByIndex2(categorie, catsFR2, catsEN2) : translateByIndex2(categorie, catsEN2, catsFR2))
          : (categorie ?? '')
        const outType2 = mapType2(typeStr)
        const outPrelev2 = mapPrelev2(prelevStr)
        const row = [
          dateISO,
          libelle ?? '',
          Number(montant ?? 0),
          outCategory2,
          outType2,
          outPrelev2
        ]
        // Append in the next transaction row (ignore stats in H/I)
        try {
          const ref = XLSX.utils.decode_range(ws['!ref'] || 'A1:I9')
          let lastData = 0
          for (let r = 1; r <= ref.e.r; r++) {
            let has = false
            for (let c = 0; c < 6; c++) {
              const addr = XLSX.utils.encode_cell({ c, r })
              const cell = ws[addr]
              if (cell && cell.v !== undefined && cell.v !== null && String(cell.v) !== '') { has = true; break }
            }
            if (has) lastData = r
          }
          const origin = { r: Math.max(1, lastData + 1), c: 0 }
          XLSX.utils.sheet_add_aoa(ws, [row], { origin })
        } catch {
          XLSX.utils.sheet_add_aoa(ws, [row], { origin: -1 })
        }
        // Adjust row heights (SheetJS path): aim for ~20 in Excel UI => ~24–25pt in file
        try {
          const range = XLSX.utils.decode_range(ws['!ref'] || 'A1:I9')
          const rowCount = range.e.r + 1
          const rows = new Array(rowCount)
          const TARGET_UI_HEIGHT = 20
          const POINTS_PER_UI = 1.25
          const ROW_HEIGHT_PT = Math.round(TARGET_UI_HEIGHT * POINTS_PER_UI * 10) / 10 // ~25.0
          if (rowCount >= 1) rows[0] = { hpt: ROW_HEIGHT_PT }
          for (let r = 1; r < rowCount; r++) rows[r] = { hpt: ROW_HEIGHT_PT }
          ws['!rows'] = rows
        } catch {}
        // Create or update a separate Stats sheet in fallback path
        try {
          const statsName = (String(lang).toLowerCase() === 'en') ? 'Statistics' : 'Statistiques'
          let wsStats = wb.Sheets[statsName]
          if (!wsStats) {
            wsStats = XLSX.utils.aoa_to_sheet([])
            XLSX.utils.book_append_sheet(wb, wsStats, statsName)
          }
          const labels = (String(lang).toLowerCase() === 'en')
            ? ['Statistics','Current account balance','Savings balance','Expense count','Income count','Total expenses amount','Total income amount','Direct debits count','Total direct debits amount']
            : ['Statistiques','Solde Compte Courant','Solde Épargne','Nombre Sorties','Nombre Entrées','Montant Total Sorties','Montant Total Entrées','Nombre Prélèvements','Montant Total Prélèvements']
          // Write A1..A9 labels and ensure B1..B9 exist (empty)
          for (let r = 0; r < labels.length; r++) {
            const a = XLSX.utils.encode_cell({ c: 0, r })
            wsStats[a] = wsStats[a] || { t: 's', v: '' }
            wsStats[a].t = 's'
            wsStats[a].v = labels[r]
            const b = XLSX.utils.encode_cell({ c: 1, r })
            if (!wsStats[b]) wsStats[b] = { t: 's', v: '' }
          }
          // Set widths A=30, B=20 and ref to at least A1:B9
          try { wsStats['!cols'] = [{ wch: 30 }, { wch: 20 }] } catch {}
          const statsRef = 'A1:B9'
          if (!wsStats['!ref']) wsStats['!ref'] = statsRef
          else {
            const r1 = XLSX.utils.decode_range(wsStats['!ref'])
            const r2 = XLSX.utils.decode_range(statsRef)
            const merged = {
              s: { c: Math.min(r1.s.c, r2.s.c), r: Math.min(r1.s.r, r2.s.r) },
              e: { c: Math.max(r1.e.c, r2.e.c), r: Math.max(r1.e.r, r2.e.r) },
            }
            wsStats['!ref'] = XLSX.utils.encode_range(merged)
          }
        } catch {}
        const tmp = filePath + '.tmp'
        try { await fsPromises.rm(tmp, { force: true }) } catch {}
        const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' })
        await fsPromises.writeFile(tmp, buf)
        try {
          await fsPromises.rename(tmp, filePath)
        } catch (e) {
          if (e && e.code === 'EEXIST') {
            try { await fsPromises.rm(filePath, { force: true }) } catch {}
            await fsPromises.rename(tmp, filePath)
          } else if (isLockError(e)) {
            try { await fsPromises.rm(tmp, { force: true }) } catch {}
            const err = new Error('FILE_LOCKED')
            err.code = 'FILE_LOCKED'
            throw err
          } else {
            throw e
          }
        }
        return { ok: true, filePath, styled: false }
      }
    } catch (e) {
      console.error('excel:add-row failed', e)
      if (e && (e.code === 'FILE_LOCKED' || e.message === 'FILE_LOCKED')) {
        return { ok: false, errorCode: 'FILE_LOCKED', error: 'Excel has the file open. Please close it and try again.' }
      }
      return { ok: false, error: e?.message }
    }
  })
});
