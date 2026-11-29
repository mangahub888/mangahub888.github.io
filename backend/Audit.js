/**
 * Audit.js — Reliable writes (flush + verify) + AuditLog change history.
 * Sheet "AuditLog" columns: logId, timestamp, action, targetId, mangaTitle, chapter, field, oldValue, newValue, actor, note
 */

const AUDIT_SHEET_NAME = 'AuditLog';
const AUDIT_HEADERS = ['logId', 'timestamp', 'action', 'targetId', 'mangaTitle', 'chapter', 'field', 'oldValue', 'newValue', 'actor', 'note'];
const AUDIT_MAX_ENTRIES_PER_CALL = 3000;
const AUDIT_MAX_VALUE_LEN = 2000;

// Sheets to snapshot per audited action (each snapshot is diffed before/after the write)
const AUDIT_QUEUE_SHEETS_ = ['WorkQueue', 'MangaList']; // literals: Audit.js may load before Code.js
const AUDITED_ACTIONS_ = {
  ADD_QUEUE: AUDIT_QUEUE_SHEETS_,
  UPDATE_QUEUE_STEP: AUDIT_QUEUE_SHEETS_,
  BULK_UPDATE_QUEUE_STEP: AUDIT_QUEUE_SHEETS_,
  UPDATE_FULL_QUEUE_ITEM: AUDIT_QUEUE_SHEETS_,
  DELETE_QUEUE_ITEM: AUDIT_QUEUE_SHEETS_,
  COMPLETE_MANGA_OCR: AUDIT_QUEUE_SHEETS_,
  COMPLETE_EXPORT_PSD: AUDIT_QUEUE_SHEETS_,
  ADD_MANGA: ['MangaList'],
  UPDATE_MANGA: ['MangaList'],
  DELETE_MANGA: ['MangaList', 'WorkQueue'],
  BATCH_UPDATE_MANGA_DOC_LINKS: ['MangaList'],
  BATCH_UPDATE_MANGA_PLATFORMS: ['MangaList'],
  BATCH_UPDATE_MANGA_PLATFORM_URLS: ['MangaList'],
  ADD_TEAM_MEMBER: ['TeamMembers'],
  UPDATE_TEAM_MEMBER: ['TeamMembers'],
  DELETE_TEAM_MEMBER: ['TeamMembers'],
  SUBMIT_PAYOUT_CLAIM: ['PayoutClaims'],
  UPDATE_PAYOUT_CLAIM_STATUS: ['PayoutClaims'],
  UPDATE_PAYOUT_CLAIM: ['PayoutClaims']
};

// ---------- Data version (cheap change-detection for clients) ----------
const DATA_VERSION_PROP_ = 'DATA_VERSION';

// Actions that mutate shared sheets (non-audited ones included). Audited actions are added automatically.
const DATA_WRITE_ACTIONS_ = {
  INIT_SHEETS: 1, BATCH_SET_PRATCHAYA_SKIP: 1, BATCH_SET_KIKKUK_OCR_SKIP: 1, BATCH_SET_KIKKUK_PENDING_EXTRACT_SKIP: 1,
  BATCH_SET_DEFAULT_TRANSLATOR_RE: 1, BATCH_SET_DEFAULT_TYPESETTER_TILLY: 1, BATCH_SET_DEFAULT_PUBLISHER_POSTER: 1,
  BATCH_SET_DEFAULT_KIKKUK_EXTRACTOR: 1, CLEANUP_OCR_WORKLINKS: 1, PROCESS_AUTO_QUEUE: 1, MOVE_PENDING_QUEUE: 1,
  ADD_BUDGET_PAYEE: 1, UPDATE_BUDGET_PAYEE: 1, DELETE_BUDGET_PAYEE: 1, ADD_BUDGET_TRANSACTION: 1,
  UPDATE_BUDGET_TRANSACTION: 1, DELETE_BUDGET_TRANSACTION: 1, SYNC_PAID_CLAIMS_TO_BUDGET: 1,
  ADD_MANGA_SALE: 1, BULK_ADD_MANGA_SALES: 1, DELETE_MANGA_SALE: 1, CLEAR_MANGA_SALES: 1,
  CLEAR_ALL_PLATFORM_SHEETS: 1, CLEAR_GROWTH_DATA: 1, CALCULATE_AND_SYNC_MONTHLY_MANGA_SALES: 1,
  SYNC_MONTHLY_MANGA_SALES: 1, CALCULATE_MONTHLY_P_L: 1, SYNC_AND_CALCULATE_MONTHLY_PL: 1,
  ADD_RAW_TRACKER: 1, UPDATE_RAW_TRACKER: 1, DELETE_RAW_TRACKER: 1, IMPORT_FROM_MANGA_LIST: 1,
  SYNC_SINGLE_RAW_TRACKER: 1, CHECK_ALL_RAW_TRACKERS: 1, COMPLETE_RAW_TRACKER_CHAPTER: 1,
  SAVE_PROJECT_IDEAS_DATA: 1, SYNC_PSD_FROM_DRIVE: 1, SYNC_OCR_FROM_DRIVE: 1,
  SAVE_KAIREW_GROWTH_DATA: 1, SAVE_CHAPLY_GROWTH_DATA: 1, SAVE_READREALM_GROWTH_DATA: 1
};

function isDataWriteAction_(action) {
  return !!(DATA_WRITE_ACTIONS_[action] || AUDITED_ACTIONS_[action]);
}

/** Fast read: one Script Property, no sheet access. */
function getDataVersion_() {
  try {
    const raw = PropertiesService.getScriptProperties().getProperty(DATA_VERSION_PROP_);
    if (raw) {
      const o = JSON.parse(raw);
      return { version: Number(o.version) || 0, updatedAt: o.updatedAt || '', actor: o.actor || '', action: o.action || '' };
    }
  } catch (e) { console.error('getDataVersion_ failed', e); }
  return { version: 0, updatedAt: '', actor: '', action: '' };
}

/** Bump version (counter+1). Must run after flush(). Never throws. */
function bumpDataVersion_(action, actor) {
  try {
    try { SpreadsheetApp.flush(); } catch (fe) { console.error(fe); }
    const cur = getDataVersion_();
    const next = { version: cur.version + 1, updatedAt: new Date().toISOString(), actor: actor || 'Unknown', action: action || '' };
    PropertiesService.getScriptProperties().setProperty(DATA_VERSION_PROP_, JSON.stringify(next));
    return next;
  } catch (e) {
    console.error('bumpDataVersion_ failed', e);
    return getDataVersion_();
  }
}

// ---------- Snapshot / diff ----------
function auditNorm_(v) {
  if (v === null || v === undefined) return '';
  if (Object.prototype.toString.call(v) === '[object Date]') {
    return isNaN(v.getTime()) ? '' : v.toISOString();
  }
  let s = String(v);
  if (s.length > AUDIT_MAX_VALUE_LEN) s = s.substring(0, AUDIT_MAX_VALUE_LEN) + '…';
  return s;
}

function auditSnapshot_(sheetName) {
  const sheet = getSpreadsheet().getSheetByName(sheetName);
  if (!sheet || sheet.getLastRow() < 1 || sheet.getLastColumn() < 1) return null;
  const values = sheet.getDataRange().getValues();
  const headers = values[0].map(function (h) { return String(h).toLowerCase().trim(); });
  const rows = {};
  const order = [];
  for (let i = 1; i < values.length; i++) {
    const id = auditNorm_(values[i][0]).trim();
    if (!id || rows[id]) continue;
    rows[id] = values[i].map(auditNorm_);
    order.push(id);
  }
  return { name: sheetName, headers: headers, rows: rows, order: order };
}

function beginAuditedWrite_(action, payload) {
  const ctx = { action: action, snaps: {}, actor: auditActor_(payload) };
  try {
    AUDITED_ACTIONS_[action].forEach(function (name) { ctx.snaps[name] = auditSnapshot_(name); });
  } catch (e) {
    console.error('audit snapshot (before) failed', e);
    ctx.snapFailed = true;
  }
  return ctx;
}

function auditActor_(payload) {
  const p = payload || {};
  const a = p.actor || p.updatedBy || p.editor || p.username;
  return a ? String(a).trim() || 'Unknown' : 'Unknown';
}

/**
 * Compare snapshots, write audit entries (never throws), verify the save, flush, bump data version.
 * Returns the (possibly replaced) result.
 */
function finishAuditedWrite_(ctx, payload, result) {
  let finalResult = result;
  try {
    try { SpreadsheetApp.flush(); } catch (fe) { console.error(fe); }
    if (!ctx.snapFailed) {
      const entries = [];
      let mangaTitles = {};
      const after = {};
      Object.keys(ctx.snaps).forEach(function (name) { after[name] = auditSnapshot_(name); });

      // mangaId -> title lookup (prefer after snapshot, fall back to before)
      [after['MangaList'], ctx.snaps['MangaList']].forEach(function (snap) {
        if (!snap) return;
        const nIdx = snap.headers.indexOf('manganame');
        snap.order.forEach(function (id) {
          if (mangaTitles[id] === undefined && nIdx >= 0) mangaTitles[id] = snap.rows[id][nIdx];
        });
      });

      Object.keys(ctx.snaps).forEach(function (name) {
        const b = ctx.snaps[name];
        const a = after[name];
        const hdrs = (a || b || {}).headers || [];
        if (!hdrs.length) return;
        const bRows = b ? b.rows : {};
        const aRows = a ? a.rows : {};
        const ids = [];
        (b ? b.order : []).forEach(function (id) { ids.push(id); });
        (a ? a.order : []).forEach(function (id) { if (!bRows[id]) ids.push(id); });

        ids.forEach(function (id) {
          const br = bRows[id];
          const ar = aRows[id];
          if (br && ar && br.join('\u0001') === ar.join('\u0001')) return;
          const row = ar || br;
          const midIdx = hdrs.indexOf('mangaid');
          const chIdx = hdrs.indexOf('chapter');
          const mangaId = name === SHEET_NAME ? id : (midIdx >= 0 ? row[midIdx] : '');
          const title = (name === SHEET_NAME ? (row[hdrs.indexOf('manganame')] || '') : '') || mangaTitles[mangaId] ||
            (hdrs.indexOf('manganame') >= 0 ? row[hdrs.indexOf('manganame')] : '') || '';
          const chapter = chIdx >= 0 ? row[chIdx] : '';
          const note = 'sheet=' + name + (!br ? '; row added' : (!ar ? '; row deleted' : ''));
          for (let c = 1; c < hdrs.length; c++) {
            const ov = br ? br[c] : '';
            const nv = ar ? ar[c] : '';
            if (ov === nv) continue;
            entries.push({
              action: ctx.action, targetId: id, mangaTitle: title, chapter: chapter,
              field: hdrs[c], oldValue: ov, newValue: nv, actor: ctx.actor, note: note
            });
          }
          if (!br || !ar) {
            // ensure row-level add/delete is always recorded even if all other fields are empty
            if (!entries.length || entries[entries.length - 1].targetId !== id) {
              entries.push({ action: ctx.action, targetId: id, mangaTitle: title, chapter: chapter,
                field: '(row)', oldValue: br ? 'exists' : '', newValue: ar ? 'exists' : '', actor: ctx.actor, note: note });
            }
          }
        });
      });

      // Verify the requested save really landed (UPDATE_QUEUE_STEP)
      if (ctx.action === 'UPDATE_QUEUE_STEP' && result && !result.error && payload && payload.queueId && payload.step && payload.status !== undefined) {
        const qa = after[QUEUE_SHEET_NAME];
        if (qa) {
          const col = qa.headers.indexOf(String(payload.step).toLowerCase() + 'status');
          const row = qa.rows[String(payload.queueId).trim()];
          if (col >= 0 && row && row[col] !== String(payload.status)) {
            finalResult = { error: 'บันทึกไม่สำเร็จ: ค่าในชีตไม่ตรงกับที่ส่งมา (' + payload.step + ' ต้องเป็น "' + payload.status + '" แต่เป็น "' + row[col] + '") กรุณาลองใหม่' };
            entries.push({ action: ctx.action, targetId: String(payload.queueId), mangaTitle: '', chapter: '', field: 'VERIFY_FAILED',
              oldValue: String(payload.status), newValue: row[col], actor: ctx.actor, note: 'save verification mismatch' });
          }
        }
      }

      if (result && result.error) {
        entries.push({ action: ctx.action, targetId: String((payload && (payload.queueId || payload.id || payload.claimId)) || ''), mangaTitle: '', chapter: '',
          field: 'ERROR', oldValue: '', newValue: String(result.error).substring(0, AUDIT_MAX_VALUE_LEN), actor: ctx.actor, note: 'action failed' });
      }

      appendAuditLogs(entries);
    }
  } catch (e) {
    console.error('Audit processing failed (save unaffected):', e);
  } finally {
    try {
      if (!(finalResult && finalResult.error)) ctx.dataVersion = bumpDataVersion_(ctx.action, ctx.actor);
    } catch (e3) { console.error(e3); }
  }
  return finalResult;
}

// ---------- AuditLog sheet ----------
function getAuditSheet_() {
  const ss = getSpreadsheet();
  let sheet = ss.getSheetByName(AUDIT_SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(AUDIT_SHEET_NAME);
    sheet.getRange(1, 1, 1, AUDIT_HEADERS.length).setValues([AUDIT_HEADERS])
      .setFontWeight('bold').setBackground('#4f46e5').setFontColor('#ffffff');
    sheet.getRange(2, 1, sheet.getMaxRows() - 1, AUDIT_HEADERS.length).setNumberFormat('@');
    sheet.setFrozenRows(1);
  }
  return sheet;
}

/**
 * Append audit entries. Never throws. entries: [{action,targetId,mangaTitle,chapter,field,oldValue,newValue,actor,note}]
 */
function appendAuditLogs(entries) {
  try {
    if (!entries || !entries.length) return;
    let list = entries;
    if (list.length > AUDIT_MAX_ENTRIES_PER_CALL) {
      list = list.slice(0, AUDIT_MAX_ENTRIES_PER_CALL);
      list.push({ action: list[0].action, targetId: '', field: '(truncated)', note: 'dropped ' + (entries.length - AUDIT_MAX_ENTRIES_PER_CALL) + ' entries', actor: list[0].actor });
    }
    const ts = Utilities.formatDate(new Date(), 'Asia/Bangkok', "yyyy-MM-dd'T'HH:mm:ss");
    const rows = list.map(function (en) {
      return [
        Utilities.getUuid().replace(/-/g, '').substring(0, 12), ts,
        auditNorm_(en.action), auditNorm_(en.targetId), auditNorm_(en.mangaTitle), auditNorm_(en.chapter),
        auditNorm_(en.field), auditNorm_(en.oldValue), auditNorm_(en.newValue),
        auditNorm_(en.actor || 'Unknown') || 'Unknown', auditNorm_(en.note)
      ];
    });
    const sheet = getAuditSheet_();
    const start = sheet.getLastRow() + 1;
    if (start + rows.length - 1 > sheet.getMaxRows()) {
      sheet.insertRowsAfter(sheet.getMaxRows(), rows.length + 1000);
      sheet.getRange(start, 1, rows.length + 1000, AUDIT_HEADERS.length).setNumberFormat('@');
    }
    sheet.getRange(start, 1, rows.length, AUDIT_HEADERS.length).setValues(rows);
  } catch (e) {
    console.error('appendAuditLogs failed (ignored):', e);
  }
}

/** payload: { qid?, limit? (default 100), search? } -> newest first */
function getAuditLogs_(payload) {
  const p = payload || {};
  const limit = Math.max(1, Math.min(parseInt(p.limit, 10) || 100, 2000));
  const qid = p.qid !== undefined && p.qid !== null ? String(p.qid).trim() : '';
  const search = p.search ? String(p.search).toLowerCase().trim() : '';
  const sheet = getSpreadsheet().getSheetByName(AUDIT_SHEET_NAME);
  if (!sheet || sheet.getLastRow() < 2) return [];
  const values = sheet.getRange(2, 1, sheet.getLastRow() - 1, AUDIT_HEADERS.length).getValues();
  const out = [];
  for (let i = values.length - 1; i >= 0 && out.length < limit; i--) {
    const r = values[i];
    if (qid && String(r[3]).trim() !== qid) continue;
    if (search && r.join(' ').toLowerCase().indexOf(search) === -1) continue;
    const o = {};
    AUDIT_HEADERS.forEach(function (h, idx) { o[h] = r[idx] === null || r[idx] === undefined ? '' : String(r[idx]); });
    out.push(o);
  }
  return out;
}
