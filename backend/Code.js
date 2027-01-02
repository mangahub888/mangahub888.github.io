/**
 * Google Apps Script Core JSON API Backend for MangaHub Management System
 * Connected to Google Sheet: 1u3bKrBok0dwhgT_m7FHV_fhXX5mlspitWFiWv3g4B7A
 */

const SPREADSHEET_ID = '1u3bKrBok0dwhgT_m7FHV_fhXX5mlspitWFiWv3g4B7A';
const SHEET_NAME = 'MangaList';
const QUEUE_SHEET_NAME = 'WorkQueue';
const TEAM_SHEET_NAME = 'TeamMembers';
const BUDGET_PAYEE_SHEET_NAME = 'BudgetPayees';
const BUDGET_TRANSACTION_SHEET_NAME = 'BudgetTransactions';
const MANGA_SALES_SHEET_NAME = 'MangaSales';
/**
 * Global Fallback Dictionary for unlisted/historical Manga IDs
 */
const KNOWN_MANGA_ID_MAP = {
  '18': 'ก๊อบลินกระจอกอย่างข้าจะไปสู่เทพก๊อบลินให้ดู!',
  '20': 'ยอดหมอเหนือภพ',
  '31': 'สีชาด',
  '33': 'เกมเปลี่ยนโลกของช่างเหล็กในตำนาน',
  '43': 'ชาวนา',
  '48': 'เลือดหยดเดียวชั่วนิรันดร์',
  '49': 'วันต้องสาปแห่งพันธนาการโลก',
  '50': 'บังเกอร์',
  '51': 'จ้าวสายฟ้าเกิดใหม่ในฐานะสตรีมเมอร์',
  '55': 'Mr. Warː The Ultimate Ex-Soldier',
  '57': 'พลังยุทธ์ขั้นสูง',
  '58': 'Return of the Devourer',
  '61': 'คารวะจอมมารแห่งยุทธภพ',
  '62': 'The Zero Stats warrior',
  '65': 'จุติใหม่มหาโจร พลิกโลกออนไลน์ สยบใต้หล้า',
  '66': '超级魔法学院的SS级新生',
  '68': 'Absolute Domination at Level 0 with My Analysis Skill',
  '70': 'Demonificationː Origin of the Returner',
  '71': '我在火葬场噬魂成神',
  '74': 'The Rebel of the Tyrant Noble House'
};

const WEBSITE_SHEET_NAME = 'Websites';
// Secrets & Passcodes are stored in PropertiesService.getScriptProperties()
// To set or rotate: run seedSecretsToScriptProperties({ ACCESS_PASSCODE: '...', ... }) or set via GAS Project Settings -> Script Properties
const ACCESS_PASSCODE = getSecretProperty('ACCESS_PASSCODE', '');
const FINANCIAL_PASSCODE = getSecretProperty('FINANCIAL_PASSCODE', '');
const RAW_TRACKER_SHEET_NAME = 'RawTracker';
const PAYOUT_CLAIMS_SHEET_NAME = 'PayoutClaims';
const PROJECT_IDEAS_SHEET_NAME = 'ProjectIdeas';
const READREALM_GROWTH_SHEET_NAME = 'ReadRealmGrowth';
const READREALM_TIMELINE_SHEET_NAME = 'ReadRealm_Timeline_Summary';
const READREALM_WORKFLOW_FILE = 'readrealm_tracker.yml';
const PROJECT_IDEAS_WORKFLOW_FILE = 'project_ideas_crawler.yml';
const MANGA_OCR_WORKFLOW_FILE = 'gdrive_ocr.yml';
const EXPORT_PSD_WORKFLOW_FILE = 'export_psd.yml';
const MGEKO_DIGEST_WORKFLOW_FILE = 'mgeko_daily_telegram_digest.yml';
const KAIREW_GROWTH_SHEET_NAME = 'KairewGrowth';
const KAIREW_TIMELINE_SHEET_NAME = 'Kairew_Timeline_Summary';
const CHAPLY_GROWTH_SHEET_NAME = 'ChaplyGrowth';
const CHAPLY_TIMELINE_SHEET_NAME = 'Chaply_Timeline_Summary';

// --- TELEGRAM CONFIGURATION ---
const TELEGRAM_BOT_TOKEN = getSecretProperty('TELEGRAM_BOT_TOKEN', '');
const TELEGRAM_CHAT_ID = getSecretProperty('TELEGRAM_CHAT_ID', '');

// --- LINE MESSAGING API CONFIGURATION ---
const LINE_CHANNEL_ACCESS_TOKEN = getSecretProperty('LINE_CHANNEL_ACCESS_TOKEN', '');
const LINE_GROUP_ID = getSecretProperty('LINE_GROUP_ID', '');
const LINE_CHANNEL_SECRET = getSecretProperty('LINE_CHANNEL_SECRET', '');

// --- AUTO UPDATE CONFIGURATION ---
const AUTO_UPDATE_API_URL = 'https://nonstoptoon.pages.dev/api/autoupdate';
const AUTO_UPDATE_SECRET = getSecretProperty('AUTO_UPDATE_SECRET', '');

/**
 * Retrieve a secret/config value from ScriptProperties first, falling back to defaultVal if not set.
 */
function getSecretProperty(key, defaultVal) {
  try {
    const val = PropertiesService.getScriptProperties().getProperty(key);
    if (val !== null && val !== undefined && String(val).trim() !== '') {
      return String(val).trim();
    }
  } catch (e) {
    console.warn('getSecretProperty error for ' + key + ':', e);
  }
  return defaultVal || '';
}

/**
 * Seed or update secrets in ScriptProperties so hardcoded values can be removed from source code.
 * Can be called via GAS Editor or via POST action 'SEED_SECRETS_TO_SCRIPT_PROPERTIES'.
 */
function seedSecretsToScriptProperties(overrides) {
  const props = PropertiesService.getScriptProperties();
  const payload = overrides && typeof overrides === 'object' ? overrides : {};
  const keys = [
    'ACCESS_PASSCODE',
    'FINANCIAL_PASSCODE',
    'TELEGRAM_BOT_TOKEN',
    'TELEGRAM_CHAT_ID',
    'AUTO_UPDATE_SECRET',
    'LINE_CHANNEL_ACCESS_TOKEN',
    'LINE_GROUP_ID',
    'LINE_CHANNEL_SECRET'
  ];
  const currentFallbacks = {
    ACCESS_PASSCODE: ACCESS_PASSCODE,
    FINANCIAL_PASSCODE: FINANCIAL_PASSCODE,
    TELEGRAM_BOT_TOKEN: TELEGRAM_BOT_TOKEN,
    TELEGRAM_CHAT_ID: TELEGRAM_CHAT_ID,
    AUTO_UPDATE_SECRET: AUTO_UPDATE_SECRET,
    LINE_CHANNEL_ACCESS_TOKEN: LINE_CHANNEL_ACCESS_TOKEN,
    LINE_GROUP_ID: LINE_GROUP_ID,
    LINE_CHANNEL_SECRET: LINE_CHANNEL_SECRET
  };

  const seeded = {};
  keys.forEach(function(k) {
    const incoming = payload[k] !== undefined ? String(payload[k]).trim() : '';
    const existing = String(props.getProperty(k) || '').trim();
    const fallback = String(currentFallbacks[k] || '').trim();
    const valToSave = incoming || existing || fallback;
    if (valToSave) {
      props.setProperty(k, valToSave);
    }
    const afterVal = String(props.getProperty(k) || '').trim();
    seeded[k] = {
      isSetInScriptProperties: Boolean(afterVal),
      length: afterVal.length,
      preview: afterVal.length > 4 ? (afterVal.substring(0, 2) + '***' + afterVal.substring(afterVal.length - 2)) : (afterVal ? '***' : '')
    };
  });

  return {
    success: true,
    message: 'บันทึกและตรวจสอบค่า Secrets ใน ScriptProperties เรียบร้อยแล้ว',
    propertiesStatus: seeded
  };
}

/**
 * Check status of required secrets in ScriptProperties without exposing plaintext values.
 */
function getSecretsStatus() {
  const props = PropertiesService.getScriptProperties();
  const keys = [
    'ACCESS_PASSCODE',
    'FINANCIAL_PASSCODE',
    'TELEGRAM_BOT_TOKEN',
    'TELEGRAM_CHAT_ID',
    'AUTO_UPDATE_SECRET',
    'GITHUB_TOKEN',
    'LINE_CHANNEL_ACCESS_TOKEN',
    'LINE_GROUP_ID',
    'LINE_CHANNEL_SECRET',
    'LINE_LAST_SEEN_GROUP_ID'
  ];
  const status = {};
  keys.forEach(function(k) {
    const val = String(props.getProperty(k) || '').trim();
    status[k] = {
      isSetInScriptProperties: Boolean(val),
      length: val.length,
      preview: val.length > 4 ? (val.substring(0, 2) + '***' + val.substring(val.length - 2)) : (val ? '***' : '')
    };
  });
  return {
    success: true,
    propertiesStatus: status
  };
}

/**
 * Create a standardized JSON response for GAS Web App
 */
function createJsonResponse(payload) {
  return ContentService.createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}

/**
 * GET Handler (Health check & read-only queries)
 */
function doGet(e) {
  try {
    const params = (e && e.parameter) ? e.parameter : {};
    const action = params.action || 'HEALTH';

    if (action === 'HEALTH') {
      return createJsonResponse({
        status: 'success',
        data: {
          service: 'MangaHub Core GAS API',
          version: '2.0.1-multisource',
          spreadsheetId: SPREADSHEET_ID,
          timestamp: new Date().toISOString()
        }
      });
    }

    if (params.passcode !== ACCESS_PASSCODE && params.passcode !== FINANCIAL_PASSCODE) {
      return createJsonResponse({ status: 'error', message: 'รหัสผ่านไม่ถูกต้อง (Unauthorized)' });
    }

    if (action === 'GET_DATA_VERSION') {
      const dvq = getDataVersion_();
      return createJsonResponse({ status: 'success', version: dvq.version, updatedAt: dvq.updatedAt, actor: dvq.actor, action: dvq.action });
    }

    if (action === 'GET_DASHBOARD_DATA') {
      const dvBefore = getDataVersion_();
      return createJsonResponse({ status: 'success', data: getDashboardData(params.forceRefresh === 'true'), dataVersion: dvBefore });
    }

    return createJsonResponse({ status: 'error', message: 'Unknown GET action: ' + action });
  } catch (err) {
    return createJsonResponse({ status: 'error', message: err.toString() });
  }
}

/**
 * POST Handler (Handles both Frontend JSON API and Telegram Webhook)
 */
function doPost(e) {
  let result;
  let auditCtx = null;
  try {
    if (!e || !e.postData || !e.postData.contents) {
      return createJsonResponse({ status: 'error', message: 'Empty request body' });
    }

    const contents = JSON.parse(e.postData.contents);

    // 0. Check if this is a LINE Messaging API Webhook update
    if (Array.isArray(contents.events)) {
      handleLineWebhookEvents(contents.events);
      return createJsonResponse({ ok: true });
    }

    // 1. Check if this is a Telegram Bot Webhook update
    if (contents.message) {
      const chatId = contents.message.chat.id;
      const text = contents.message.text;

      if (text && text.startsWith('/')) {
        const commandParts = text.split(' ');
        const command = commandParts[0].toLowerCase().split('@')[0];
        const args = commandParts.slice(1);
        handleTelegramCommand(chatId, command, args);
      }
      return createJsonResponse({ ok: true });
    }

    // 2. Frontend JSON API Dispatcher
    const { action, payload = {}, passcode } = contents;

    if (!action) {
      return createJsonResponse({ status: 'error', message: 'Missing action field' });
    }

    // Allow passcode verification endpoint without prior auth
    if (action === 'VERIFY_PASSCODE' || action === 'VERIFY_FINANCIAL_PASSCODE') {
      const codeToVerify = payload.passcode !== undefined ? payload.passcode : passcode;
      const isFinancial = action === 'VERIFY_FINANCIAL_PASSCODE' || payload.type === 'financial';
      const isValid = isFinancial
        ? verifyFinancialPasscode(String(codeToVerify || '').trim())
        : verifyPasscode(String(codeToVerify || '').trim());
      return createJsonResponse({
        status: 'success',
        data: { valid: isValid }
      });
    }

    // Verify passcode on every API call
    const reqPass = String(passcode || '').trim();
    if (reqPass !== ACCESS_PASSCODE && reqPass !== FINANCIAL_PASSCODE) {
      return createJsonResponse({
        status: 'error',
        code: 'UNAUTHORIZED',
        message: 'รหัสผ่านเข้าใช้งานไม่ถูกต้อง กรุณาเข้าสู่ระบบใหม่'
      });
    }

    // Cheap data-version probe (Script Properties only, no sheet reads)
    if (action === 'GET_DATA_VERSION') {
      const dvq = getDataVersion_();
      return createJsonResponse({ status: 'success', version: dvq.version, updatedAt: dvq.updatedAt, actor: dvq.actor, action: dvq.action, data: dvq });
    }

    // Fast-path single-active translator worker lease (Script Properties + ScriptLock, no sheet reads)
    if (action === 'CLAIM_TRANSLATOR_LEASE') {
      return createJsonResponse(claimTranslatorLease_(payload));
    }
    if (action === 'RELEASE_TRANSLATOR_LEASE') {
      return createJsonResponse(releaseTranslatorLease_(payload));
    }

    // Read version BEFORE touching sheets so clients know which version their data matches
    let dataVersion = getDataVersion_();

    // Audited write actions: snapshot sheets for audit diff
    if (AUDITED_ACTIONS_[action]) {
      auditCtx = beginAuditedWrite_(action, payload);
    }

    switch (action) {
      case 'GET_AUDIT_LOGS': {
        const logs = getAuditLogs_(payload);
        return createJsonResponse({ status: 'success', logs: logs, data: { logs: logs } });
      }
      // --- INIT / DASHBOARD ---
      case 'INIT_SHEETS':
        result = initializeAllSheets();
        break;
      case 'GET_DASHBOARD_DATA':
        result = getDashboardData(Boolean(payload.forceRefresh), payload.month, payload.year);
        break;
      case 'GET_ALL_DATA':
        result = getAllData();
        break;

      // --- MANGA CRUD ---
      case 'GET_MANGA_LIST':
        if (payload.forceRefresh) invalidateCache('mangaList');
        result = getMangaList();
        break;
      case 'ADD_MANGA':
        result = addManga(payload);
        break;
      case 'UPDATE_MANGA':
        result = updateManga(payload.id, payload.data || payload);
        break;
      case 'BATCH_UPDATE_MANGA_DOC_LINKS':
        result = batchUpdateMangaDocLinks(payload.linksMap);
        break;
      case 'BATCH_UPDATE_MANGA_PLATFORMS':
        result = batchUpdateMangaPlatforms(payload.platformsMap, payload.defaultPlatforms);
        break;
      case 'BATCH_UPDATE_MANGA_PLATFORM_URLS':
        result = batchUpdateMangaPlatformUrls(payload.urlsMap);
        break;
      case 'DELETE_MANGA':
        result = deleteManga(payload.id);
        break;

      // --- WORK QUEUE CRUD ---
      case 'BATCH_SET_PRATCHAYA_SKIP':
        result = batchSetPratchayaOcrAndExtractToSkip();
        break;
      case 'BATCH_SET_KIKKUK_OCR_SKIP':
        result = batchSetKikkukDoneOcrToSkip();
        break;
      case 'BATCH_SET_KIKKUK_PENDING_EXTRACT_SKIP':
        result = batchSetKikkukPendingExtractToSkip();
        break;
      case 'BATCH_SET_DEFAULT_TRANSLATOR_RE':
        result = batchSetDefaultTranslatorRe();
        break;
      case 'BATCH_SET_DEFAULT_TYPESETTER_TILLY':
        result = batchSetDefaultTypesetterTilly();
        break;
      case 'BATCH_SET_DEFAULT_PUBLISHER_POSTER':
        result = batchSetDefaultPublisherPoster();
        break;
      case 'CLEANUP_OCR_WORKLINKS':
        result = cleanupOcrWorkLinks();
        break;
      case 'GET_WORK_QUEUE':
        result = getWorkQueue(Boolean(payload.forceRefresh), payload.month, payload.year, Boolean(payload.includeIncomplete));
        break;
      case 'ADD_QUEUE':
        result = addQueue(payload);
        break;
      case 'UPDATE_QUEUE_STEP':
        result = updateQueueStep(
          payload.queueId,
          payload.step,
          payload.status,
          payload.assignee !== undefined ? payload.assignee : payload.worker,
          payload.link,
          payload.note,
          payload.typesetType || payload.typesettype
        );
        break;
      case 'BULK_UPDATE_QUEUE_STEP':
        result = bulkUpdateQueueStep(
          payload.queueIds,
          payload.step,
          payload.status,
          payload.assignee !== undefined ? payload.assignee : payload.worker
        );
        break;
      case 'UPDATE_FULL_QUEUE_ITEM':
        result = updateFullQueueItem(payload.queueId, payload.updateData);
        break;
      case 'DELETE_QUEUE_ITEM':
        result = deleteQueueItem(payload.id);
        break;
      case 'CHECK_QUEUE_LOCK':
        result = checkQueueLock(payload.queueId);
        break;

      // --- TEAM CRUD ---
      case 'GET_TEAM_MEMBERS':
        if (payload.forceRefresh) invalidateCache('teamList');
        result = getTeamMembers();
        break;
      case 'ADD_TEAM_MEMBER':
        result = addTeamMember(payload);
        break;
      case 'UPDATE_TEAM_MEMBER':
        result = updateTeamMember(payload.id, payload.data);
        break;
      case 'DELETE_TEAM_MEMBER':
        result = deleteTeamMember(payload.id);
        break;

      // --- BUDGET & ACCOUNTING CRUD ---
      case 'GET_BUDGET_DATA':
        result = getBudgetData();
        break;
      case 'GET_BUDGET_PAYEES':
        result = getBudgetPayees();
        break;
      case 'ADD_BUDGET_PAYEE':
        result = addBudgetPayee(payload);
        break;
      case 'UPDATE_BUDGET_PAYEE':
        result = updateBudgetPayee(payload.id, payload.data);
        break;
      case 'DELETE_BUDGET_PAYEE':
        result = deleteBudgetPayee(payload.id);
        break;
      case 'GET_BUDGET_TRANSACTIONS':
        result = getBudgetTransactions();
        break;
      case 'ADD_BUDGET_TRANSACTION':
        result = addBudgetTransaction(payload);
        break;
      case 'UPDATE_BUDGET_TRANSACTION':
        result = updateBudgetTransaction(payload.id, payload.data || payload);
        break;
      case 'DELETE_BUDGET_TRANSACTION':
        result = deleteBudgetTransaction(payload.id);
        break;
      case 'GET_PENDING_PAID_CLAIMS_FOR_BUDGET':
        result = getPendingPaidClaimsForBudget(payload);
        break;
      case 'SYNC_PAID_CLAIMS_TO_BUDGET':
        result = syncPaidClaimsToBudget(payload);
        break;

      // --- FINANCIALS (MANGA SALES) CRUD ---
      case 'GET_FINANCIAL_DATA':
        result = getFinancialInitData();
        break;
      case 'GET_MANGA_SALES':
        result = getMangaSales();
        break;
      case 'ADD_MANGA_SALE':
        result = addMangaSale(payload);
        break;
      case 'BULK_ADD_MANGA_SALES':
        result = bulkAddMangaSales(payload.sales);
        break;
      case 'DELETE_MANGA_SALE':
        result = deleteMangaSale(payload.index, payload.sale);
        break;
      case 'CLEAR_MANGA_SALES':
        result = clearMangaSales();
        break;
      case 'CLEAR_ALL_PLATFORM_SHEETS':
      case 'CLEAR_GROWTH_DATA':
        result = clearAllPlatformSheets();
        break;
      case 'CALCULATE_AND_SYNC_MONTHLY_MANGA_SALES':
      case 'SYNC_MONTHLY_MANGA_SALES':
      case 'CALCULATE_MONTHLY_P_L':
      case 'SYNC_AND_CALCULATE_MONTHLY_PL':
        result = calculateAndSyncMonthlyMangaSales(payload);
        break;
      case 'COUNT_FINISHED_CHAPTERS':
        result = countFinishedChapters(payload.mangaId, payload.year, payload.month);
        break;

      // --- SYSTEM TRIGGERS & AUTOMATION ---
      case 'CREATE_AUTO_QUEUE_TRIGGER':
        result = { message: createAutoQueueTrigger() };
        break;
      case 'CREATE_MOVE_PENDING_TRIGGER':
        result = { message: createMovePendingTrigger() };
        break;
      case 'MOVE_PENDING_QUEUE':
        result = { message: movePendingQueueToCurrentMonth(), queue: getWorkQueue(true) };
        break;
      case 'PROCESS_AUTO_QUEUE':
        processAutoQueue();
        result = { message: 'ระบบเพิ่มคิวอัตโนมัติตามวันปล่อยดิบ (Release Day) ถูกปิดใช้งานแล้ว', queue: getWorkQueue(true) };
        break;

      // --- PAYOUT CLAIMS (เบิกจ่ายค่าจ้าง) ---
      case 'GET_PAYOUT_CLAIMS':
        result = getPayoutClaims();
        break;
      case 'SUBMIT_PAYOUT_CLAIM':
        result = submitPayoutClaim(payload);
        break;
      case 'UPDATE_PAYOUT_CLAIM_STATUS':
        result = updatePayoutClaimStatus(payload.claimId, payload.status, payload.note);
        break;
      case 'UPDATE_PAYOUT_CLAIM':
        result = updatePayoutClaim(payload.claimId, payload.updateData || payload);
        break;

      // --- RAW TRACKER (ต้นฉบับ UPDATE) ---
      case 'GET_RAW_TRACKER_LIST':
        result = getRawTrackerList();
        break;
      case 'ADD_RAW_TRACKER':
        result = addRawTracker(payload);
        break;
      case 'UPDATE_RAW_TRACKER':
        result = updateRawTracker(payload.id, payload.data);
        break;
      case 'DELETE_RAW_TRACKER':
        result = deleteRawTracker(payload.id);
        break;
      case 'SCRAPE_RAW_URL':
        result = scrapeRawUrl(payload.url, payload.pattern, payload.scanGroup || payload.scangroup || '');
        break;
      case 'CHECK_ALL_RAW_TRACKERS':
        result = checkAllRawTrackers(Boolean(payload.notifyTelegram));
        break;
      case 'IMPORT_FROM_MANGA_LIST':
        result = importTrackersFromMangaList();
        break;
      case 'SYNC_SINGLE_RAW_TRACKER':
        result = syncSingleRawTrackerWithManga(payload.id || payload.trackerId);
        break;
      case 'SETUP_HOURLY_TRACKER_TRIGGER':
        result = setupHourlyTrackerTrigger();
        break;
      case 'TRIGGER_RAW_TRACKER_PIPELINE':
        result = triggerGitHubRawTrackerPipeline(payload ? payload.source : 'frontend_ui');
        break;

      // --- READREALM TRACKER (6-HOUR AUTOMATION) ---
      case 'TRIGGER_READREALM_TRACKER':
        result = triggerGitHubReadRealmTrackerPipeline(payload ? payload.source : 'gas_trigger');
        break;
      case 'SETUP_READREALM_6H_TRIGGER':
        result = { message: createReadRealm6HourTrigger() };
        break;
      case 'DELETE_READREALM_6H_TRIGGER':
        result = { message: deleteReadRealm6HourTrigger() };
        break;
      // --- PROJECT IDEAS DISCOVERY (6-HOUR AUTOMATION) ---
      case 'TRIGGER_PROJECT_IDEAS_PIPELINE':
        result = triggerGitHubProjectIdeasPipeline(payload ? payload.source : 'frontend_ui', payload ? payload.maxChapters : '100', payload ? payload.pages : '5');
        break;
      case 'CREATE_PROJECT_IDEAS_TRIGGER':
        result = { message: createProjectIdeas6HourTrigger() };
        break;
      case 'DELETE_PROJECT_IDEAS_TRIGGER':
        result = { message: deleteProjectIdeasTrigger() };
        break;
      case 'GET_PROJECT_IDEAS_TRIGGER_STATUS':
        result = getProjectIdeasTriggerStatus();
        break;
      case 'SAVE_PROJECT_IDEAS_DATA':
        result = saveProjectIdeasData(payload);
        break;
      case 'GET_PROJECT_IDEAS_DATA':
        result = getProjectIdeasData();
        break;
      case 'SEND_TELEGRAM_DIGEST':
        result = sendTelegramDigestMessages(payload);
        break;
      case 'GET_TELEGRAM_BOT_INFO':
        result = getTelegramBotInfo();
        break;
      case 'TRIGGER_MGEKO_DIGEST':
        result = triggerGitHubMgekoDigestPipeline(payload || {});
        break;
      case 'SETUP_MGEKO_DIGEST_TRIGGER':
        result = createMgekoDailyDigestTrigger();
        break;

      // --- MANGA OCR (6-HOUR AUTOMATION + AUTO .MTP) & AUTO EXPORT PSD ---
      case 'TRIGGER_MANGA_OCR':
        result = triggerMangaOcrWorkflow(payload);
        break;
      case 'RUN_MANGA_OCR_SCHEDULED_JOB':
        result = scheduledMangaOcr6HourJob();
        break;
      case 'SETUP_MANGA_OCR_6H_TRIGGER':
        result = { message: createMangaOcr6HourTrigger() };
        break;
      case 'DELETE_MANGA_OCR_6H_TRIGGER':
        result = { message: deleteMangaOcr6HourTrigger() };
        break;
      case 'COMPLETE_MANGA_OCR':
        result = completeMangaOcr(payload);
        break;
      case 'TRIGGER_EXPORT_PSD':
        result = triggerExportPsdWorkflow(payload);
        break;
      case 'RUN_EXPORT_PSD_BATCH_JOB':
        result = runExportPsdBatchJob(payload);
        break;
      case 'RUN_EXPORT_PSD_SCHEDULED_JOB':
        result = scheduledExportPsdJob();
        break;
      case 'SETUP_EXPORT_PSD_TRIGGER':
        result = { message: createExportPsdScheduledTrigger(payload ? payload.hours : 1) };
        break;
      case 'DELETE_EXPORT_PSD_TRIGGER':
        result = { message: deleteExportPsdScheduledTrigger() };
        break;
      case 'COMPLETE_EXPORT_PSD':
        result = completeExportPsd(payload);
        break;
      case 'TRASH_DRIVE_FILES':
        result = trashDriveFiles(payload);
        break;
      case 'TRIGGER_NEXT_PENDING_EXPORT_PSD':
        result = triggerNextPendingExportPsd();
        break;
      case 'SYNC_PSD_FROM_DRIVE':
        result = syncPsdStatusFromDrive();
        break;
      case 'TRIGGER_NEXT_PENDING_MANGA_OCR':
        result = triggerNextPendingMangaOcr();
        break;
      case 'BATCH_SET_DEFAULT_KIKKUK_EXTRACTOR':
        result = batchSetDefaultKikkukExtractor();
        break;
      case 'SYNC_OCR_FROM_DRIVE':
        result = syncOcrStatusFromDrive();
        break;
      case 'GET_MANGA_OCR_STATUS':
        result = getMangaOcrStatus();
        break;

      case 'GET_READREALM_TRACKER_STATUS':
        result = getReadRealmTrackerStatus();
        break;
      case 'SAVE_KAIREW_GROWTH_DATA':
        result = saveKairewGrowthData(payload);
        break;
      case 'GET_KAIREW_GROWTH_DATA':
        result = getKairewGrowthData();
        break;
      case 'SAVE_CHAPLY_GROWTH_DATA':
        result = saveChaplyGrowthData(payload);
        break;
      case 'GET_CHAPLY_GROWTH_DATA':
        result = getChaplyGrowthData();
        break;
      case 'SAVE_READREALM_GROWTH_DATA':
        result = saveReadRealmGrowthData(payload);
        break;
      case 'GET_READREALM_GROWTH_DATA':
        result = getReadRealmGrowthData();
        break;
      case 'GET_AUTO_TRACKER_STATUS':
        result = getAutoTrackerStatus();
        break;
      case 'SET_GITHUB_TOKEN':
        result = setGitHubToken(payload ? payload.token : '');
        break;
      case 'GET_RAW_TRACKER_PENDING_CHAPTERS':
        result = getRawTrackerPendingChapters(payload ? payload.trackerId : null);
        break;
      case 'COMPLETE_RAW_TRACKER_CHAPTER':
        result = completeRawTrackerChapter(payload);
        break;

      // --- KUAIKAN VIP & WECHAT AUTH ---
      case 'GET_KUAIKAN_QR':
        result = getKuaikanQrSession();
        break;
      case 'CHECK_KUAIKAN_QR':
        result = checkKuaikanQrStatus(payload);
        break;
      case 'SAVE_KUAIKAN_AUTH':
        result = saveKuaikanAuth(payload);
        break;
      case 'GET_KUAIKAN_AUTH':
      case 'GET_KUAIKAN_SESSION':
      case 'GET_KUAIKAN_AUTH_STATUS':
        result = getKuaikanAuthStatus();
        break;
      case 'CHECK_KUAIKAN_WALLET':
        result = checkKuaikanWalletStatus();
        break;
      case 'SETUP_KUAIKAN_WALLET_6H_TRIGGER':
        result = { message: createKuaikanWallet6HourTrigger() };
        break;
      case 'DELETE_KUAIKAN_WALLET_6H_TRIGGER':
        result = { message: deleteKuaikanWallet6HourTrigger() };
        break;
      case 'BACKFILL_WORK_QUEUE_CHAPTER_TITLES':
        result = backfillWorkQueueChapterTitles(payload && payload.limit ? Number(payload.limit) : 80);
        break;
      case 'SET_KUAIKAN_COIN_ALERT':
        result = setKuaikanCoinAlert(payload);
        break;
      case 'DISMISS_KUAIKAN_COIN_ALERT':
      case 'CLEAR_KUAIKAN_COIN_ALERT':
        result = dismissKuaikanCoinAlert();
        break;
      case 'CLEAR_KUAIKAN_AUTH':
        result = clearKuaikanAuth();
        break;
      case 'TEST_KUAIKAN_CHAPTER':
        result = testKuaikanLatestChapter(payload ? payload.comicId : null, null, payload);
        break;
      case 'PURCHASE_KUAIKAN_CHAPTER':
      case 'BUY_KUAIKAN_CHAPTER':
        result = purchaseKuaikanChapter(payload);
        break;
      case 'DOWNLOAD_KUAIKAN_CHAPTER':
        result = downloadKuaikanChapterToDrive(payload);
        break;
      case 'UPLOAD_CHAPTER_STITCHED_PART':
        result = uploadChapterStitchedPart(payload);
        break;

      // --- THUNDERSCANS EN CONNECTOR ---
      case 'GET_THUNDERSCANS_SESSION':
      case 'GET_THUNDERSCANS_AUTH':
        result = getThunderscansSession();
        break;
      case 'CHECK_THUNDERSCANS_WALLET':
        result = checkThunderscansWalletStatus();
        break;
      case 'SAVE_THUNDERSCANS_SESSION':
      case 'SAVE_THUNDERSCANS_AUTH':
        result = saveThunderscansSession(payload);
        break;
      case 'CLEAR_THUNDERSCANS_SESSION':
      case 'CLEAR_THUNDERSCANS_AUTH':
        result = clearThunderscansSession();
        break;
      case 'TEST_THUNDERSCANS_CHAPTER':
        const thUrl = payload ? (payload.chapterUrl || payload.url || payload.chapter_url || '') : '';
        const thCookie = payload ? (payload.cookie || payload.directCookie || '') : '';
        result = testThunderscansChapter(thUrl, thCookie);
        break;
      case 'PROXY_THUNDERSCANS_IMAGE':
        result = proxyThunderScansImage(payload);
        break;

      // --- COMIX.TO CONNECTOR ---
      case 'GET_COMIX_GROUPS':
        result = getComixGroups(payload ? (payload.url || payload.originalurl || '') : '');
        break;
      case 'SEARCH_COMIX':
        result = searchComixOnline(payload);
        break;
      case 'TEST_COMIX_CHAPTER':
        result = testComixChapter(payload);
        break;
      case 'PROXY_COMIX_IMAGE':
        result = proxyComixImage(payload);
        break;

      // --- ASURASCANS.COM CONNECTOR ---
      case 'TEST_ASURASCANS_CHAPTER':
        result = testAsuraScansChapter(payload);
        break;
      case 'PROXY_ASURASCANS_IMAGE':
        result = proxyAsuraScansImage(payload);
        break;

      case 'UPLOAD_TEXT_TO_DRIVE_FOLDER':
      case 'UPLOAD_OCR_TXT_TO_DRIVE':
        result = uploadTextToDriveFolder(payload);
        break;

      case 'FIND_CHAPTERS_WITH_MTP_MISSING_TXT':
        result = findChaptersWithMtpMissingTxt(payload);
        break;

      case 'SEED_SECRETS_TO_SCRIPT_PROPERTIES':
        result = seedSecretsToScriptProperties(payload);
        break;
      case 'GET_SECRETS_STATUS':
        result = getSecretsStatus();
        break;

      default:
        return createJsonResponse({ status: 'error', message: 'Unknown action: ' + action });
    }

    if (auditCtx) {
      const ctx = auditCtx;
      auditCtx = null;
      result = finishAuditedWrite_(ctx, payload, result);
      if (ctx.dataVersion) dataVersion = ctx.dataVersion;
    } else if (isDataWriteAction_(action) && !(result && result.error)) {
      // Non-audited write: bump after flush
      dataVersion = bumpDataVersion_(action, auditActor_(payload));
    }

    if (result && result.error) {
      return createJsonResponse({ status: result.status || 'error', message: result.error, data: result, dataVersion: dataVersion });
    }

    if (result && result.status && result.data !== undefined) {
      return createJsonResponse(Object.assign({}, result, { dataVersion: dataVersion }));
    }

    return createJsonResponse({ status: 'success', data: result, dataVersion: dataVersion });
  } catch (err) {
    console.error('Error in doPost:', err);
    if (auditCtx) {
      const ctx = auditCtx;
      auditCtx = null;
      try { finishAuditedWrite_(ctx, {}, { error: err.toString() }); } catch (ae) { console.error(ae); }
    }
    return createJsonResponse({ status: 'error', message: err.toString() });
  }
}

function initializeAllSheets() {
  const sheetNames = [
    SHEET_NAME,
    QUEUE_SHEET_NAME,
    TEAM_SHEET_NAME,
    BUDGET_PAYEE_SHEET_NAME,
    BUDGET_TRANSACTION_SHEET_NAME,
    MANGA_SALES_SHEET_NAME,
    WEBSITE_SHEET_NAME,
    PAYOUT_CLAIMS_SHEET_NAME
  ];
  sheetNames.forEach(name => getSheet(name));
  return { initialized: sheetNames };
}

/**
 * Sends an HTTP POST request to update manga episode count on the website.
 * @param {string} mangaSlug The slug identifier for the manga (titleId)
 * @param {number} episodeNumber The episode number to update
 */
function updateMangaEpisodeOnWebsite(mangaSlug, episodeNumber) {
  console.log(`Triggered updateMangaEpisodeOnWebsite for slug: ${mangaSlug}, episode: ${episodeNumber}`);
  
  if (!AUTO_UPDATE_API_URL || AUTO_UPDATE_API_URL === 'YOUR_API_URL_HERE') {
    console.warn('AUTO_UPDATE_API_URL is not configured. Skipping website update.');
    return;
  }

  const payload = {
    "title": mangaSlug,
    "episode": episodeNumber,
    "secret": AUTO_UPDATE_SECRET
  };

  const options = {
    'method': 'post',
    'contentType': 'application/json',
    'payload': JSON.stringify(payload),
    'muteHttpExceptions': true
  };

  try {
    const response = UrlFetchApp.fetch(AUTO_UPDATE_API_URL, options);
    const statusCode = response.getResponseCode();
    const content = response.getContentText();
    
    if (statusCode >= 200 && statusCode < 300) {
      console.log(`Successfully updated ${mangaSlug} to episode ${episodeNumber}. Response: ${content}`);
    } else {
      console.error(`Failed to update ${mangaSlug}. Status: ${statusCode}. Response: ${content}`);
    }
  } catch (e) {
    console.error(`Error updating manga episode: ${e.toString()}`);
  }
}

// Spreadsheet Singleton & Cache Helper Functions
let _globalSpreadsheetInstance = null;
function getSpreadsheet() {
  if (!_globalSpreadsheetInstance) {
    _globalSpreadsheetInstance = SpreadsheetApp.openById(SPREADSHEET_ID);
  }
  return _globalSpreadsheetInstance;
}

function getCachedData(key, fetchFunction, ttlSeconds = 600) {
  const cache = CacheService.getScriptCache();
  try {
    const metaStr = cache.get(key + '_meta');
    if (metaStr) {
      const numChunks = parseInt(metaStr, 10);
      const chunkKeys = [];
      for (let i = 0; i < numChunks; i++) chunkKeys.push(key + '_' + i);
      const chunksMap = cache.getAll(chunkKeys);
      let combined = '';
      let isComplete = true;
      for (let i = 0; i < numChunks; i++) {
        const part = chunksMap[key + '_' + i];
        if (part === undefined || part === null) {
          isComplete = false;
          break;
        }
        combined += part;
      }
      if (isComplete && combined) {
        return JSON.parse(combined);
      }
    } else {
      const single = cache.get(key);
      if (single) {
        return JSON.parse(single);
      }
    }
  } catch (e) {
    console.warn('Cache read error (' + key + '):', e);
  }

  // Cache Miss: Run fetchFunction
  const result = fetchFunction();
  try {
    const serialized = JSON.stringify(result);
    const CHUNK_SIZE = 90000;
    if (serialized.length <= CHUNK_SIZE) {
      cache.put(key, serialized, ttlSeconds);
    } else {
      const numChunks = Math.ceil(serialized.length / CHUNK_SIZE);
      const chunkMap = {};
      chunkMap[key + '_meta'] = String(numChunks);
      for (let i = 0; i < numChunks; i++) {
        chunkMap[key + '_' + i] = serialized.substring(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE);
      }
      cache.putAll(chunkMap, ttlSeconds);
    }
  } catch (e) {
    console.error('Cache write error (' + key + '):', e);
  }
  return result;
}

function invalidateCache(keys) {
  const cache = CacheService.getScriptCache();
  const keysArray = Array.isArray(keys) ? keys : [keys];
  const toRemove = [];
  keysArray.forEach(k => {
    toRemove.push(k);
    toRemove.push(k + '_meta');
    for (let i = 0; i < 20; i++) {
      toRemove.push(k + '_' + i);
    }
  });
  cache.removeAll(toRemove);
}

function ensureSheetHeaders(sheet, name) {
  if (name === SHEET_NAME) {
    const lastCol = sheet.getLastColumn();
    if (lastCol > 0) {
      const ensureCol = (colName, defaultVal) => {
        const currentHeaders = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map(h => h.toString().toLowerCase().trim());
        if (currentHeaders.indexOf(colName.toLowerCase()) === -1) {
          const newCol = sheet.getLastColumn() + 1;
          sheet.getRange(1, newCol).setValue(colName);
          if (defaultVal !== undefined && sheet.getLastRow() > 1) {
            sheet.getRange(2, newCol, sheet.getLastRow() - 1, 1).setValue(defaultVal);
          }
        }
      };
      ensureCol('NeedsExtract', true);
      ensureCol('ReleaseDay', 'None');
      ensureCol('CostPerChapter', 0);
      ensureCol('LockedTranslator', '');
      ensureCol('LockedTypesetter', 'Tilly');
      ensureCol('LockedPublisher', 'Kikkuk');
      ensureCol('LockedPoster', 'ภูมิ');
      ensureCol('NotifyOnAdd', false);
      ensureCol('Slug', '');
      ensureCol('IsUrgent', false);
      ensureCol('TranslationDocUrl', '');

      ensureCol('ScanGroup', '');
      ensureCol('Platforms', '');
      ensureCol('ReadRealmURL', '');
      ensureCol('ReadRealmAccount', '');
      ensureCol('KairewURL', '');
      ensureCol('ChaplyURL', '');
      ensureCol('ExcludeTranslatePayout', false);
      ensureCol('TypesetDifficulty', '');
      ensureCol('AutoTranslateInProgress', false);
      ensureCol('TranslationMode', '');
    }
  }

  if (name === QUEUE_SHEET_NAME) {
    const lastCol = sheet.getLastColumn();
    if (lastCol > 0) {
      const currentHeaders = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(h => h.toString().toLowerCase().trim());
      const required = ['poststatus', 'postername', 'posttime', 'isediting', 'editingby', 'editingtime', 'typesettype', 'ocrstatus', 'ocrtime', 'psdstatus', 'psdtime', 'psdname', 'chaptertitle', 'glossarystatus', 'glossarytime'];
      const displayMap = {
        'poststatus': 'PostStatus',
        'postername': 'PosterName',
        'posttime': 'PostTime',
        'isediting': 'IsEditing',
        'editingby': 'EditingBy',
        'editingtime': 'EditingTime',
        'typesettype': 'TypesetType',
        'ocrstatus': 'OcrStatus',
        'ocrtime': 'OcrTime',
        'psdstatus': 'PsdStatus',
        'psdtime': 'PsdTime',
        'psdname': 'PsdName',
        'chaptertitle': 'ChapterTitle',
        'glossarystatus': 'GlossaryStatus',
        'glossarytime': 'GlossaryTime'
      };
      required.forEach(req => {
        if (currentHeaders.indexOf(req) === -1) {
          const newCol = sheet.getLastColumn() + 1;
          sheet.getRange(1, newCol).setValue(displayMap[req] || (req.charAt(0).toUpperCase() + req.slice(1)));
        }
      });
    }
  }

  if (name === PAYOUT_CLAIMS_SHEET_NAME) {
    const lastCol = sheet.getLastColumn();
    if (lastCol > 0) {
      const currentHeaders = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(h => h.toString().toLowerCase().trim());
      const required = ['startdate', 'enddate'];
      const displayMap = {
        'startdate': 'StartDate',
        'enddate': 'EndDate'
      };
      required.forEach(req => {
        if (currentHeaders.indexOf(req) === -1) {
          const newCol = sheet.getLastColumn() + 1;
          sheet.getRange(1, newCol).setValue(displayMap[req]);
        }
      });
    }
  }

  if (name === RAW_TRACKER_SHEET_NAME) {
    const lastCol = sheet.getLastColumn();
    if (lastCol > 0) {
      const currentHeaders = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(h => h.toString().toLowerCase().trim());
      if (currentHeaders.indexOf('currentchapter') === -1) {
        const newCol = sheet.getLastColumn() + 1;
        sheet.getRange(1, newCol).setValue('CurrentChapter');
      }
    }
  }
}

function getSheet(name = SHEET_NAME) {
  const ss = getSpreadsheet();
  let sheet = ss.getSheetByName(name);
  if (sheet) {
    ensureSheetHeaders(sheet, name);
  }
  if (!sheet) {
    sheet = ss.insertSheet(name);
    if (name === SHEET_NAME) {
      sheet.appendRow([
        'MangaID', 'MangaName', 'OriginalName', 'OriginalUrl', 'Status',
        'LastChapter', 'LastUpdated', 'NeedsExtract', 'ReleaseDay',
        'CostPerChapter', 'LockedTranslator', 'NotifyOnAdd', 'Slug', 'IsUrgent', 'TranslationDocUrl', 'ScanGroup', 'LockedTypesetter', 'LockedPublisher', 'LockedPoster', 'ExcludeTranslatePayout', 'TypesetDifficulty', 'AutoTranslateInProgress', 'TranslationMode'
      ]);
      sheet.getRange(1, 1, 1, 15).setFontWeight('bold').setBackground('#4f46e5').setFontColor('#ffffff');
    } else if (name === QUEUE_SHEET_NAME) {
      const headers = [
        'QueueID', 'CreatedAt', 'MangaID', 'Chapter', 
        'UploadStatus', 'UploaderName', 'UploadTime',
        'ExtractStatus', 'ExtractorName', 'ExtractTime',
        'TranslateStatus', 'TranslatorName', 'TranslateTime',
        'TypesetStatus', 'TypesetterName', 'TypesetTime',
        'PublishStatus', 'PublisherName', 'PublishTime', 
        'PostStatus', 'PosterName', 'PostTime',
        'WorkLink', 'Note',
        'IsEditing', 'EditingBy', 'EditingTime',
        'GlossaryStatus', 'GlossaryTime'
      ];
      sheet.appendRow(headers);
      sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold').setBackground('#3730a3').setFontColor('#ffffff');
    } else if (name === TEAM_SHEET_NAME) {
      const headers = ['MemberID', 'Name', 'Role', 'Status'];
      sheet.appendRow(headers);
      sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold').setBackground('#10b981').setFontColor('#ffffff');
      sheet.appendRow(['T1', 'ตัวอย่าง สมาชิก1', 'Translator', 'Active']);
    } else if (name === BUDGET_PAYEE_SHEET_NAME) {
      const headers = ['PayeeID', 'Name', 'TaxID', 'BankAccount', 'BankName', 'Note'];
      sheet.appendRow(headers);
      sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold').setBackground('#0ea5e9').setFontColor('#ffffff');
    } else if (name === BUDGET_TRANSACTION_SHEET_NAME) {
      const headers = ['TransactionID', 'Date', 'Type', 'Amount', 'Category', 'Reference', 'Note'];
      sheet.appendRow(headers);
      sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold').setBackground('#f59e0b').setFontColor('#ffffff');
    } else if (name === MANGA_SALES_SHEET_NAME) {
      const headers = [
        'Date', 'Month', 'SeriesChapterID', 'SeriesName', 'ChaptersCount', 
        'Category', 'Website', 'Page', 'TargetPerChapter', 'TotalTarget', 
        'CostPerChapter', 'TotalCost', 'Revenue', 'Profit'
      ];
      sheet.appendRow(headers);
      sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold').setBackground('#6366f1').setFontColor('#ffffff');
    } else if (name === WEBSITE_SHEET_NAME) {
      const headers = ['WebsiteName'];
      sheet.appendRow(headers);
      sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold').setBackground('#6366f1').setFontColor('#ffffff');
      const defaults = [
        ['ReadRealm แปลจนเมื่อย'],
        ['ReadRealm น้องแมวส้ม'],
        ['ReadRealm แปลแล้วแปลอีก'],
        ['ReadRealm แปลจนแขนหัก'],
        ['Other']
      ];
      sheet.getRange(2, 1, defaults.length, 1).setValues(defaults);
    } else if (name === RAW_TRACKER_SHEET_NAME) {
      const headers = [
        'TrackerID', 'MangaID', 'MangaName', 'Url', 'Pattern',
        'LastRawText', 'LastRawCount', 'Status', 'LastChecked', 'UpdatedAt', 'AutoCheck', 'CurrentChapter'
      ];
      sheet.appendRow(headers);
      sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold').setBackground('#ec4899').setFontColor('#ffffff');
    } else if (name === PAYOUT_CLAIMS_SHEET_NAME) {
      const headers = [
        'ClaimID', 'CreatedAt', 'StaffName', 'Role', 'DateRange', 'StartDate', 'EndDate',
        'TotalChapters', 'TotalAmount', 'Status', 'ApprovedAt', 'PaidAt', 'Note', 'QueueItemIds'
      ];
      sheet.appendRow(headers);
      sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold').setBackground('#10b981').setFontColor('#ffffff');
    } else if (name === READREALM_GROWTH_SHEET_NAME) {
      const headers = [
        'RecordedAt', 'Date', 'ComicID', 'Subject', 'Account',
        'TotalSales', 'TotalViews', 'ChaptersCount', 'LastChapterUpdate', 'DaysInactive',
        'SalesDelta7d', 'SalesGrowthPct7d', 'ViewsDelta7d', 'ViewsGrowthPct7d',
        'SalesDelta30d', 'SalesGrowthPct30d', 'ViewsDelta30d', 'ViewsGrowthPct30d',
        'MonthlySales'
      ];
      sheet.appendRow(headers);
      sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold').setBackground('#3b82f6').setFontColor('#ffffff');
    } else if (name === PROJECT_IDEAS_SHEET_NAME) {
      const headers = [
        'Source', 'Title', 'ChapterCount', 'LatestChapter', 'ViewsOrFollows',
        'ViewsCount', 'Score', 'Status', 'Origin', 'Genres',
        'Url', 'CoverUrl', 'SummaryTH', 'SummaryEN', 'TimeUpdated', 'CrawledAt'
      ];
      sheet.appendRow(headers);
      sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold').setBackground('#f59e0b').setFontColor('#ffffff');
      sheet.setFrozenRows(1);
    } else if (name === KAIREW_GROWTH_SHEET_NAME) {
      const headers = [
        'RecordedAt', 'Date', 'ComicID', 'Subject', 'Account',
        'TotalSales', 'TotalViews', 'ChaptersCount', 'LastChapterUpdate', 'DaysInactive',
        'SalesDelta7d', 'SalesGrowthPct7d', 'ViewsDelta7d', 'ViewsGrowthPct7d',
        'SalesDelta30d', 'SalesGrowthPct30d', 'ViewsDelta30d', 'ViewsGrowthPct30d'
      ];
      sheet.appendRow(headers);
      sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold').setBackground('#059669').setFontColor('#ffffff');
    } else if (name === KAIREW_TIMELINE_SHEET_NAME) {
      const headers = [
        'RecordedAt', 'Date', 'Time', 'TotalSalesPortfolio', 'TotalViewsPortfolio', 'TotalComics',
        'TopSalesComic', 'InactiveCount30d', 'ActiveCount30d', 'Note'
      ];
      sheet.appendRow(headers);
      sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold').setBackground('#10b981').setFontColor('#ffffff');
    } else if (name === CHAPLY_GROWTH_SHEET_NAME) {
      const headers = [
        'RecordedAt', 'Date', 'ComicID', 'Subject', 'Account',
        'TotalSales', 'TotalViews', 'ChaptersCount', 'LastChapterUpdate', 'DaysInactive',
        'SalesDelta7d', 'SalesGrowthPct7d', 'ViewsDelta7d', 'ViewsGrowthPct7d',
        'SalesDelta30d', 'SalesGrowthPct30d', 'ViewsDelta30d', 'ViewsGrowthPct30d'
      ];
      sheet.appendRow(headers);
      sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold').setBackground('#ea580c').setFontColor('#ffffff');
    } else if (name === CHAPLY_TIMELINE_SHEET_NAME) {
      const headers = [
        'RecordedAt', 'Date', 'Time', 'TotalSalesPortfolio', 'TotalViewsPortfolio', 'TotalComics',
        'TopSalesComic', 'InactiveCount30d', 'ActiveCount30d', 'Note'
      ];
      sheet.appendRow(headers);
      sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold').setBackground('#f97316').setFontColor('#ffffff');
    } else if (name === READREALM_TIMELINE_SHEET_NAME) {
      const headers = [
        'RecordedAt', 'Date', 'Time', 'TotalSalesPortfolio', 'TotalViewsPortfolio', 'TotalComics',
        'LionkingSales', 'LionkingViews', 'AdieuSales', 'AdieuViews',
        'TopSalesComic', 'TopGrowthComic7d', 'TopGrowthComic30d', 'Note'
      ];
      sheet.appendRow(headers);
      sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold').setBackground('#6366f1').setFontColor('#ffffff');
    }
    ensureSheetHeaders(sheet, name);
  }
  return sheet;
}

function parseBooleanParam(val, fallback = false) {
  if (val === undefined || val === null || val === '') return fallback;
  if (typeof val === 'boolean') return val;
  if (typeof val === 'number') return val !== 0;
  const s = String(val).trim().toLowerCase();
  if (s === 'true' || s === '1' || s === 'yes') return true;
  if (s === 'false' || s === '0' || s === 'no') return false;
  return fallback;
}

function normalizeTranslationMode_(val) {
  if (val === undefined || val === null) return '';
  const s = String(val).trim().toLowerCase();
  if (s === 'modern' || s === 'ปัจจุบัน' || s === 'สมัยใหม่' || s === 'contemporary') return 'modern';
  if (s === 'wuxia' || s === 'ย้อนยุค' || s === 'จีนโบราณ' || s === 'กำลังภายใน' || s === 'historical' || s === 'murim' || s === 'xianxia') return 'wuxia';
  return '';
}

/**
 * READ: ดึงข้อมูลและแปลงเป็น Object ตามหัวตาราง
 */
function getMangaById(mangaId) {
  if (mangaId === undefined || mangaId === null || String(mangaId).trim() === '') return null;
  const list = getMangaList();
  return list.find(m => String(m.mangaid) === String(mangaId)) || null;
}

function getMangaList() {
  try {
    const sheet = getSheet();
    const data = sheet.getDataRange().getValues();
    if (data.length <= 1) return [];

    const rawHeaders = data.shift();
    const headers = rawHeaders.map(h => h.toString().toLowerCase().trim());
    
    return data.map(row => {
      let obj = {};
      headers.forEach((header, i) => {
        let val = row[i];
        if (val instanceof Date) {
          val = val.toISOString();
        }
        obj[header] = val;
      });
      // Normalize boolean fields
      const isExcluded = parseBooleanParam(
        obj.excludetranslatepayout !== undefined ? obj.excludetranslatepayout : obj.ExcludeTranslatePayout,
        false
      );
      obj.excludetranslatepayout = isExcluded;
      obj.ExcludeTranslatePayout = isExcluded;
      const autoTranslateInProgress = parseBooleanParam(
        obj.autotranslateinprogress !== undefined ? obj.autotranslateinprogress : obj.AutoTranslateInProgress,
        false
      );
      obj.autotranslateinprogress = autoTranslateInProgress;
      obj.AutoTranslateInProgress = autoTranslateInProgress;
      if (obj.platforms !== undefined) {
        obj.Platforms = obj.platforms;
      }
      const rawDiff = obj.typesetdifficulty !== undefined ? obj.typesetdifficulty : obj.TypesetDifficulty;
      if (rawDiff !== undefined) {
        obj.typesetdifficulty = String(rawDiff || '').trim();
        obj.TypesetDifficulty = obj.typesetdifficulty;
      }
      const rawMode = obj.translationmode !== undefined ? obj.translationmode : obj.TranslationMode;
      if (rawMode !== undefined) {
        obj.translationmode = normalizeTranslationMode_(rawMode);
        obj.TranslationMode = obj.translationmode;
      }
      return obj;
    }).filter(item => item.manganame);
  } catch (err) {
    console.error('getMangaList Error:', err);
    return [];
  }
}

/**
 * Helper: หา ID ถัดไป
 */
function getNextId() {
  try {
    const sheet = getSheet();
    const data = sheet.getDataRange().getValues();
    if (data.length <= 1) return 1;
    
    let maxId = 0;
    for (let i = 1; i < data.length; i++) {
      const id = parseInt(data[i][0]);
      if (!isNaN(id) && id > maxId) maxId = id;
    }
    return maxId + 1;
  } catch (e) {
    return 1;
  }
}

/**
 * CREATE: บันทึกข้อมูลใหม่
 */
function addManga(manga) {
  try {
    const sheet = getSheet();
    let headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map(h => h.toString().toLowerCase().trim());
    
    if (headers.indexOf('excludetranslatepayout') === -1) {
      const newCol = sheet.getLastColumn() + 1;
      sheet.getRange(1, newCol).setValue('ExcludeTranslatePayout');
      if (sheet.getLastRow() > 1) {
        sheet.getRange(2, newCol, sheet.getLastRow() - 1, 1).setValue(false);
      }
      headers.push('excludetranslatepayout');
    }

    if (headers.indexOf('platforms') === -1) {
      const newCol = sheet.getLastColumn() + 1;
      sheet.getRange(1, newCol).setValue('Platforms');
      if (sheet.getLastRow() > 1) {
        sheet.getRange(2, newCol, sheet.getLastRow() - 1, 1).setValue('');
      }
      headers.push('platforms');
    }

    if (headers.indexOf('typesetdifficulty') === -1) {
      const newCol = sheet.getLastColumn() + 1;
      sheet.getRange(1, newCol).setValue('TypesetDifficulty');
      if (sheet.getLastRow() > 1) {
        sheet.getRange(2, newCol, sheet.getLastRow() - 1, 1).setValue('');
      }
      headers.push('typesetdifficulty');
    }

    if (headers.indexOf('autotranslateinprogress') === -1) {
      const newCol = sheet.getLastColumn() + 1;
      sheet.getRange(1, newCol).setValue('AutoTranslateInProgress');
      if (sheet.getLastRow() > 1) {
        sheet.getRange(2, newCol, sheet.getLastRow() - 1, 1).setValue(false);
      }
      headers.push('autotranslateinprogress');
    }

    if (headers.indexOf('translationmode') === -1) {
      const newCol = sheet.getLastColumn() + 1;
      sheet.getRange(1, newCol).setValue('TranslationMode');
      if (sheet.getLastRow() > 1) {
        sheet.getRange(2, newCol, sheet.getLastRow() - 1, 1).setValue('');
      }
      headers.push('translationmode');
    }

    const id = getNextId();
    const timestamp = new Date();
    
    const newRow = headers.map(header => {
      if (header === 'mangaid') return id;
      if (header === 'manganame') return manga.manganame || '';
      if (header === 'originalname') return manga.originalname || '';
      if (header === 'originalurl') return manga.originalurl || '';
      if (header === 'status') return manga.status || 'Ongoing';
      if (header === 'lastchapter') return manga.lastchapter || '0';
      if (header === 'lastupdated') return timestamp;
      if (header === 'needsextract') return manga.needsextract !== undefined ? parseBooleanParam(manga.needsextract, true) : true;
      if (header === 'releaseday') return manga.releaseday || 'None';
      if (header === 'costperchapter') return manga.costperchapter || 0;
      if (header === 'lockedtranslator') return manga.lockedtranslator || '';
      if (header === 'lockedtypesetter') return manga.lockedtypesetter || 'Tilly';
      if (header === 'lockedpublisher') return manga.lockedpublisher || 'Kikkuk';
      if (header === 'lockedposter') return manga.lockedposter || 'ภูมิ';
      if (header === 'notifyonadd') return manga.notifyonadd !== undefined ? parseBooleanParam(manga.notifyonadd, false) : false;
      if (header === 'slug') return manga.slug || '';
      if (header === 'isurgent') return manga.isurgent !== undefined ? parseBooleanParam(manga.isurgent, false) : false;
      if (header === 'translationdocurl') return manga.translationdocurl || '';

      if (header === 'scangroup') return manga.scangroup || manga.scanGroup || '';
      if (header === 'platforms') {
        if (Array.isArray(manga.platforms)) return manga.platforms.join(', ');
        return manga.platforms !== undefined ? manga.platforms : (manga.Platforms !== undefined ? manga.Platforms : '');
      }
      if (header === 'excludetranslatepayout') {
        const rawVal = manga.excludetranslatepayout !== undefined 
          ? manga.excludetranslatepayout 
          : (manga.ExcludeTranslatePayout !== undefined 
              ? manga.ExcludeTranslatePayout 
              : (manga.excludeTranslatePayout !== undefined ? manga.excludeTranslatePayout : undefined));
        return parseBooleanParam(rawVal, false);
      }
      if (header === 'typesetdifficulty') {
        const rawDiff = manga.typesetdifficulty !== undefined
          ? manga.typesetdifficulty
          : (manga.TypesetDifficulty !== undefined ? manga.TypesetDifficulty : manga.typesetDifficulty);
        return rawDiff !== undefined && rawDiff !== null ? String(rawDiff).trim() : '';
      }
      if (header === 'autotranslateinprogress') {
        const rawVal = manga.autotranslateinprogress !== undefined
          ? manga.autotranslateinprogress
          : (manga.AutoTranslateInProgress !== undefined
              ? manga.AutoTranslateInProgress
              : (manga.autoTranslateInProgress !== undefined ? manga.autoTranslateInProgress : undefined));
        return parseBooleanParam(rawVal, false);
      }
      if (header === 'translationmode') {
        const rawMode = manga.translationmode !== undefined
          ? manga.translationmode
          : (manga.TranslationMode !== undefined
              ? manga.TranslationMode
              : (manga.translationMode !== undefined ? manga.translationMode : manga.translation_mode));
        return normalizeTranslationMode_(rawMode);
      }
      return '';
    });

    sheet.appendRow(newRow);
    invalidateCache('mangaList');
    return {
      success: true,
      mangaId: id,
      list: getMangaList()
    };
  } catch (err) {
    return { error: 'Add Failed: ' + err.toString() };
  } finally {
  }
}

function addTeamMember(member) {
  try {
    const sheet = getSheet(TEAM_SHEET_NAME);
    const id = 'T' + new Date().getTime();
    sheet.appendRow([id, member.name, member.role, member.status || 'Active']);
    invalidateCache('teamList');
    return getTeamMembers();
  } catch (err) {
    return { error: 'Add Member Failed: ' + err.toString() };
  } finally {
  }
}

function deleteTeamMember(id) {
  try {
    const sheet = getSheet(TEAM_SHEET_NAME);
    const data = sheet.getDataRange().getValues();
    for (let i = 1; i < data.length; i++) {
      if (data[i][0].toString() === id.toString()) {
        sheet.deleteRow(i + 1);
        invalidateCache('teamList');
        return getTeamMembers();
      }
    }
    return { error: 'Member not found' };
  } catch (err) {
    return { error: 'Delete Member Failed: ' + err.toString() };
  } finally {
  }
}

function updateTeamMember(id, updatedMember) {
  try {
    const sheet = getSheet(TEAM_SHEET_NAME);
    const data = sheet.getDataRange().getValues();
    const headers = data[0].map(h => h.toString().toLowerCase().trim());
    
    for (let i = 1; i < data.length; i++) {
      if (data[i][0].toString() === id.toString()) {
        const rowNum = i + 1;
        headers.forEach((header, index) => {
          const colNum = index + 1;
          if (header === 'name') sheet.getRange(rowNum, colNum).setValue(updatedMember.name);
          if (header === 'role') sheet.getRange(rowNum, colNum).setValue(updatedMember.role);
          if (header === 'status') sheet.getRange(rowNum, colNum).setValue(updatedMember.status);
        });
        invalidateCache('teamList');
        return getTeamMembers();
      }
    }
    return { error: 'Member not found: ' + id };
  } catch (err) {
    return { error: 'Update Member Failed: ' + err.toString() };
  } finally {
  }
}

/**
 * UPDATE: แก้ไขข้อมูลมังงะ
 */
function updateManga(id, updatedManga) {
  try {
    const sheet = getSheet();
    let data = sheet.getDataRange().getValues();
    let headers = data[0].map(h => h.toString().toLowerCase().trim());
    
    if (headers.indexOf('excludetranslatepayout') === -1) {
      const newCol = sheet.getLastColumn() + 1;
      sheet.getRange(1, newCol).setValue('ExcludeTranslatePayout');
      if (sheet.getLastRow() > 1) {
        sheet.getRange(2, newCol, sheet.getLastRow() - 1, 1).setValue(false);
      }
      headers.push('excludetranslatepayout');
    }

    if (headers.indexOf('platforms') === -1) {
      const newCol = sheet.getLastColumn() + 1;
      sheet.getRange(1, newCol).setValue('Platforms');
      if (sheet.getLastRow() > 1) {
        sheet.getRange(2, newCol, sheet.getLastRow() - 1, 1).setValue('');
      }
      headers.push('platforms');
    }

    if (headers.indexOf('typesetdifficulty') === -1) {
      const newCol = sheet.getLastColumn() + 1;
      sheet.getRange(1, newCol).setValue('TypesetDifficulty');
      if (sheet.getLastRow() > 1) {
        sheet.getRange(2, newCol, sheet.getLastRow() - 1, 1).setValue('');
      }
      headers.push('typesetdifficulty');
    }

    if (headers.indexOf('autotranslateinprogress') === -1) {
      const newCol = sheet.getLastColumn() + 1;
      sheet.getRange(1, newCol).setValue('AutoTranslateInProgress');
      if (sheet.getLastRow() > 1) {
        sheet.getRange(2, newCol, sheet.getLastRow() - 1, 1).setValue(false);
      }
      headers.push('autotranslateinprogress');
    }

    if (headers.indexOf('translationmode') === -1) {
      const newCol = sheet.getLastColumn() + 1;
      sheet.getRange(1, newCol).setValue('TranslationMode');
      if (sheet.getLastRow() > 1) {
        sheet.getRange(2, newCol, sheet.getLastRow() - 1, 1).setValue('');
      }
      headers.push('translationmode');
    }
    
    for (let i = 1; i < data.length; i++) {
      if (data[i][0].toString() === id.toString()) {
        const rowNum = i + 1;
        headers.forEach((header, index) => {
          const colNum = index + 1;
          if (header === 'manganame') sheet.getRange(rowNum, colNum).setValue(updatedManga.manganame);
          if (header === 'originalname') sheet.getRange(rowNum, colNum).setValue(updatedManga.originalname);
          if (header === 'originalurl') sheet.getRange(rowNum, colNum).setValue(updatedManga.originalurl);
          if (header === 'status') sheet.getRange(rowNum, colNum).setValue(updatedManga.status);
          if (header === 'lastchapter') sheet.getRange(rowNum, colNum).setValue(updatedManga.lastchapter);
          if (header === 'lastupdated') sheet.getRange(rowNum, colNum).setValue(new Date());
          if (header === 'needsextract') sheet.getRange(rowNum, colNum).setValue(updatedManga.needsextract !== undefined ? parseBooleanParam(updatedManga.needsextract, true) : true);
          if (header === 'releaseday') sheet.getRange(rowNum, colNum).setValue(updatedManga.releaseday || 'None');
          if (header === 'costperchapter') sheet.getRange(rowNum, colNum).setValue(updatedManga.costperchapter || 0);
          if (header === 'lockedtranslator') sheet.getRange(rowNum, colNum).setValue(updatedManga.lockedtranslator || '');
          if (header === 'lockedtypesetter') sheet.getRange(rowNum, colNum).setValue(updatedManga.lockedtypesetter !== undefined ? updatedManga.lockedtypesetter : 'Tilly');
          if (header === 'lockedpublisher') sheet.getRange(rowNum, colNum).setValue(updatedManga.lockedpublisher !== undefined ? updatedManga.lockedpublisher : 'Kikkuk');
          if (header === 'lockedposter') sheet.getRange(rowNum, colNum).setValue(updatedManga.lockedposter !== undefined ? updatedManga.lockedposter : 'ภูมิ');
          if (header === 'notifyonadd') sheet.getRange(rowNum, colNum).setValue(updatedManga.notifyonadd !== undefined ? parseBooleanParam(updatedManga.notifyonadd, false) : false);
          if (header === 'slug') sheet.getRange(rowNum, colNum).setValue(updatedManga.slug || '');
          if (header === 'isurgent') sheet.getRange(rowNum, colNum).setValue(updatedManga.isurgent !== undefined ? parseBooleanParam(updatedManga.isurgent, false) : false);
          if (header === 'translationdocurl') sheet.getRange(rowNum, colNum).setValue(updatedManga.translationdocurl !== undefined ? updatedManga.translationdocurl : '');

          if (header === 'scangroup') sheet.getRange(rowNum, colNum).setValue(updatedManga.scangroup !== undefined ? updatedManga.scangroup : (updatedManga.scanGroup !== undefined ? updatedManga.scanGroup : ''));
          if (header === 'platforms') {
            const val = Array.isArray(updatedManga.platforms)
              ? updatedManga.platforms.join(', ')
              : (updatedManga.platforms !== undefined ? updatedManga.platforms : (updatedManga.Platforms !== undefined ? updatedManga.Platforms : ''));
            sheet.getRange(rowNum, colNum).setValue(val);
          }
          if (header === 'excludetranslatepayout') {
            const rawVal = updatedManga.excludetranslatepayout !== undefined 
              ? updatedManga.excludetranslatepayout 
              : (updatedManga.ExcludeTranslatePayout !== undefined 
                  ? updatedManga.ExcludeTranslatePayout 
                  : (updatedManga.excludeTranslatePayout !== undefined ? updatedManga.excludeTranslatePayout : undefined));
            sheet.getRange(rowNum, colNum).setValue(parseBooleanParam(rawVal, false));
          }
          if (header === 'typesetdifficulty') {
            const rawDiff = updatedManga.typesetdifficulty !== undefined
              ? updatedManga.typesetdifficulty
              : (updatedManga.TypesetDifficulty !== undefined ? updatedManga.TypesetDifficulty : updatedManga.typesetDifficulty);
            if (rawDiff !== undefined) {
              sheet.getRange(rowNum, colNum).setValue(rawDiff !== null ? String(rawDiff).trim() : '');
            }
          }
          if (header === 'autotranslateinprogress') {
            const rawVal = updatedManga.autotranslateinprogress !== undefined
              ? updatedManga.autotranslateinprogress
              : (updatedManga.AutoTranslateInProgress !== undefined
                  ? updatedManga.AutoTranslateInProgress
                  : (updatedManga.autoTranslateInProgress !== undefined ? updatedManga.autoTranslateInProgress : undefined));
            sheet.getRange(rowNum, colNum).setValue(parseBooleanParam(rawVal, false));
          }
          if (header === 'translationmode') {
            const rawMode = updatedManga.translationmode !== undefined
              ? updatedManga.translationmode
              : (updatedManga.TranslationMode !== undefined
                  ? updatedManga.TranslationMode
                  : (updatedManga.translationMode !== undefined ? updatedManga.translationMode : updatedManga.translation_mode));
            if (rawMode !== undefined) {
              sheet.getRange(rowNum, colNum).setValue(normalizeTranslationMode_(rawMode));
            }
          }
        });
        invalidateCache('mangaList');
        
        // ซิงค์ชื่อ, URL และเลขตอนล่าสุด ไปยัง RawTracker sheet ด้วย
        try {
          syncRawTrackerMangaInfo(id, updatedManga.manganame, updatedManga.originalurl, updatedManga.lastchapter);
        } catch (trkErr) {
          console.warn('Could not sync RawTracker info:', trkErr);
        }

        return getMangaList();
      }
    }
    return { error: 'ไม่พบข้อมูล ID: ' + id };
  } catch (err) {
    return { error: 'Update Failed: ' + err.toString() };
  } finally {
  }
}

/**
 * DELETE: ลบข้อมูลมังงะ
 */

/**
 * BATCH UPDATE: อัปเดตลิงก์ Google Docs รวมงานแปลสำหรับหลายมังงะพร้อมกัน
 */
function batchUpdateMangaDocLinks(docLinksMap) {
  try {
    const sheet = getSheet();
    ensureSheetHeaders(sheet, SHEET_NAME);
    const data = sheet.getDataRange().getValues();
    if (data.length <= 1) return { success: false, message: 'No manga found' };

    const headers = data[0].map(h => h.toString().toLowerCase().trim());
    let docUrlCol = headers.indexOf('translationdocurl');
    if (docUrlCol === -1) {
      const newCol = sheet.getLastColumn() + 1;
      sheet.getRange(1, newCol).setValue('TranslationDocUrl');
      docUrlCol = newCol - 1;
    }

    let updatedCount = 0;
    for (let i = 1; i < data.length; i++) {
      const mid = String(data[i][0]).trim();
      if (docLinksMap && docLinksMap.hasOwnProperty(mid)) {
        const link = docLinksMap[mid];
        sheet.getRange(i + 1, docUrlCol + 1).setValue(link || '');
        updatedCount++;
      }
    }

    invalidateCache('mangaList');
    return {
      success: true,
      updatedCount: updatedCount,
      list: getMangaList()
    };
  } catch (err) {
    return { error: 'Batch Update Manga Doc Links Failed: ' + err.toString() };
  } finally {
  }
}

/**
 * BATCH UPDATE: อัปเดตแพลตฟอร์มสำหรับหลายมังงะพร้อมกัน
 */
function batchUpdateMangaPlatforms(platformsMap, defaultPlatforms) {
  try {
    const sheet = getSheet();
    ensureSheetHeaders(sheet, SHEET_NAME);
    const data = sheet.getDataRange().getValues();
    if (data.length <= 1) return { success: false, message: 'No manga found' };

    const headers = data[0].map(h => h.toString().toLowerCase().trim());
    let platCol = headers.indexOf('platforms');
    if (platCol === -1) {
      const newCol = sheet.getLastColumn() + 1;
      sheet.getRange(1, newCol).setValue('Platforms');
      if (sheet.getLastRow() > 1) {
        sheet.getRange(2, newCol, sheet.getLastRow() - 1, 1).setValue('');
      }
      platCol = newCol - 1;
    }

    let updatedCount = 0;
    const values = [];
    for (let i = 1; i < data.length; i++) {
      const mid = String(data[i][0]).trim();
      let targetVal = null;
      if (platformsMap && platformsMap.hasOwnProperty(mid)) {
        targetVal = platformsMap[mid];
      } else if (defaultPlatforms !== undefined) {
        targetVal = defaultPlatforms;
      }
      
      if (targetVal !== null) {
        const strVal = Array.isArray(targetVal) ? targetVal.join(', ') : String(targetVal);
        values.push([strVal]);
        updatedCount++;
      } else {
        values.push([data[i][platCol] || '']);
      }
    }

    if (values.length > 0) {
      sheet.getRange(2, platCol + 1, values.length, 1).setValues(values);
    }

    invalidateCache('mangaList');
    return {
      success: true,
      updatedCount: updatedCount,
      list: getMangaList()
    };
  } catch (err) {
    return { error: 'Batch Update Manga Platforms Failed: ' + err.toString() };
  } finally {
  }
}

/**
 * BATCH UPDATE: อัปเดตลิงก์แพลตฟอร์ม (ReadRealmURL, KairewURL, ChaplyURL) สำหรับหลายมังงะพร้อมกัน
 */
function batchUpdateMangaPlatformUrls(urlsMap) {
  try {
    const sheet = getSheet();
    ensureSheetHeaders(sheet, SHEET_NAME);
    const data = sheet.getDataRange().getValues();
    if (data.length <= 1) return { success: false, message: 'No manga found' };

    const headers = data[0].map(h => h.toString().toLowerCase().trim());
    const colDefs = [
      { key: 'readrealm', headerName: 'ReadRealmURL', lower: 'readrealmurl' },
      { key: 'readrealm_account', headerName: 'ReadRealmAccount', lower: 'readrealmaccount' },
      { key: 'kairew', headerName: 'KairewURL', lower: 'kairewurl' },
      { key: 'chaply', headerName: 'ChaplyURL', lower: 'chaplyurl' }
    ];

    const colIndices = {};
    colDefs.forEach(def => {
      let idx = headers.indexOf(def.lower);
      if (idx === -1) {
        const newCol = sheet.getLastColumn() + 1;
        sheet.getRange(1, newCol).setValue(def.headerName);
        if (sheet.getLastRow() > 1) {
          sheet.getRange(2, newCol, sheet.getLastRow() - 1, 1).setValue('');
        }
        idx = newCol - 1;
        headers.push(def.lower);
      }
      colIndices[def.key] = idx;
    });

    let updatedCount = 0;
    const colValues = { readrealm: [], readrealm_account: [], kairew: [], chaply: [] };
    for (let i = 1; i < data.length; i++) {
      const mid = String(data[i][0]).trim();
      const entry = (urlsMap && urlsMap.hasOwnProperty(mid)) ? urlsMap[mid] : null;
      if (entry) updatedCount++;

      colDefs.forEach(def => {
        const existingVal = data[i][colIndices[def.key]] || '';
        const nextVal = (entry && entry[def.key] !== undefined && entry[def.key] !== null)
          ? String(entry[def.key]).trim()
          : existingVal;
        colValues[def.key].push([nextVal]);
      });
    }

    colDefs.forEach(def => {
      if (colValues[def.key].length > 0) {
        sheet.getRange(2, colIndices[def.key] + 1, colValues[def.key].length, 1).setValues(colValues[def.key]);
      }
    });

    invalidateCache('mangaList');
    return {
      success: true,
      updatedCount: updatedCount,
      list: getMangaList()
    };
  } catch (err) {
    return { error: 'Batch Update Manga Platform URLs Failed: ' + err.toString() };
  } finally {
  }
}

function deleteManga(id) {
  try {
    const sheet = getSheet();
    const data = sheet.getDataRange().getValues();
    
    for (let i = 1; i < data.length; i++) {
      if (data[i][0].toString() === id.toString()) {
        sheet.deleteRow(i + 1);
        invalidateCache('mangaList');

        // ลบออกจาก RawTracker sheet ด้วยเพื่อไม่ให้ตกค้างในระบบติดตาม
        try {
          deleteRawTrackerByMangaId(id);
        } catch (trkErr) {
          console.warn('Could not delete from RawTracker:', trkErr);
        }

        return getMangaList();
      }
    }
    return { error: 'ไม่พบข้อมูลในการลบ' };
  } catch (err) {
    return { error: 'Delete Failed: ' + err.toString() };
  } finally {
  }
}

/**
 * QUEUE OPERATIONS (Direct Dynamic Query)
 */
function isDashOrEmptyTypesetter(val) {
  if (val === undefined || val === null) return true;
  const s = String(val).trim();
  return !s || s === '-' || s === '–' || s === '—' || s === '−' || s === '‑' || s === '_';
}

function getWorkQueue(forceRefresh = false, month = 'all', year = 'all', includeIncomplete = false) {
  try {
    const sheet = getSheet(QUEUE_SHEET_NAME);
    const data = sheet.getDataRange().getValues();
    if (data.length <= 1) return [];

    const headers = data.shift().map(h => h.toString().toLowerCase().trim());
    const mStr = month !== undefined && month !== null && month !== '' ? String(month) : 'all';
    const yStr = year !== undefined && year !== null && year !== '' ? String(year) : 'all';

    const mangaList = getMangaList();
    const mangaMap = {};
    for (let m = 0; m < mangaList.length; m++) {
      mangaMap[String(mangaList[m].mangaid)] = mangaList[m];
    }

    const teamMembers = getTeamMembers();
    const tillyMember = (teamMembers || []).find(m => String(m.name || '').trim().toLowerCase() === 'tilly');
    const defaultTypesetter = tillyMember ? tillyMember.name : 'Tilly';

    const results = [];
    for (let r = 0; r < data.length; r++) {
      const row = data[r];
      let obj = {};
      for (let i = 0; i < headers.length; i++) {
        let val = row[i];
        if (val instanceof Date) val = val.toISOString();
        obj[headers[i]] = val;
      }
      if (!obj.poststatus || String(obj.poststatus).trim() === '') obj.poststatus = 'รอเริ่ม';
      if (!obj.uploadstatus || String(obj.uploadstatus).trim() === '') obj.uploadstatus = 'รอเริ่ม';

      if (!obj.translatorname || String(obj.translatorname).trim() === '') {
        const m = mangaMap[String(obj.mangaid)];
        const locked = m && m.lockedtranslator ? String(m.lockedtranslator).trim() : '';
        if (locked.toLowerCase().includes('pratchaya')) {
          obj.translatorname = m.lockedtranslator;
        } else if (locked) {
          obj.translatorname = m.lockedtranslator;
        } else {
          obj.translatorname = 'เร';
        }
      }

      if (isDashOrEmptyTypesetter(obj.typesettername)) {
        const mt = mangaMap[String(obj.mangaid)];
        const lockedTs = mt && mt.lockedtypesetter ? String(mt.lockedtypesetter).trim() : '';
        obj.typesettername = lockedTs || defaultTypesetter;
      }

      if ((!obj.publishername || String(obj.publishername).trim() === '') && String(obj.publishstatus || '').trim() !== 'เสร็จแล้ว') {
        const mp = mangaMap[String(obj.mangaid)];
        obj.publishername = (mp && mp.lockedpublisher ? String(mp.lockedpublisher).trim() : '') || 'Kikkuk';
      }
      if ((!obj.postername || String(obj.postername).trim() === '') && String(obj.poststatus || '').trim() !== 'เสร็จแล้ว') {
        const mq = mangaMap[String(obj.mangaid)];
        obj.postername = (mq && mq.lockedposter ? String(mq.lockedposter).trim() : '') || 'ภูมิ';
      }

      const transStr = String(obj.translatorname || '').toLowerCase();
      const isPratchaya = transStr.includes('pratchaya');

      if (!obj.extractorname || String(obj.extractorname).trim() === '') {
        obj.extractorname = 'Kikkuk';
      }
      const extractorStr = String(obj.extractorname || '').toLowerCase();
      const isKikkukExtractDone = (extractorStr.includes('kikuk') || extractorStr.includes('kikkuk')) && String(obj.extractstatus || '').trim() === 'เสร็จแล้ว';

      if (isPratchaya) {
        obj.ocrstatus = 'skip';
        obj.extractstatus = 'skip';
      } else if (isKikkukExtractDone) {
        obj.ocrstatus = 'skip';
      } else if (!obj.ocrstatus || String(obj.ocrstatus).trim() === '') {
        const isUpDone = String(obj.uploadstatus).trim() === 'เสร็จแล้ว';
        const isExDone = String(obj.extractstatus).trim() === 'เสร็จแล้ว';
        obj.ocrstatus = (isUpDone && isExDone) ? 'เสร็จแล้ว' : 'รอเริ่ม';
      }
      if (!obj.translatestatus || String(obj.translatestatus).trim() === '') obj.translatestatus = 'รอเริ่ม';
      if (!obj.psdstatus || String(obj.psdstatus).trim() === '') {
        obj.psdstatus = isPratchaya ? 'skip' : 'รอเริ่ม';
      }
      if (!obj.typesetstatus || String(obj.typesetstatus).trim() === '') obj.typesetstatus = 'รอเริ่ม';
      if (!obj.publishstatus || String(obj.publishstatus).trim() === '') obj.publishstatus = 'รอเริ่ม';

      if (mStr === 'all' && yStr === 'all') {
        results.push(obj);
      } else {
        let d = null;
        const idNum = parseInt(obj.queueid);
        if (!isNaN(idNum) && idNum > 1000000000000 && idNum < 2500000000000) {
          d = new Date(idNum);
        } else if (obj.createdat) {
          d = new Date(obj.createdat);
        }
        
        const isDateValid = d && !isNaN(d.getTime());
        const isMatchingPeriod = isDateValid && (mStr === 'all' || String(d.getMonth() + 1) === mStr) && (yStr === 'all' || String(d.getFullYear()) === yStr);
        const isIncomplete = obj.poststatus !== 'เสร็จแล้ว';

        if (isMatchingPeriod || (includeIncomplete && isIncomplete)) {
          results.push(obj);
        }
      }
    }
    return results;
  } catch (err) {
    console.error('getWorkQueue Error:', err);
    return [];
  }
}

function isDoneStatusValue_(val) {
  const s = String(val || '').trim().toLowerCase();
  return s === 'เสร็จแล้ว' || s === 'done';
}

function isAutoTranslateInProgress_(manga) {
  if (!manga) return false;
  const rawVal = manga.autotranslateinprogress !== undefined
    ? manga.autotranslateinprogress
    : (manga.AutoTranslateInProgress !== undefined
        ? manga.AutoTranslateInProgress
        : manga.autoTranslateInProgress);
  return parseBooleanParam(rawVal, false);
}

function resolveInitialTranslateStatus_(queueData, manga) {
  const raw = String((queueData && queueData.translatestatus) || '').trim();
  if (raw && raw !== 'รอเริ่ม') return raw;
  return isAutoTranslateInProgress_(manga) ? 'กำลังทำ' : 'รอเริ่ม';
}

function shouldAutoSetTranslateInProgress_(currentTranslateStatus, manga) {
  if (!isAutoTranslateInProgress_(manga)) return false;
  const s = String(currentTranslateStatus || '').trim();
  return s === '' || s === 'รอเริ่ม';
}

function addQueue(queueData) {
  try {
    const sheet = getSheet(QUEUE_SHEET_NAME);
    const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map(h => h.toString().toLowerCase().trim());
    
    const id = new Date().getTime(); 
    const now = new Date();
    const mangaList = getMangaList();
    const manga = mangaList.find(m => m.mangaid.toString() === queueData.mangaid.toString());
    const teamMembers = getTeamMembers();
    const tillyMember = (teamMembers || []).find(m => String(m.name || '').trim().toLowerCase() === 'tilly');
    const defaultTypesetter = tillyMember ? tillyMember.name : 'Tilly';
    
    const newRow = headers.map(header => {
      if (header === 'queueid') return id;
      if (header === 'createdat') return now;
      if (header === 'mangaid') return queueData.mangaid;
      if (header === 'chapter') return queueData.chapter;
      
      if (header === 'uploadstatus') return queueData.uploadstatus || 'รอเริ่ม';
      const isPratchayaOnAdd = String((manga && manga.lockedtranslator) || queueData.translatorname || '').toLowerCase().includes('pratchaya');

      if (header === 'ocrstatus') {
        if (isPratchayaOnAdd) return 'skip';
        const extStr = String(queueData.extractorname || 'kikkuk').toLowerCase();
        const isKikExtractDone = (extStr.includes('kikuk') || extStr.includes('kikkuk')) && String(queueData.extractstatus || '').trim() === 'เสร็จแล้ว';
        if (isKikExtractDone) return 'skip';
        return queueData.ocrstatus || 'รอเริ่ม';
      }
      if (header === 'extractstatus') {
        if (isPratchayaOnAdd) return 'skip';
        if (queueData.extractstatus && String(queueData.extractstatus).trim() !== '') {
          return queueData.extractstatus;
        }
        return 'skip';
      }
      if (header === 'translatestatus') return resolveInitialTranslateStatus_(queueData, manga);
      if (header === 'typesetstatus') return queueData.typesetstatus || 'รอเริ่ม';
      if (header === 'publishstatus') return queueData.publishstatus || 'รอเริ่ม';
      if (header === 'poststatus') return queueData.poststatus || 'รอเริ่ม';

      if (header === 'uploadername') return queueData.uploadername || '';
      if (header === 'extractorname') return queueData.extractorname || 'Kikkuk';
      if (header === 'translatorname') {
        if (manga && manga.lockedtranslator && String(manga.lockedtranslator).trim() !== '') {
          return manga.lockedtranslator;
        }
        if (queueData.translatorname && String(queueData.translatorname).trim() !== '') {
          return queueData.translatorname;
        }
        return 'เร';
      }
      if (header === 'typesettername') {
        const val = queueData.typesettername ? String(queueData.typesettername).trim() : '';
        if (val && !isDashOrEmptyTypesetter(val)) {
          return val;
        }
        if (manga && manga.lockedtypesetter && String(manga.lockedtypesetter).trim() !== '') {
          return manga.lockedtypesetter;
        }
        return defaultTypesetter;
      }
      if (header === 'typesettype' || header === 'typesetratetype') return queueData.typesettype || queueData.typesetratetype || 'จีน';
      if (header === 'publishername') return queueData.publishername || (manga && manga.lockedpublisher) || '';
      if (header === 'postername') return queueData.postername || (manga && manga.lockedposter) || '';

      if (header === 'worklink') return queueData.worklink || '';
      if (header === 'note') return queueData.note || '';
      if (header === 'chaptertitle') return queueData.chaptertitle || queueData.chapterTitle || '';

      if (header.endsWith('time') && header !== 'editingtime') {
        if (queueData[header] !== undefined && queueData[header] !== null && String(queueData[header]).trim() !== '') {
          return queueData[header];
        }
        const stepKey = header.replace(/time$/, '');
        if (isDoneStatusValue_(queueData[stepKey + 'status'])) {
          return now;
        }
      }

      return '';
    });

    sheet.appendRow(newRow);
    // อัปเดตเลขตอนล่าสุดใน Mangas เฉพาะเมื่อคิวถูกเพิ่มเข้ามาด้วยสถานะเสร็จสิ้นแล้วเท่านั้น (เช่น โพสต์หรือเผยแพร่แล้ว)
    const isQueueFinished = (queueData.poststatus === 'เสร็จแล้ว') || (queueData.publishstatus === 'เสร็จแล้ว');
    if (isQueueFinished) {
      syncMangaStatus(queueData.mangaid, queueData.chapter);
    }
    
    try {
      if (manga && (manga.notifyonadd === true || manga.notifyonadd === 'true')) {
        let message = `🆕 <b>เพิ่มคิวงานใหม่! (Manual)</b>\n\nเรื่อง: <b>${manga.manganame}</b>\nตอนที่: ${queueData.chapter}\nสถานะ: เริ่มต้นเข้าระบบแล้ว`;
        // ไม่วางลิงก์ในข้อความแจ้งเตือนอัตโนมัติ ใช้ติ๊ก "เสร็จแล้ว" แทน
        if (queueData.uploadstatus === 'เสร็จแล้ว') {
          message += `\n- [x] อัป Raw เสร็จแล้ว`;
        }
        sendTelegramNotification(message);
      }
    } catch (e) {
      console.error('Error in addQueue notification:', e);
    }

    try {
      if (queueData && queueData.source === 'raw_tracker') {
        const mangaName = manga ? manga.manganame : 'มังงะไม่ทราบชื่อ';
        const isUrgent = Boolean(manga && (manga.isurgent === true || String(manga.isurgent).toLowerCase() === 'true' || manga.isurgent === 1 || String(manga.isurgent) === '1'));
        const urgencyLabel = isUrgent ? '🔥 ด่วน' : 'ปกติ';
        const assignedTranslator = (queueData.translatorname && String(queueData.translatorname).trim() !== '')
          ? String(queueData.translatorname).trim()
          : (manga && manga.lockedtranslator && String(manga.lockedtranslator).trim() !== '')
            ? String(manga.lockedtranslator).trim()
            : 'เร';
        const lineMessage = [
          '🆕 มีตอนใหม่เข้าคิวแล้ว!',
          `เรื่อง: ${mangaName}`,
          `ตอนที่: ${queueData.chapter}`,
          `ความเร่งด่วน: ${urgencyLabel}`,
          `นักแปลที่จองไว้: ${assignedTranslator}`
        ].join('\n');
        sendLineNotification(lineMessage);
      }
    } catch (lineErr) {
      console.error('Error in addQueue LINE notification:', lineErr);
    }

    invalidateCache(['workQueue', 'mangaList']);
    return { success: true, queue: getWorkQueue(true), manga: getMangaList() };
  } catch (err) {
    return { error: 'Add Queue Failed: ' + err.toString() };
  } finally {
  }
}

function updateQueueStep(queueId, step, status, assignee, link, note, typesetType) {
  try {
    const sheet = getSheet(QUEUE_SHEET_NAME);
    const data = sheet.getDataRange().getValues();
    const headers = data[0].map(h => h.toString().toLowerCase().trim());
    
    const assigneeHeaders = {
      'upload': 'uploadername',
      'extract': 'extractorname',
      'translate': 'translatorname',
      'psd': 'psdname',
      'typeset': 'typesettername',
      'publish': 'publishername',
      'post': 'postername'
    };
    const assigneeHeader = assigneeHeaders[step.toLowerCase()] || (step.toLowerCase() + 'name');

    const statusCol = headers.indexOf(step.toLowerCase() + 'status') + 1;
    const nameCol = headers.indexOf(assigneeHeader) + 1;
    const timeCol = headers.indexOf(step.toLowerCase() + 'time') + 1;
    const linkCol = headers.indexOf('worklink') + 1;
    const noteCol = headers.indexOf('note') + 1;
    
    if (statusCol === 0) throw new Error('Step not found: ' + step);

    for (let i = 1; i < data.length; i++) {
      if (data[i][0].toString() === queueId.toString()) {
        const rowNum = i + 1;
        const oldStatus = data[i][statusCol - 1];
        
        sheet.getRange(rowNum, statusCol).setValue(status);
        if (isDoneStatusValue_(status) && timeCol > 0) {
          const existingTime = data[i][timeCol - 1];
          if (!isDoneStatusValue_(oldStatus) || !existingTime || String(existingTime).trim() === '') {
            sheet.getRange(rowNum, timeCol).setValue(new Date());
          }
        } else if (step.toLowerCase() === 'glossary' && timeCol > 0) {
          sheet.getRange(rowNum, timeCol).setValue('');
        }
        
        if (step.toLowerCase() === 'publish' && status === 'เสร็จแล้ว') {
          const postStatusCol = headers.indexOf('poststatus') + 1;
          if (postStatusCol > 0) {
            const currentPostStatus = data[i][postStatusCol - 1];
            if (!currentPostStatus || currentPostStatus.toString().trim() === '') {
              sheet.getRange(rowNum, postStatusCol).setValue('รอเริ่ม');
            }
          }
        }

        if (step.toLowerCase() === 'upload' && isDoneStatusValue_(status) && !isDoneStatusValue_(oldStatus)) {
          const rowMangaId = headers.indexOf('mangaid') !== -1 ? data[i][headers.indexOf('mangaid')] : '';
          const mangaObj = getMangaById(rowMangaId);
          const transStatusCol = headers.indexOf('translatestatus') + 1;
          if (transStatusCol > 0 && shouldAutoSetTranslateInProgress_(data[i][transStatusCol - 1], mangaObj)) {
            sheet.getRange(rowNum, transStatusCol).setValue('กำลังทำ');
          }
        }

        if (step.toLowerCase() === 'translate') {
          const effectiveAssignee = assignee !== undefined ? assignee : data[i][headers.indexOf('translatorname')];
          const transStr = String(effectiveAssignee || '').toLowerCase();
          const rowMangaId = headers.indexOf('mangaid') !== -1 ? data[i][headers.indexOf('mangaid')] : '';
          let mangaObj = null;

          if (isDoneStatusValue_(status) && !isDoneStatusValue_(oldStatus)) {
            mangaObj = getMangaById(rowMangaId);
            if (mangaObj && String(mangaObj.translationdocurl || '').trim() !== '') {
              const glossaryStatusCol = headers.indexOf('glossarystatus') + 1;
              const glossaryTimeCol = headers.indexOf('glossarytime') + 1;
              if (glossaryStatusCol > 0) sheet.getRange(rowNum, glossaryStatusCol).setValue('รออัปเดต');
              if (glossaryTimeCol > 0) sheet.getRange(rowNum, glossaryTimeCol).setValue('');
            }
          }

          const psdStatusCol = headers.indexOf('psdstatus') + 1;
          if (transStr.includes('pratchaya')) {
            const ocrStatusCol = headers.indexOf('ocrstatus') + 1;
            const extractStatusCol = headers.indexOf('extractstatus') + 1;
            if (ocrStatusCol > 0) sheet.getRange(rowNum, ocrStatusCol).setValue('skip');
            if (extractStatusCol > 0) sheet.getRange(rowNum, extractStatusCol).setValue('skip');
            if (psdStatusCol > 0) sheet.getRange(rowNum, psdStatusCol).setValue('skip');
          } else if (status === 'เสร็จแล้ว') {
            const currentPsd = psdStatusCol > 0 ? String(data[i][psdStatusCol - 1] || '').trim() : '';
            if (currentPsd !== 'เสร็จแล้ว' && currentPsd !== 'กำลังทำ') {
              const rowWorkLink = data[i][headers.indexOf('worklink')];
              const rowChapter = data[i][headers.indexOf('chapter')];
              if (!mangaObj) mangaObj = getMangaById(rowMangaId);
              const targetDocUrl = mangaObj ? (mangaObj.translationdocurl || '') : '';

              if (psdStatusCol > 0) sheet.getRange(rowNum, psdStatusCol).setValue('กำลังทำ');
              const psdTimeCol = headers.indexOf('psdtime') + 1;
              if (psdTimeCol > 0) sheet.getRange(rowNum, psdTimeCol).setValue(new Date());
              const psdNameCol = headers.indexOf('psdname') + 1;
              if (psdNameCol > 0) sheet.getRange(rowNum, psdNameCol).setValue('GitHub Actions');

              try {
                triggerExportPsdWorkflow({
                  queueId: queueId,
                  workLink: rowWorkLink,
                  mangaId: rowMangaId,
                  mangaName: mangaObj ? mangaObj.manganame : '',
                  chapterNum: rowChapter,
                  docUrl: targetDocUrl
                });
              } catch (dispatchErr) {
                console.warn('Auto-dispatch Export PSD error in updateQueueStep:', dispatchErr);
              }
            }
          }
        }

        if (step.toLowerCase() === 'extract' && status === 'เสร็จแล้ว') {
          const effectiveAssignee = assignee !== undefined ? assignee : data[i][headers.indexOf('extractorname')];
          const assigneeStr = String(effectiveAssignee || '').toLowerCase();
          if (assigneeStr.includes('kikuk') || assigneeStr.includes('kikkuk')) {
            const ocrStatusCol = headers.indexOf('ocrstatus') + 1;
            if (ocrStatusCol > 0) {
              sheet.getRange(rowNum, ocrStatusCol).setValue('skip');
            }
          }
        }
        
        if (nameCol > 0 && assignee !== undefined) {
          let assignedName = assignee;
          if (step.toLowerCase() === 'typeset') {
            const teamMembers = getTeamMembers();
            const tillyMember = (teamMembers || []).find(m => String(m.name || '').trim().toLowerCase() === 'tilly');
            const defaultTypesetter = tillyMember ? tillyMember.name : 'Tilly';
            if (isDashOrEmptyTypesetter(assignedName)) {
              assignedName = defaultTypesetter;
            }
          }
          sheet.getRange(rowNum, nameCol).setValue(assignedName);
        }
        
        if (typesetType) {
          const typesetTypeCol = headers.indexOf('typesettype') + 1;
          if (typesetTypeCol > 0) {
            sheet.getRange(rowNum, typesetTypeCol).setValue(typesetType);
          }
        }
        
        if (isDoneStatusValue_(status) && step.toLowerCase() !== 'glossary') {
          if (!isDoneStatusValue_(oldStatus)) {
            
            try {
              const mangaId = data[i][headers.indexOf('mangaid')];
              const chapter = data[i][headers.indexOf('chapter')];
              if (mangaId && chapter) {
                syncMangaStatus(mangaId, chapter);
              }
              const mangaName = getMangaNameById(mangaId);
              const stepLabel = getStepLabel(step);
              
              let message = `✅ <b>งานเสร็จแล้ว!</b>\n\nเรื่อง: <b>${mangaName}</b>\nตอนที่: ${chapter}\nขั้นตอน: <b>${stepLabel}</b>\nโดย: ${assignee || 'ไม่ระบุ'}`;
              
              const existingLinks = data[i][linkCol - 1] || '';
              const finalLink = link || extractLinkForStep(existingLinks, step);

              // ไม่วางลิงก์ในข้อความแจ้งเตือนอัตโนมัติ ใช้ติ๊ก "เสร็จแล้ว" แทน
              if (finalLink) {
                message += `\n- [x] ${stepLabel} เสร็จแล้ว`;
              }
              sendTelegramNotification(message);

              if (step.toLowerCase() === 'publish' || step.toLowerCase() === 'post') {
                try {
                  const mangaList = getMangaList();
                  const manga = mangaList.find(m => m.mangaid.toString() === mangaId.toString());
                  if (manga && manga.slug) {
                    const range = parseChapterRange(chapter);
                    updateMangaEpisodeOnWebsite(manga.slug, range.end);
                  }
                } catch (aue) {
                  console.error('Error triggering auto-update in updateQueueStep:', aue);
                }
                // เมื่อขั้นตอนเผยแพร่หรือโพสต์เสร็จแล้ว ให้ซิงค์เลขตอนล่าสุดไปยังตาราง Mangas และ RawTracker
                syncMangaStatus(mangaId, chapter);
              }
            } catch (te) {
              console.error('Telegram notification error in updateQueueStep:', te);
            }
          }
        }
        
        if (link && linkCol > 0 && step.toLowerCase() !== 'ocr') {
          const currentLink = data[i][linkCol - 1] || '';
          const stepLabel = getStepLabel(step);
          let links = currentLink.toString().split('\n').filter(l => l.trim());
          links = links.filter(l => !l.startsWith('[' + stepLabel + ']'));
          if (link.trim()) {
            links.push('[' + stepLabel + '] ' + link.trim());
          }
          const newLink = links.join('\n');
          sheet.getRange(rowNum, linkCol).setValue(newLink);
        }
        
        if (note && noteCol > 0) {
          const currentNote = data[i][noteCol - 1] || '';
          const stepLabel = getStepLabel(step);
          const newNote = currentNote ? currentNote + '\n[' + stepLabel + '] ' + note : '[' + stepLabel + '] ' + note;
          sheet.getRange(rowNum, noteCol).setValue(newNote);
        }
        
        invalidateCache('workQueue');
        return { success: true, queue: getWorkQueue(true) };
      }
    }
    return { error: 'Queue ID not found' };
  } catch (err) {
    return { error: 'Update Step Failed: ' + err.toString() };
  } finally {
  }
}

function bulkUpdateQueueStep(queueIds, step, status, assignee) {
  try {
    if (!queueIds || !Array.isArray(queueIds) || queueIds.length === 0) {
      return { error: 'กรุณาเลือกรายการคิวงานที่ต้องการอัปเดต' };
    }
    if (!step) {
      return { error: 'ไม่พบขั้นตอนที่ต้องการอัปเดต' };
    }

    const sheet = getSheet(QUEUE_SHEET_NAME);
    const data = sheet.getDataRange().getValues();
    if (data.length <= 1) {
      return { error: 'ไม่มีข้อมูลคิวงานในระบบ' };
    }

    const headers = data[0].map(h => h.toString().toLowerCase().trim());
    const stepLower = step.toLowerCase().trim();

    const assigneeHeaders = {
      'upload': 'uploadername',
      'extract': 'extractorname',
      'translate': 'translatorname',
      'psd': 'psdname',
      'typeset': 'typesettername',
      'publish': 'publishername',
      'post': 'postername'
    };
    const assigneeHeader = assigneeHeaders[stepLower] || (stepLower + 'name');

    const statusColIndex = headers.indexOf(stepLower + 'status');
    const nameColIndex = headers.indexOf(assigneeHeader);
    const timeColIndex = headers.indexOf(stepLower + 'time');
    const mangaIdColIndex = headers.indexOf('mangaid');
    const chapterColIndex = headers.indexOf('chapter');
    const postStatusColIndex = headers.indexOf('poststatus');
    const glossaryStatusColIndex = headers.indexOf('glossarystatus');
    const glossaryTimeColIndex = headers.indexOf('glossarytime');

    if (statusColIndex === -1) {
      return { error: 'ไม่พบคอลัมน์สำหรับขั้นตอน: ' + step };
    }

    const targetIds = new Set(queueIds.map(id => id.toString().trim()));
    const now = new Date();
    let updatedCount = 0;
    let bulkPsdDispatchedCount = 0;
    const finishedItems = [];
    const shouldUpdateAssignee = assignee !== undefined && assignee !== null && assignee !== '' && assignee !== '__KEEP__';
    let mangaMap = null;
    if ((stepLower === 'translate' || stepLower === 'upload') && isDoneStatusValue_(status)) {
      const mangaList = getMangaList();
      mangaMap = {};
      for (let m = 0; m < mangaList.length; m++) {
        mangaMap[String(mangaList[m].mangaid)] = mangaList[m];
      }
    }

    for (let i = 1; i < data.length; i++) {
      const currentId = data[i][0].toString().trim();
      if (targetIds.has(currentId)) {
        const oldStatus = data[i][statusColIndex];

        data[i][statusColIndex] = status;

        if (stepLower === 'publish' && status === 'เสร็จแล้ว' && postStatusColIndex !== -1) {
          const currentPostVal = data[i][postStatusColIndex];
          if (!currentPostVal || currentPostVal.toString().trim() === '') {
            data[i][postStatusColIndex] = 'รอเริ่ม';
          }
        }

        if (stepLower === 'upload' && isDoneStatusValue_(status) && !isDoneStatusValue_(oldStatus)) {
          const rowMangaId = mangaIdColIndex !== -1 ? data[i][mangaIdColIndex] : '';
          const mangaObj = (mangaMap && rowMangaId !== '') ? (mangaMap[String(rowMangaId)] || null) : null;
          const transStatusColIndex = headers.indexOf('translatestatus');
          if (transStatusColIndex !== -1 && shouldAutoSetTranslateInProgress_(data[i][transStatusColIndex], mangaObj)) {
            data[i][transStatusColIndex] = 'กำลังทำ';
          }
        }

        if (stepLower === 'translate') {
          const transStr = String((shouldUpdateAssignee ? assignee : data[i][headers.indexOf('translatorname')]) || '').toLowerCase();
          const rowMangaId = mangaIdColIndex !== -1 ? data[i][mangaIdColIndex] : '';
          const mangaObj = (mangaMap && rowMangaId !== '') ? (mangaMap[String(rowMangaId)] || null) : null;

          if (isDoneStatusValue_(status) && !isDoneStatusValue_(oldStatus)) {
            if (mangaObj && String(mangaObj.translationdocurl || '').trim() !== '') {
              if (glossaryStatusColIndex !== -1) data[i][glossaryStatusColIndex] = 'รออัปเดต';
              if (glossaryTimeColIndex !== -1) data[i][glossaryTimeColIndex] = '';
            }
          }

          const psdStatusColIndex = headers.indexOf('psdstatus');
          if (transStr.includes('pratchaya')) {
            const ocrStatusColIndex = headers.indexOf('ocrstatus');
            const extractStatusColIndex = headers.indexOf('extractstatus');
            if (ocrStatusColIndex !== -1) data[i][ocrStatusColIndex] = 'skip';
            if (extractStatusColIndex !== -1) data[i][extractStatusColIndex] = 'skip';
            if (psdStatusColIndex !== -1) data[i][psdStatusColIndex] = 'skip';
          } else if (status === 'เสร็จแล้ว') {
            const currentPsd = psdStatusColIndex !== -1 ? String(data[i][psdStatusColIndex] || '').trim() : '';
            if (currentPsd !== 'เสร็จแล้ว' && currentPsd !== 'กำลังทำ' && currentPsd.toLowerCase() !== 'skip') {
              if (bulkPsdDispatchedCount < 1) {
                if (psdStatusColIndex !== -1) data[i][psdStatusColIndex] = 'กำลังทำ';
                const psdTimeColIndex = headers.indexOf('psdtime');
                if (psdTimeColIndex !== -1) data[i][psdTimeColIndex] = now;
                const psdNameColIndex = headers.indexOf('psdname');
                if (psdNameColIndex !== -1) data[i][psdNameColIndex] = 'GitHub Actions';
                bulkPsdDispatchedCount++;

                try {
                  const rowWorkLink = data[i][headers.indexOf('worklink')];
                  const rowChapter = data[i][headers.indexOf('chapter')];
                  const psdMangaObj = mangaObj || getMangaById(rowMangaId);
                  triggerExportPsdWorkflow({
                    queueId: currentId,
                    workLink: rowWorkLink,
                    mangaId: rowMangaId,
                    mangaName: psdMangaObj ? psdMangaObj.manganame : '',
                    chapterNum: rowChapter,
                    docUrl: psdMangaObj ? (psdMangaObj.translationdocurl || '') : ''
                  });
                } catch (be) {
                  console.warn('Auto-dispatch Export PSD error in bulkUpdateQueueStep:', be);
                }
              } else {
                // คิวที่เหลือตั้งเป็น 'รอเริ่ม' เพื่อให้ Auto-Chain และ GAS Scheduler รันต่อทีละคิวไม่ให้ชนกัน
                if (psdStatusColIndex !== -1 && !currentPsd) {
                  data[i][psdStatusColIndex] = 'รอเริ่ม';
                }
              }
            }
          }
        }

        if (stepLower === 'extract' && status === 'เสร็จแล้ว') {
          const effectiveAssignee = shouldUpdateAssignee ? assignee : data[i][headers.indexOf('extractorname')];
          const assigneeStr = String(effectiveAssignee || '').toLowerCase();
          if (assigneeStr.includes('kikuk') || assigneeStr.includes('kikkuk')) {
            const ocrStatusColIndex = headers.indexOf('ocrstatus');
            if (ocrStatusColIndex !== -1) {
              data[i][ocrStatusColIndex] = 'skip';
            }
          }
        }

        if (shouldUpdateAssignee && nameColIndex !== -1) {
          let effectiveAssignee = assignee;
          if (stepLower === 'typeset' && isDashOrEmptyTypesetter(effectiveAssignee)) {
            const teamMembers = getTeamMembers();
            const tillyMember = (teamMembers || []).find(m => String(m.name || '').trim().toLowerCase() === 'tilly');
            effectiveAssignee = tillyMember ? tillyMember.name : 'Tilly';
          }
          data[i][nameColIndex] = effectiveAssignee;
        }

        if (isDoneStatusValue_(status) && timeColIndex !== -1) {
          const existingTime = data[i][timeColIndex];
          if (!isDoneStatusValue_(oldStatus) || !existingTime || String(existingTime).trim() === '') {
            data[i][timeColIndex] = now;
          }
        } else if (stepLower === 'glossary' && timeColIndex !== -1) {
          data[i][timeColIndex] = '';
        }

        if (isDoneStatusValue_(status) && !isDoneStatusValue_(oldStatus) && stepLower !== 'glossary') {
          const mangaId = mangaIdColIndex !== -1 ? data[i][mangaIdColIndex] : '';
          const chapter = chapterColIndex !== -1 ? data[i][chapterColIndex] : '';
          const mangaName = getMangaNameById(mangaId);
          const currentAssignee = shouldUpdateAssignee
            ? assignee
            : (nameColIndex !== -1 ? data[i][nameColIndex] : '');

          finishedItems.push({
            queueId: currentId,
            mangaId: mangaId,
            mangaName: mangaName,
            chapter: chapter,
            assignee: currentAssignee
          });
        }

        updatedCount++;
      }
    }

    if (updatedCount > 0) {
      sheet.getRange(1, 1, data.length, data[0].length).setValues(data);
      invalidateCache('workQueue');

      if (finishedItems.length > 0) {
        try {
          batchSyncMangaStatus(finishedItems.map(it => ({ mangaId: it.mangaId, newChapter: it.chapter })));
          const stepLabel = getStepLabel(step);
          if (finishedItems.length === 1) {
            const item = finishedItems[0];
            let message = `✅ <b>งานเสร็จแล้ว!</b>\n\nเรื่อง: <b>${item.mangaName}</b>\nตอนที่: ${item.chapter}\nขั้นตอน: <b>${stepLabel}</b>\nโดย: ${item.assignee || 'ไม่ระบุ'}`;
            sendTelegramNotification(message);
          } else {
            let message = `✅ <b>อัปเดตงานเสร็จแล้ว (${finishedItems.length} ตอน)!</b>\nขั้นตอน: <b>${stepLabel}</b>\n\n`;
            const listText = finishedItems.slice(0, 15).map(it => `• <b>${it.mangaName}</b> ตอนที่ ${it.chapter}`).join('\n');
            message += listText;
            if (finishedItems.length > 15) {
              message += `\n...และอีก ${finishedItems.length - 15} ตอน`;
            }
            sendTelegramNotification(message);
          }

          if (stepLower === 'publish' || stepLower === 'post') {
            try {
              const mangaList = getMangaList();
              const maxChapters = {};
              finishedItems.forEach(item => {
                if (item.mangaId) {
                  const range = parseChapterRange(item.chapter);
                  if (!maxChapters[item.mangaId] || range.end > maxChapters[item.mangaId]) {
                    maxChapters[item.mangaId] = range.end;
                  }
                }
              });

              for (const mId in maxChapters) {
                const manga = mangaList.find(m => m.mangaid && m.mangaid.toString() === mId.toString());
                if (manga && manga.slug) {
                  updateMangaEpisodeOnWebsite(manga.slug, maxChapters[mId]);
                }
                // ซิงค์เลขตอนล่าสุดไปยัง Mangas และ RawTracker เมื่อมีคิวที่เสร็จสมบูรณ์
                syncMangaStatus(mId, maxChapters[mId]);
              }
            } catch (aue) {
              console.error('Error triggering auto-update in bulkUpdateQueueStep:', aue);
            }
          }
        } catch (te) {
          console.error('Telegram notification error in bulkUpdateQueueStep:', te);
        }
      }

      return { success: true, count: updatedCount, queue: getWorkQueue(true) };
    }

    return { error: 'ไม่พบรายการคิวงานที่ตรงกับที่เลือก' };
  } catch (err) {
    console.error('bulkUpdateQueueStep error:', err);
    return { error: 'Bulk Update Failed: ' + err.toString() };
  } finally {
  }
}

function getStepLabel(step) {
  const labels = {
    'upload': 'อัป Raw',
    'ocr': 'ดึงคำออโต้',
    'extract': 'ดึงคำ',
    'translate': 'แปล',
    'psd': 'Export PSD',
    'typeset': 'ลงคำ',
    'publish': 'เผยแพร่',
    'post': 'โพสต์'
  };
  return labels[step.toLowerCase()] || step;
}

function parseChapterRange(chapterStr) {
  if (!chapterStr) return { start: 0, end: 0, count: 0 };
  const s = chapterStr.toString().trim();
  
  if (s.includes('-')) {
    const parts = s.split('-').map(p => parseFloat(p.trim()));
    if (parts.length >= 2 && !isNaN(parts[0]) && !isNaN(parts[1])) {
      const start = Math.min(parts[0], parts[1]);
      const end = Math.max(parts[0], parts[1]);
      const count = end - start + 1;
      return { start, end, count: Math.max(0, count) };
    }
  }
  
  const val = parseFloat(s) || 0;
  return { start: val, end: val, count: 1 };
}

function syncMangaStatus(mangaId, chapter) {
  try {
    const sheet = getSheet(SHEET_NAME);
    const data = sheet.getDataRange().getValues();
    const headers = data[0].map(h => h.toString().toLowerCase().trim());
    const lastChapterIdx = headers.indexOf('lastchapter');
    
    for (let i = 1; i < data.length; i++) {
      if (data[i][0].toString() === mangaId.toString()) {
        const rowNum = i + 1;
        const currentChapter = parseFloat(lastChapterIdx !== -1 ? data[i][lastChapterIdx] : data[i][5]) || 0;
        
        const range = parseChapterRange(chapter);
        const newChapter = range.end;
        
        if (newChapter >= currentChapter) {
          const chapStr = String(newChapter);
          headers.forEach((header, index) => {
            const colNum = index + 1;
            if (header === 'lastchapter') sheet.getRange(rowNum, colNum).setValue(chapStr);
            if (header === 'lastupdated') sheet.getRange(rowNum, colNum).setValue(new Date());
          });
          invalidateCache('mangaList');
          // ซิงค์เลขตอนที่ทำเสร็จแล้วไปยัง RawTracker ให้สอดคล้องกันทันที
          try {
            syncRawTrackerMangaInfo(mangaId, null, null, chapStr);
          } catch (trkErr) {
            console.warn('Could not sync RawTracker info in syncMangaStatus:', trkErr);
          }
        }
        break;
      }
    }
  } catch (e) {
    console.error('Sync Error:', e);
  }
}

function deleteQueueItem(id) {
  try {
    const sheet = getSheet(QUEUE_SHEET_NAME);
    const data = sheet.getDataRange().getValues();
    const headers = data.length > 0 ? data[0].map(h => h.toString().toLowerCase().trim()) : [];
    const mIdCol = headers.indexOf('mangaid');

    for (let i = 1; i < data.length; i++) {
      if (data[i][0].toString() === id.toString()) {
        const deletedMangaId = mIdCol !== -1 ? String(data[i][mIdCol] || '').trim() : '';
        sheet.deleteRow(i + 1);
        invalidateCache('workQueue');

        // Recalculate and sync latest chapter for this manga after deletion
        if (deletedMangaId) {
          try {
            const queueMap = getMaxWorkQueueChapterMap();
            const newMaxChap = queueMap[deletedMangaId] || 0;
            if (newMaxChap > 0) {
              const chapStr = Number.isInteger(newMaxChap) ? String(newMaxChap) : String(Math.round(newMaxChap * 100) / 100);
              const mangaSheet = getSheet(SHEET_NAME);
              const mData = mangaSheet.getDataRange().getValues();
              const mHeaders = mData[0].map(h => h.toString().toLowerCase().trim());
              const lastChapCol = mHeaders.indexOf('lastchapter');
              const lastUpdCol = mHeaders.indexOf('lastupdated');
              for (let r = 1; r < mData.length; r++) {
                if (String(mData[r][0]).trim() === deletedMangaId) {
                  if (lastChapCol !== -1) mangaSheet.getRange(r + 1, lastChapCol + 1).setValue(chapStr);
                  if (lastUpdCol !== -1) mangaSheet.getRange(r + 1, lastUpdCol + 1).setValue(new Date());
                  invalidateCache('mangaList');
                  break;
                }
              }
              syncRawTrackerMangaInfo(deletedMangaId, null, null, chapStr);
            }
          } catch (syncErr) {
            console.warn('Could not recalculate chapter on deleteQueueItem:', syncErr);
          }
        }

        return { success: true, queue: getWorkQueue(true) };
      }
    }
    return { error: 'Not found' };
  } catch (err) {
    return { error: err.toString() };
  } finally {
  }
}

function extractLinkForStep(allLinks, stepKey) {
  if (!allLinks) return null;
  const lines = allLinks.toString().split('\n').map(l => l.trim()).filter(Boolean);
  if (lines.length === 0) return null;

  const aliases = {
    'upload': ['อัป Raw', 'Raw', 'อัป RAW', 'Upload'],
    'ocr': ['ดึงคำออโต้', 'OCR', 'Auto OCR'],
    'extract': ['ดึงคำ', 'Extract', 'Extractor'],
    'translate': ['แปล', 'Translate', 'Translator'],
    'psd': ['Export PSD', 'PSD', 'psd'],
    'typeset': ['ลงคำ', 'Typeset', 'Typesetter'],
    'publish': ['Publisher', 'เผยแพร่', 'ลงเว็บ', 'Publish'],
    'post': ['โพสต์', 'Post']
  };

  const possibleLabels = (aliases[stepKey.toLowerCase()] || [stepKey]).map(l => l.toLowerCase());

  for (let l of lines) {
    const bracketEnd = l.indexOf(']');
    if (l.startsWith('[') && bracketEnd > 0) {
      const label = l.substring(1, bracketEnd).toLowerCase();
      if (possibleLabels.includes(label)) {
        return l.substring(bracketEnd + 1).trim();
      }
    }
  }

  if (!lines[0].startsWith('[')) {
    return lines[0];
  }

  return null;
}

function updateFullQueueItem(queueId, updateData) {
  try {
    const sheet = getSheet(QUEUE_SHEET_NAME);
    const data = sheet.getDataRange().getValues();
    const headers = data[0].map(h => h.toString().toLowerCase().trim());

    for (let i = 1; i < data.length; i++) {
      if (data[i][0].toString() === queueId.toString()) {
        const rowNum = i + 1;
        
        const updateCell = (header, val) => {
          const col = headers.indexOf(header) + 1;
          if (col > 0 && val !== undefined) {
            sheet.getRange(rowNum, col).setValue(val);
          }
        };

        updateCell('chapter', updateData.chapter);
        updateCell('uploadstatus', updateData.uploadstatus);
        updateCell('ocrstatus', updateData.ocrstatus);
        updateCell('extractstatus', updateData.extractstatus);
        updateCell('translatestatus', updateData.translatestatus);
        let effectiveTransStatusOverride;
        const uploadIdx = headers.indexOf('uploadstatus');
        const oldUploadStatus = uploadIdx !== -1 ? data[i][uploadIdx] : '';
        if (updateData.uploadstatus !== undefined && isDoneStatusValue_(updateData.uploadstatus) && !isDoneStatusValue_(oldUploadStatus)) {
          const mangaIdForUpload = headers.indexOf('mangaid') !== -1 ? data[i][headers.indexOf('mangaid')] : '';
          const uploadMangaObj = getMangaById(mangaIdForUpload);
          const transIdx = headers.indexOf('translatestatus');
          const effTransForUpload = updateData.translatestatus !== undefined
            ? updateData.translatestatus
            : (transIdx !== -1 ? data[i][transIdx] : '');
          if (transIdx !== -1 && shouldAutoSetTranslateInProgress_(effTransForUpload, uploadMangaObj)) {
            updateCell('translatestatus', 'กำลังทำ');
            effectiveTransStatusOverride = 'กำลังทำ';
          }
        }
        if (updateData.translatetime !== undefined) {
          updateCell('translatetime', updateData.translatetime ? new Date(updateData.translatetime) : '');
        }
        updateCell('psdstatus', updateData.psdstatus);
        updateCell('psdname', updateData.psdname);
        updateCell('psdtime', updateData.psdtime);
        updateCell('typesetstatus', updateData.typesetstatus);
        updateCell('publishstatus', updateData.publishstatus);
        updateCell('poststatus', updateData.poststatus);
        updateCell('glossarystatus', updateData.glossarystatus);
        if (updateData.glossarytime !== undefined) {
          updateCell('glossarytime', updateData.glossarytime ? new Date(updateData.glossarytime) : '');
        } else if (updateData.glossarystatus !== undefined && !isDoneStatusValue_(updateData.glossarystatus)) {
          const gSt = String(updateData.glossarystatus || '').trim();
          if (gSt === '' || gSt === 'รออัปเดต' || gSt === 'กำลังอัปเดต') {
            updateCell('glossarytime', '');
          }
        }

        updateCell('uploadername', updateData.uploadername);
        updateCell('extractorname', updateData.extractorname);
        updateCell('translatorname', updateData.translatorname);
        if (updateData.typesettername !== undefined) {
          const val = String(updateData.typesettername || '').trim();
          const teamMembers = getTeamMembers();
          const tillyMember = (teamMembers || []).find(m => String(m.name || '').trim().toLowerCase() === 'tilly');
          const defaultTypesetter = tillyMember ? tillyMember.name : 'Tilly';
          const finalTypesetter = isDashOrEmptyTypesetter(val) ? defaultTypesetter : val;
          updateCell('typesettername', finalTypesetter);
        }
        if (updateData.typesettype !== undefined || updateData.typesetratetype !== undefined) {
          updateCell('typesettype', updateData.typesettype || updateData.typesetratetype || 'จีน');
        }
        updateCell('publishername', updateData.publishername);
        updateCell('postername', updateData.postername);

        // Automatically record step completion timestamps before notification logic
        const allStepStatusFields = ['uploadstatus', 'ocrstatus', 'extractstatus', 'translatestatus', 'psdstatus', 'typesetstatus', 'publishstatus', 'poststatus', 'glossarystatus'];
        allStepStatusFields.forEach(field => {
          const stepKey = field.replace('status', '');
          const timeHeader = stepKey + 'time';
          const timeCol = headers.indexOf(timeHeader) + 1;
          if (timeCol <= 0) return;

          if (updateData[timeHeader] !== undefined && updateData[timeHeader] !== null && String(updateData[timeHeader]).trim() !== '') {
            sheet.getRange(rowNum, timeCol).setValue(updateData[timeHeader]);
            return;
          }
          if (isDoneStatusValue_(updateData[field])) {
            const oldVal = data[i][headers.indexOf(field)];
            const existingTime = data[i][timeCol - 1];
            if (!isDoneStatusValue_(oldVal) || !existingTime || String(existingTime).trim() === '') {
              sheet.getRange(rowNum, timeCol).setValue(new Date());
            }
          }
        });

        try {
          const mangaIdForNoti = data[i][headers.indexOf('mangaid')];
          const chapterForNoti = updateData.chapter || data[i][headers.indexOf('chapter')];
          const mangaNameForNoti = getMangaNameById(mangaIdForNoti);

          const statusFields = ['uploadstatus', 'extractstatus', 'translatestatus', 'typesetstatus', 'publishstatus', 'poststatus'];
          const assigneeMap = {
            'uploadstatus': 'uploadername',
            'extractstatus': 'extractorname',
            'translatestatus': 'translatorname',
            'typesetstatus': 'typesettername',
            'publishstatus': 'publishername',
            'poststatus': 'postername'
          };

          statusFields.forEach(field => {
            const newVal = updateData[field];
            const oldVal = data[i][headers.indexOf(field)];
            if (isDoneStatusValue_(newVal) && !isDoneStatusValue_(oldVal)) {
              const stepKey = field.replace('status', '');

              const stepLabel = getStepLabel(stepKey);
              const assignee = updateData[assigneeMap[field]] || '';
              let message = `✅ <b>งานเสร็จแล้ว!</b>\n\nเรื่อง: <b>${mangaNameForNoti}</b>\nตอนที่: ${chapterForNoti}\nขั้นตอน: <b>${stepLabel}</b>\nโดย: ${assignee || 'ไม่ระบุ'}`;
              
              // ไม่วางลิงก์ในข้อความแจ้งเตือนอัตโนมัติ ใช้ติ๊ก "เสร็จแล้ว" แทน
              const stepLink = extractLinkForStep(updateData.worklink, stepKey);
              if (stepLink || updateData[field] === 'เสร็จแล้ว') {
                message += `\n- [x] ${stepLabel} เสร็จแล้ว`;
              }
              
              sendTelegramNotification(message);

              if (field === 'poststatus' || field === 'publishstatus') {
                try {
                  const mangaList = getMangaList();
                  const manga = mangaList.find(m => m.mangaid.toString() === mangaIdForNoti.toString());
                  if (manga && manga.slug) {
                    const range = parseChapterRange(chapterForNoti);
                    updateMangaEpisodeOnWebsite(manga.slug, range.end);
                  }
                } catch (aue) {
                  console.error('Error triggering auto-update in updateFullQueueItem:', aue);
                }
              }
            }
          });
        } catch (te) {
          console.error('Telegram notification error in updateFullQueueItem:', te);
        }

        updateCell('worklink', updateData.worklink);
        updateCell('note', updateData.note);

        // Auto-dispatch Export PSD if translatestatus is set to 'เสร็จแล้ว'
        try {
          const effTransSt = effectiveTransStatusOverride !== undefined
            ? effectiveTransStatusOverride
            : (updateData.translatestatus !== undefined ? updateData.translatestatus : data[i][headers.indexOf('translatestatus')]);
          const oldTransSt = data[i][headers.indexOf('translatestatus')];
          const effTransName = String((updateData.translatorname !== undefined ? updateData.translatorname : data[i][headers.indexOf('translatorname')]) || '').toLowerCase();
          const effPsdSt = String((updateData.psdstatus !== undefined ? updateData.psdstatus : data[i][headers.indexOf('psdstatus')]) || '').trim();
          const effTypesetSt = String((updateData.typesetstatus !== undefined ? updateData.typesetstatus : data[i][headers.indexOf('typesetstatus')]) || '').trim();
          const effMangaId = data[i][headers.indexOf('mangaid')];
          let mangaObj = null;

          if (
            updateData.translatestatus !== undefined &&
            isDoneStatusValue_(updateData.translatestatus) &&
            !isDoneStatusValue_(oldTransSt) &&
            updateData.glossarystatus === undefined
          ) {
            mangaObj = getMangaById(effMangaId);
            if (mangaObj && String(mangaObj.translationdocurl || '').trim() !== '') {
              updateCell('glossarystatus', 'รออัปเดต');
              updateCell('glossarytime', '');
            }
          }

          if (effTransName.includes('pratchaya')) {
            updateCell('ocrstatus', 'skip');
            updateCell('extractstatus', 'skip');
            updateCell('psdstatus', 'skip');
          } else if (effTransSt === 'เสร็จแล้ว' && effTypesetSt !== 'เสร็จแล้ว' && effPsdSt !== 'เสร็จแล้ว' && effPsdSt !== 'กำลังทำ' && effPsdSt.toLowerCase() !== 'skip') {
            const effWorkLink = updateData.worklink !== undefined ? updateData.worklink : data[i][headers.indexOf('worklink')];
            const effChap = updateData.chapter !== undefined ? updateData.chapter : data[i][headers.indexOf('chapter')];
            if (!mangaObj) mangaObj = getMangaById(effMangaId);
            updateCell('psdstatus', 'กำลังทำ');
            updateCell('psdtime', new Date());
            updateCell('psdname', 'GitHub Actions');
            triggerExportPsdWorkflow({
              queueId: queueId,
              workLink: effWorkLink,
              mangaId: effMangaId,
              mangaName: mangaObj ? mangaObj.manganame : '',
              chapterNum: effChap,
              docUrl: mangaObj ? (mangaObj.translationdocurl || '') : ''
            });
          }
        } catch (psdAutoErr) {
          console.warn('Auto-dispatch Export PSD error in updateFullQueueItem:', psdAutoErr);
        }
        
        invalidateCache('workQueue');
        return { success: true, queue: getWorkQueue(true) };
      }
    }
    return { error: 'Queue ID not found' };
  } catch (e) {
    return { error: 'Update Failed: ' + e.toString() };
  } finally {
  }
}

function getTeamMembers() {
  try {
    const sheet = getSheet(TEAM_SHEET_NAME);
    const data = sheet.getDataRange().getValues();
    if (data.length <= 1) return [];

    const headers = data.shift().map(h => h.toString().toLowerCase().trim());
    return data.map(row => {
      const obj = {};
      headers.forEach((header, index) => {
        obj[header] = row[index];
      });
      return obj;
    });
  } catch (err) {
    console.error('getTeamMembers Error:', err);
    return [];
  }
}

/**
 * CRON: รันทุกวันเพื่อดึงมังงะเข้าคิวอัตโนมัติ (Batch Optimized)
 * [ปิดการทำงาน] ยกเลิกระบบเพิ่มคิวอัตโนมัติตามวันปล่อยดิบ (Release Day) ตามคำสั่งผู้ใช้
 */
function processAutoQueue() {
  console.log('processAutoQueue: ระบบเพิ่มคิวอัตโนมัติตามวันปล่อยดิบ (Release Day) ถูกปิดใช้งานแล้ว');
  return;
}

function batchSyncMangaStatus(updates) {
  try {
    const sheet = getSheet(SHEET_NAME);
    const data = sheet.getDataRange().getValues();
    const headers = data[0].map(h => h.toString().toLowerCase().trim());
    
    const idColIndex = 0; 
    const lastChapterColIndex = headers.indexOf('lastchapter');
    const lastUpdatedColIndex = headers.indexOf('lastupdated');
    
    if (lastChapterColIndex === -1 || lastUpdatedColIndex === -1) return;

    let hasChanges = false;
    const now = new Date();

    const updateMap = new Map();
    updates.forEach(u => updateMap.set(u.mangaId.toString(), parseFloat(u.newChapter)));

    for (let i = 1; i < data.length; i++) {
      const currentId = data[i][idColIndex].toString();
      
      if (updateMap.has(currentId)) {
        const rawNewChapter = updateMap.get(currentId);
        const range = parseChapterRange(rawNewChapter);
        const newChapter = range.end;
        const currentChapter = parseFloat(data[i][lastChapterColIndex]) || 0;

        if (newChapter >= currentChapter) {
          data[i][lastChapterColIndex] = newChapter;
          data[i][lastUpdatedColIndex] = now;
          hasChanges = true;
        }
      }
    }

    if (hasChanges) {
      sheet.getRange(1, 1, data.length, data[0].length).setValues(data);
    }
  } catch (e) {
    console.error('Batch Sync Error:', e);
  }
}

function getTodayDayName() {
  const days = ['วันอาทิตย์', 'วันจันทร์', 'วันอังคาร', 'วันพุธ', 'วันพฤหัสบดี', 'วันศุกร์', 'วันเสาร์'];
  return days[new Date().getDay()];
}

function createAutoQueueTrigger() {
  const triggers = ScriptApp.getProjectTriggers();
  let deletedCount = 0;
  triggers.forEach(t => {
    if (t.getHandlerFunction() === 'processAutoQueue') {
      ScriptApp.deleteTrigger(t);
      deletedCount++;
    }
  });
  
  console.log(`createAutoQueueTrigger: ลบ Trigger processAutoQueue ทั้งหมด ${deletedCount} ตัวเรียบร้อยแล้ว (ระบบปิดใช้งานถาวร)`);
  return "ระบบเพิ่มคิวอัตโนมัติตามวันปล่อยดิบ (Release Day) ถูกปิดใช้งานแล้ว และได้ลบ Trigger ทั้งหมดเรียบร้อยแล้ว";
}

function movePendingQueueToCurrentMonth() {
  try {
    const sheet = getSheet(QUEUE_SHEET_NAME);
    const data = sheet.getDataRange().getValues();
    const headers = data[0].map(h => h.toString().toLowerCase().trim());
    
    const createdAtCol = headers.indexOf('createdat');
    const postStatusCol = headers.indexOf('poststatus');

    if (createdAtCol === -1 || postStatusCol === -1) return "Error: Headers mapping failed";

    const now = new Date();
    const currentMonth = now.getMonth();
    const currentYear = now.getFullYear();
    let updatedCount = 0;

    for (let i = 1; i < data.length; i++) {
      const postStatus = data[i][postStatusCol];
      const createdAtRaw = data[i][createdAtCol];
      const createdAt = createdAtRaw instanceof Date ? createdAtRaw : new Date(createdAtRaw);

      if (postStatus !== 'เสร็จแล้ว') {
        const isLegacyMonth = createdAt.getMonth() !== currentMonth || createdAt.getFullYear() !== currentYear;
        
        if (isLegacyMonth) {
          const newDate = new Date();
          newDate.setHours(0, 0, 1, 0);
          data[i][createdAtCol] = newDate;
          updatedCount++;
        }
      }
    }

    if (updatedCount > 0) {
      sheet.getRange(1, 1, data.length, data[0].length).setValues(data);
      invalidateCache('workQueue');
      return `ย้ายงานค้าง ${updatedCount} รายการมายังเดือนปัจจุบันเรียบร้อยแล้ว`;
    }

    return "ไม่มีงานค้างเดือนก่อนหน้าที่ต้องย้าย";
  } catch (err) {
    console.error('Move Pending Error:', err);
    return "เกิดข้อผิดพลาด: " + err.toString();
  } finally {
  }
}

function createMovePendingTrigger() {
  const triggers = ScriptApp.getProjectTriggers();
  triggers.forEach(t => {
    if (t.getHandlerFunction() === 'movePendingQueueToCurrentMonth') ScriptApp.deleteTrigger(t);
  });
  
  ScriptApp.newTrigger('movePendingQueueToCurrentMonth')
    .timeBased()
    .everyDays(1)
    .atHour(3)
    .create();
    
  return "สร้างระบบตั้งเวลาย้ายงานค้างอัตโนมัติเรียบร้อยแล้ว! (รันทุกวันเวลา 03:00 น.)";
}

// --- BUDGET PAYEES ---
function getBudgetPayees() {
  return readSheetData(BUDGET_PAYEE_SHEET_NAME);
}

function addBudgetPayee(payee) {
  try {
    const sheet = getSheet(BUDGET_PAYEE_SHEET_NAME);
    const id = 'P' + new Date().getTime();
    sheet.appendRow([id, payee.name, payee.taxid, payee.bankaccount || '', payee.bankname || '', payee.note || '']);
    invalidateCache('budget_payees');
    return { success: true, payees: getBudgetPayees() };
  } catch (err) {
    return { error: 'Add Payee Failed: ' + err.toString() };
  } finally {
  }
}

function updateBudgetPayee(id, updated) {
  try {
    const sheet = getSheet(BUDGET_PAYEE_SHEET_NAME);
    const data = sheet.getDataRange().getValues();
    const headers = data[0].map(h => h.toString().toLowerCase().trim());
    
    for (let i = 1; i < data.length; i++) {
      if (data[i][0].toString() === id.toString()) {
        const rowNum = i + 1;
        headers.forEach((header, index) => {
          const colNum = index + 1;
          if (header === 'name') sheet.getRange(rowNum, colNum).setValue(updated.name);
          if (header === 'taxid') sheet.getRange(rowNum, colNum).setValue(updated.taxid);
          if (header === 'bankaccount') sheet.getRange(rowNum, colNum).setValue(updated.bankaccount);
          if (header === 'bankname') sheet.getRange(rowNum, colNum).setValue(updated.bankname);
          if (header === 'note') sheet.getRange(rowNum, colNum).setValue(updated.note);
        });
        invalidateCache('budget_payees');
        return { success: true, payees: getBudgetPayees() };
      }
    }
    return { error: 'Payee not found' };
  } catch (err) {
    return { error: 'Update Payee Failed: ' + err.toString() };
  } finally {
  }
}

function deleteBudgetPayee(id) {
  try {
    const sheet = getSheet(BUDGET_PAYEE_SHEET_NAME);
    const data = sheet.getDataRange().getValues();
    for (let i = 1; i < data.length; i++) {
      if (data[i][0].toString() === id.toString()) {
        sheet.deleteRow(i + 1);
        invalidateCache('budget_payees');
        return { success: true, payees: getBudgetPayees() };
      }
    }
    return { error: 'Payee not found' };
  } catch (err) {
    return { error: 'Delete Payee Failed: ' + err.toString() };
  } finally {
  }
}

// --- BUDGET TRANSACTIONS ---
function getBudgetTransactions() {
  return readSheetData(BUDGET_TRANSACTION_SHEET_NAME);
}

function addBudgetTransaction(trans) {
  try {
    const sheet = getSheet(BUDGET_TRANSACTION_SHEET_NAME);
    const id = 'TR' + new Date().getTime();
    const date = trans.date ? new Date(trans.date) : new Date();
    
    sheet.appendRow([
      id, 
      date, 
      trans.type, 
      parseFloat(trans.amount) || 0, 
      trans.category || '', 
      trans.reference || '', 
      trans.note || ''
    ]);
    invalidateCache('budget_transactions');
    return { success: true, transactions: getBudgetTransactions() };
  } catch (err) {
    return { error: 'Add Transaction Failed: ' + err.toString() };
  } finally {
  }
}

function updateBudgetTransaction(id, trans) {
  try {
    const sheet = getSheet(BUDGET_TRANSACTION_SHEET_NAME);
    const data = sheet.getDataRange().getValues();
    if (data.length <= 1) return { error: 'No data' };
    const headers = data[0].map(h => h.toString().toLowerCase().trim());
    for (let i = 1; i < data.length; i++) {
      if (data[i][0].toString() === id.toString()) {
        if (trans.date !== undefined && headers.indexOf('date') !== -1) {
          sheet.getRange(i + 1, headers.indexOf('date') + 1).setValue(new Date(trans.date));
        }
        if (trans.type !== undefined && headers.indexOf('type') !== -1) {
          sheet.getRange(i + 1, headers.indexOf('type') + 1).setValue(trans.type);
        }
        if (trans.amount !== undefined && headers.indexOf('amount') !== -1) {
          sheet.getRange(i + 1, headers.indexOf('amount') + 1).setValue(parseFloat(trans.amount) || 0);
        }
        if (trans.category !== undefined && headers.indexOf('category') !== -1) {
          sheet.getRange(i + 1, headers.indexOf('category') + 1).setValue(trans.category);
        }
        if (trans.reference !== undefined && headers.indexOf('reference') !== -1) {
          sheet.getRange(i + 1, headers.indexOf('reference') + 1).setValue(trans.reference);
        }
        if (trans.note !== undefined && headers.indexOf('note') !== -1) {
          sheet.getRange(i + 1, headers.indexOf('note') + 1).setValue(trans.note);
        }
        invalidateCache('budget_transactions');
        return { success: true, transactions: getBudgetTransactions() };
      }
    }
    return { error: 'Transaction not found' };
  } catch (err) {
    return { error: 'Update Transaction Failed: ' + err.toString() };
  } finally {
  }
}

function deleteBudgetTransaction(id) {
  try {
    const sheet = getSheet(BUDGET_TRANSACTION_SHEET_NAME);
    const data = sheet.getDataRange().getValues();
    for (let i = 1; i < data.length; i++) {
      if (data[i][0].toString() === id.toString()) {
        sheet.deleteRow(i + 1);
        invalidateCache('budget_transactions');
        return { success: true, transactions: getBudgetTransactions() };
      }
    }
    return { error: 'Transaction not found' };
  } catch (err) {
    return { error: 'Delete Transaction Failed: ' + err.toString() };
  } finally {
  }
}

function getPendingPaidClaimsForBudget(payload) {
  try {
    payload = payload || {};
    const month = payload.month !== undefined && payload.month !== null && payload.month !== '' && payload.month !== 'all' ? Number(payload.month) : null;
    const year = payload.year !== undefined && payload.year !== null && payload.year !== '' && payload.year !== 'all' ? Number(payload.year) : null;

    const claims = getPayoutClaims();
    const transactions = getBudgetTransactions();

    const existingRefs = new Set();
    transactions.forEach(t => {
      if (t.reference) {
        existingRefs.add(String(t.reference).trim().toLowerCase());
      }
    });

    const paidClaims = claims.filter(c => {
      const status = String(c.status || '').trim().toLowerCase();
      if (status !== 'paid') return false;

      if (month !== null || year !== null) {
        const dateStr = c.paidat || c.createdat || c.startdate;
        if (!dateStr) return false;
        const d = new Date(dateStr);
        if (isNaN(d.getTime())) return false;

        if (month !== null && (d.getMonth() + 1) !== month) {
          return false;
        }
        if (year !== null && d.getFullYear() !== year) {
          return false;
        }
      }

      return true;
    });

    const result = paidClaims.map(c => {
      const isImported = existingRefs.has(String(c.claimid || '').trim().toLowerCase());
      return {
        ...c,
        alreadyImported: isImported
      };
    });

    return {
      success: true,
      claims: result
    };
  } catch (err) {
    console.error('getPendingPaidClaimsForBudget error:', err);
    return { error: 'Get Pending Paid Claims Failed: ' + err.toString() };
  }
}

function syncPaidClaimsToBudget(payload) {
  if (!payload || !Array.isArray(payload.claimIds) || payload.claimIds.length === 0) {
    return { error: 'กรุณาระบุ Claim IDs ที่ต้องการนำเข้า' };
  }

  const targetIds = new Set(payload.claimIds.map(id => String(id).trim().toLowerCase()));
  try {
    const sheet = getSheet(BUDGET_TRANSACTION_SHEET_NAME);
    const claims = getPayoutClaims();
    const transactions = getBudgetTransactions();

    const existingRefs = new Set();
    transactions.forEach(t => {
      if (t.reference) {
        existingRefs.add(String(t.reference).trim().toLowerCase());
      }
    });

    const claimsToImport = claims.filter(c => {
      const cid = String(c.claimid || '').trim().toLowerCase();
      const status = String(c.status || '').trim().toLowerCase();
      return targetIds.has(cid) && status === 'paid' && !existingRefs.has(cid);
    });

    if (claimsToImport.length === 0) {
      return {
        success: true,
        importedCount: 0,
        message: 'ไม่มีรายการใหม่ที่ต้องนำเข้า (อาจถูกนำเข้าไปแล้วหรือไม่มีสถานะ Paid)',
        transactions: getBudgetTransactions()
      };
    }

    const rowsToAppend = [];
    const now = new Date();
    claimsToImport.forEach((c, index) => {
      const transId = 'TR' + (now.getTime() + index);
      let transDate = null;
      if (c.enddate) {
        const d = new Date(c.enddate);
        if (!isNaN(d.getTime())) transDate = d;
      }
      if (!transDate && c.daterange && c.daterange.indexOf('ถึง') !== -1) {
        const parts = c.daterange.split('ถึง');
        if (parts.length > 1) {
          const d = new Date(parts[1].trim());
          if (!isNaN(d.getTime())) transDate = d;
        }
      }
      if (!transDate) {
        transDate = c.paidat ? new Date(c.paidat) : (c.createdat ? new Date(c.createdat) : now);
      }
      if (isNaN(transDate.getTime())) transDate = now;

      const staff = c.staffname || '';
      const role = c.role ? ` [${c.role}]` : '';
      const dateRange = c.daterange ? ` (${c.daterange})` : '';
      const note = `ค่าตอบแทน: ${staff}${role}${dateRange}`.trim();

      rowsToAppend.push([
        transId,
        transDate,
        'Expense',
        parseFloat(c.totalamount) || 0,
        'ค่าตอบแทนทีมงาน',
        c.claimid,
        note
      ]);
    });

    if (rowsToAppend.length > 0) {
      rowsToAppend.forEach(row => {
        sheet.appendRow(row);
      });
      invalidateCache('budget_transactions');
    }

    return {
      success: true,
      importedCount: rowsToAppend.length,
      transactions: getBudgetTransactions()
    };
  } catch (err) {
    console.error('syncPaidClaimsToBudget error:', err);
    return { error: 'Sync Paid Claims Failed: ' + err.toString() };
  } finally {
  }
}

function readSheetData(sheetName) {
  try {
    const sheet = getSheet(sheetName);
    const data = sheet.getDataRange().getValues();
    if (data.length <= 1) return [];

    const rawHeaders = data.shift();
    const headers = rawHeaders.map(h => h.toString().toLowerCase().trim());
    
    return data.map(row => {
      let obj = {};
      headers.forEach((header, i) => {
        let val = row[i];
        if (val instanceof Date) {
          val = val.toISOString();
        }
        obj[header] = val;
      });
      return obj;
    });
  } catch (err) {
    console.error('readSheetData Error (' + sheetName + '):', err);
    return [];
  }
}

function getBudgetData() {
  return {
    payees: getBudgetPayees(),
    transactions: getBudgetTransactions(),
    websites: getWebsiteList()
  };
}

function getAllData() {
  return {
    manga: getMangaList(),
    queue: getWorkQueue(),
    team: getTeamMembers(),
    payees: getBudgetPayees(),
    transactions: getBudgetTransactions(),
    websites: getWebsiteList()
  };
}

function getDashboardData(forceRefresh = false, month, year) {
  const now = new Date();
  const targetMonth = month !== undefined && month !== null && month !== '' ? month : String(now.getMonth() + 1);
  const targetYear = year !== undefined && year !== null && year !== '' ? year : String(now.getFullYear());
  return {
    manga: getMangaList(),
    queue: getWorkQueue(forceRefresh, targetMonth, targetYear, true),
    team: getTeamMembers()
  };
}

function checkQueueLock(queueId) {
  try {
    const sheet = getSheet(QUEUE_SHEET_NAME);
    const data = sheet.getDataRange().getValues();
    const headers = data[0].map(h => h.toString().toLowerCase().trim());
    
    const lockCol = headers.indexOf('isediting');
    const byCol = headers.indexOf('editingby');
    const timeCol = headers.indexOf('editingtime');
    
    if (lockCol === -1) return { canEdit: true, reason: 'No lock system' };

    for (let i = 1; i < data.length; i++) {
      if (data[i][0].toString() === queueId.toString()) {
        const isLocked = data[i][lockCol];
        const editingBy = data[i][byCol] || '';
        const editingTime = data[i][timeCol];
        
        if (!isLocked) {
          return { canEdit: true };
        }
        
        if (editingTime) {
          const lockTime = new Date(editingTime);
          const now = new Date();
          const diffMinutes = (now - lockTime) / (1000 * 60);
          
          if (diffMinutes > 10) {
            const rowNum = i + 1;
            sheet.getRange(rowNum, lockCol + 1, 1, 3).setValues([[false, '', '']]);
            return { 
              canEdit: true, 
              wasExpired: true,
              reason: 'Lock expired and auto-released'
            };
          }
        }
        
        return { 
          canEdit: false, 
          lockedBy: editingBy,
          lockedAt: editingTime,
          reason: `กำลังถูกแก้ไขโดย ${editingBy || 'ผู้ใช้อื่น'}`
        };
      }
    }
    return { canEdit: true, reason: 'Item not found' };
  } catch (e) {
    return { canEdit: true, error: e.toString() };
  }
}

/**
 * MANGA SALES (Financials) CRUD
 */
function getMangaSales() {
  try {
    const sheet = getSheet(MANGA_SALES_SHEET_NAME);
    const data = sheet.getDataRange().getValues();
    if (data.length <= 1) return [];

    const rawHeaders = data.shift();
    const headers = rawHeaders.map(h => h.toString().toLowerCase().trim());
    
    const results = [];
    data.forEach((row, idx) => {
      let obj = { _rowIndex: idx };
      headers.forEach((header, i) => {
        let val = row[i];
        if (val instanceof Date) {
          if (header === 'month') {
            val = Utilities.formatDate(val, "GMT+7", "yyyy-MM");
          } else if (header === 'date') {
            val = Utilities.formatDate(val, "GMT+7", "yyyy-MM-dd");
          } else {
            val = val.toISOString();
          }
        } else if (header === 'month' && typeof val === 'string' && val.length > 7) {
          const mMatch = val.match(/^(\d{4}-\d{2})/);
          if (mMatch) val = mMatch[1];
        } else if (header === 'date' && typeof val === 'string' && val.length > 10) {
          const dMatch = val.match(/^(\d{4}-\d{2}-\d{2})/);
          if (dMatch) val = dMatch[1];
        }
        obj[header] = val;
      });
      // Requirement: ถ้าไม่มี mangaid ให้ข้ามไปเลย ไม่ต้องเอามาแสดงในสมุดบันทึก
      const mId = obj.serieschapterid !== undefined ? obj.serieschapterid : (obj.mangaid !== undefined ? obj.mangaid : obj.manga_id);
      const strId = String(mId === null || mId === undefined ? '' : mId).trim();
      if (!strId || strId === '0' || strId.toLowerCase() === 'undefined' || strId.toLowerCase() === 'null') {
        return; // ข้ามแถวที่ไม่มี mangaid
      }
      results.push(obj);
    });
    return results;
  } catch (err) {
    console.error('getMangaSales Error:', err);
    return [];
  }
}

function addMangaSale(sale) {
  const mId = String(sale.serieschapterid || sale.mangaid || sale.manga_id || '').trim();
  if (!mId || mId === '0' || mId.toLowerCase() === 'undefined' || mId.toLowerCase() === 'null') {
    return { error: 'ไม่สามารถเพิ่มรายการได้: ขาดข้อมูล mangaid' };
  }
  try {
    const sheet = getSheet(MANGA_SALES_SHEET_NAME);
    const lastCol = sheet.getLastColumn();
    if (lastCol === 0) throw new Error("MangaSales sheet headers missing.");
    
    const headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(h => h.toString().toLowerCase().trim());
    
    const newRow = headers.map(header => {
      if (header === 'date') return sale.date ? new Date(sale.date) : new Date();
      if (header === 'month') return sale.month || '';
      if (header === 'serieschapterid') return sale.serieschapterid || '';
      if (header === 'seriesname') return sale.seriesname || '';
      if (header === 'chapterscount') return sale.chapterscount || 0;
      if (header === 'category') return sale.category || '';
      if (header === 'website') return sale.website || '';
      if (header === 'page') return sale.page || '';
      if (header === 'targetperchapter') return sale.targetperchapter || 0;
      if (header === 'totaltarget') return sale.totaltarget || 0;
      if (header === 'costperchapter') return sale.costperchapter || 0;
      if (header === 'totalcost') return sale.totalcost || 0;
      if (header === 'revenue') return sale.revenue || 0;
      if (header === 'profit') return (parseFloat(sale.revenue) || 0) - (parseFloat(sale.totalcost) || 0);
      return '';
    });

    sheet.appendRow(newRow);
    invalidateCache('manga_sales');
    return { success: true, list: getMangaSales() };
  } catch (err) {
    console.error('addMangaSale Error:', err);
    return { error: 'Add Sale Failed: ' + err.toString() };
  } finally {
  }
}

function bulkAddMangaSales(salesArray) {
  try {
    const sheet = getSheet(MANGA_SALES_SHEET_NAME);
    const lastCol = sheet.getLastColumn();
    const headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(h => h.toString().toLowerCase().trim());
    
    const websiteSheet = getSheet(WEBSITE_SHEET_NAME);
    const existingWebsites = getWebsiteList();
    
    // กรองเฉพาะรายการที่มี mangaid เท่านั้น
    const validSales = (salesArray || []).filter(sale => {
      const mid = String(sale.serieschapterid || sale.mangaid || sale.manga_id || '').trim();
      return mid !== '' && mid !== '0' && mid.toLowerCase() !== 'undefined' && mid.toLowerCase() !== 'null';
    });

    if (validSales.length === 0) {
      return { success: true, count: 0, list: getMangaSales(), websites: getWebsiteList() };
    }

    const newRows = validSales.map(sale => {
      const saleMId = String(sale.serieschapterid || sale.mangaid || sale.manga_id || '').trim();
      if (sale.website && !existingWebsites.includes(sale.website)) {
        websiteSheet.appendRow([sale.website]);
        existingWebsites.push(sale.website);
        invalidateCache('website_list');
      }
      
      return headers.map(header => {
        if (header === 'date') return sale.date ? String(sale.date).slice(0, 10) : '';
        if (header === 'month') return sale.month ? String(sale.month).slice(0, 7) : '';
        if (header === 'serieschapterid') return sale.serieschapterid || '';
        if (header === 'seriesname') return sale.seriesname || '';
        if (header === 'chapterscount') return sale.chapterscount || 0;
        if (header === 'category') return sale.category || '';
        if (header === 'website') return sale.website || '';
        if (header === 'page') return sale.page || '';
        if (header === 'targetperchapter') return sale.targetperchapter || 0;
        if (header === 'totaltarget') return sale.totaltarget || 0;
        if (header === 'costperchapter') return sale.costperchapter || 0;
        if (header === 'totalcost') return sale.totalcost || 0;
        if (header === 'revenue') return sale.revenue || sale.totaltarget || 0;
        if (header === 'profit') {
          const rev = parseFloat(sale.revenue || sale.totaltarget) || 0;
          const cost = parseFloat(sale.totalcost) || 0;
          return rev - cost;
        }
        return '';
      });
    });

    if (newRows.length > 0) {
      const range = sheet.getRange(sheet.getLastRow() + 1, 1, newRows.length, headers.length);
      range.setValues(newRows);
    }
    
    invalidateCache(['manga_sales', 'financial_sales']);
    return { success: true, count: newRows.length, list: getMangaSales(), websites: getWebsiteList() };
  } catch (err) {
    console.error('bulkAddMangaSales Error:', err);
    return { error: 'Bulk Add Failed: ' + err.toString() };
  } finally {
  }
}

function deleteMangaSale(index) {
  try {
    const sheet = getSheet(MANGA_SALES_SHEET_NAME);
    sheet.deleteRow(Number(index) + 2);
    invalidateCache('manga_sales');
    return { success: true, list: getMangaSales() };
  } catch (err) {
    return { error: 'Delete Sale Failed: ' + err.toString() };
  } finally {
  }
}

function clearMangaSales() {
  try {
    const sheet = getSheet(MANGA_SALES_SHEET_NAME);
    const lastRow = sheet.getLastRow();
    const lastCol = sheet.getLastColumn();
    if (lastRow > 1 && lastCol > 0) {
      sheet.getRange(2, 1, lastRow - 1, lastCol).clearContent();
    }
    invalidateCache(['manga_sales', 'financial_sales']);
    return { success: true, count: 0, list: [] };
  } catch (err) {
    console.error('clearMangaSales Error:', err);
    return { error: 'Clear MangaSales Failed: ' + err.toString() };
  } finally {
  }
}

function clearGrowthSheet(sheetName) {
  try {
    const ss = getSpreadsheet();
    const sheet = ss.getSheetByName(sheetName);
    if (!sheet) return;
    const lastRow = sheet.getLastRow();
    const lastCol = sheet.getLastColumn();
    if (lastRow > 1 && lastCol > 0) {
      sheet.getRange(2, 1, lastRow - 1, lastCol).clearContent();
    }
  } catch (e) {
    console.error('clearGrowthSheet error for ' + sheetName, e);
  }
}

function clearAllPlatformSheets() {
  try {
    clearGrowthSheet(MANGA_SALES_SHEET_NAME);
    clearGrowthSheet(READREALM_GROWTH_SHEET_NAME);
    clearGrowthSheet(KAIREW_GROWTH_SHEET_NAME);
    clearGrowthSheet(CHAPLY_GROWTH_SHEET_NAME);
    clearGrowthSheet(READREALM_TIMELINE_SHEET_NAME);
    clearGrowthSheet(KAIREW_TIMELINE_SHEET_NAME);
    clearGrowthSheet(CHAPLY_TIMELINE_SHEET_NAME);

    PropertiesService.getScriptProperties().deleteProperty('READREALM_GROWTH_LATEST_SUMMARY');
    PropertiesService.getScriptProperties().deleteProperty('KAIREW_GROWTH_LATEST_SUMMARY');
    PropertiesService.getScriptProperties().deleteProperty('CHAPLY_GROWTH_LATEST_SUMMARY');

    invalidateCache(['manga_sales', 'financial_sales', 'readrealm_growth', 'kairew_growth', 'chaply_growth']);
    return { success: true, message: 'All platform sheets cleared successfully' };
  } catch (err) {
    console.error('clearAllPlatformSheets Error:', err);
    return { error: err.toString() };
  } finally {
  }
}

/**
 * คำนวณและกระทบยอดต้นทุน-รายรับรายเดือน (Monthly P&L & Reconciliation)
 * ดึงข้อมูลจริงจาก:
 * 1. PayoutClaims (ตัดจ่ายเงินเดือนจริงรายบุคคล/รายเรื่อง)
 * 2. WorkQueue (งานที่สำเร็จในรอบเดือน หากยังไม่มีใบเบิก)
 * 3. BudgetTransactions (รายรับแพลตฟอร์มรายเดือน)
 * 4. Multi-Platform Growth (ReadRealm, Chaply, Kairew)
 * และอัปเดตเข้าสู่ชีต MangaSales พร้อมจัดเรียงกำไรสูงสุดไว้บน ขาดทุนไว้ล่าง
 */
function calculateAndSyncMonthlyMangaSales(targetMonth) {
  try {

    // 1. จัดการ Format ของเดือนเป้าหมาย (เช่น "2026-10", "2026-11")
    let customMonthlySalesMap = null;
    let customReadRealmComics = null;
    let customKairewComics = null;
    if (typeof targetMonth === 'object' && targetMonth !== null) {
      if (targetMonth.monthlySalesMap) customMonthlySalesMap = targetMonth.monthlySalesMap;
      if (Array.isArray(targetMonth.readRealmComics)) customReadRealmComics = targetMonth.readRealmComics;
      if (Array.isArray(targetMonth.kairewComics)) customKairewComics = targetMonth.kairewComics;
      targetMonth = targetMonth.targetMonth || targetMonth.month;
    }
    if (!targetMonth || typeof targetMonth !== 'string') {
      const now = new Date();
      targetMonth = Utilities.formatDate(now, "GMT+7", "yyyy-MM");
    }
    targetMonth = targetMonth.trim();

    const parts = targetMonth.split('-');
    const tYear = parseInt(parts[0], 10);
    const tMonth = parseInt(parts[1], 10);
    const lastDayOfMonth = new Date(tYear, tMonth, 0);
    const lastDayStr = Utilities.formatDate(lastDayOfMonth, "GMT+7", "yyyy-MM-dd");
    const THAI_MONTH_NAMES_LIST = [
      'มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน',
      'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'
    ];
    const targetThaiMonth = (tMonth >= 1 && tMonth <= 12) ? THAI_MONTH_NAMES_LIST[tMonth - 1] : '';

    // 2. ดึงข้อมูลพื้นฐานจากระบบ
    const mangaList = getMangaList();
    const mangaIdMap = {};
    const mangaNameMap = {};
    mangaList.forEach(m => {
      if (m.mangaid) mangaIdMap[String(m.mangaid)] = m;
      if (m.manganame) mangaNameMap[m.manganame.trim()] = m;
    });

    const allClaims = getPayoutClaims();
    const allTransactions = getBudgetTransactions();
    const allWorkQueue = getWorkQueue();

    // ดึง Growth Data (สำหรับช่วยแมตช์รายได้)
    let readRealmComics = customReadRealmComics || [];
    let chaplyComics = [];
    let kairewComics = customKairewComics || [];
    if (!readRealmComics || readRealmComics.length === 0) {
      try { readRealmComics = (getReadRealmGrowthData().comics || []); } catch(e) {}
    }
    try { chaplyComics = (getChaplyGrowthData().comics || []); } catch(e) {}
    if (!kairewComics || kairewComics.length === 0) {
      try { kairewComics = (getKairewGrowthData().comics || []); } catch(e) {}
    }

    const platformSalesMap = {};
    const platformSalesNormMap = {};
    const ingestComicSales = (cList, platName) => {
      cList.forEach(c => {
        const title = (c.subject || '').trim();
        if (!title) return;
        // Requirement: ยกเว้นบางเรื่องที่ยังไม่ได้เปิดเรื่อง (Unopened / 0 chapters)
        const eps = Number(c.chapters_count) || 0;
        const cStat = String(c.status || '').trim().toLowerCase();
        if (eps <= 0 || cStat === 'ยังไม่เปิดเรื่อง' || cStat === 'ยังไม่ได้เปิดเรื่อง' || cStat === 'unopened') {
          return;
        }
        const sAmt = parseFloat(c.total_sales) || 0;
        const dAmt = parseFloat(c.growth_30d?.sales_delta || c.sales_delta30d) || 0;
        let mAmt = 0;
        if (c.monthly_sales && c.monthly_sales[targetMonth] !== undefined) {
          mAmt = parseFloat(c.monthly_sales[targetMonth]) || 0;
        } else if (c.monthly_sales && targetThaiMonth && c.monthly_sales[targetThaiMonth] !== undefined) {
          mAmt = parseFloat(c.monthly_sales[targetThaiMonth]) || 0;
        } else if (c.monthly_sales_th && targetThaiMonth && c.monthly_sales_th[targetThaiMonth] !== undefined) {
          mAmt = parseFloat(c.monthly_sales_th[targetThaiMonth]) || 0;
        }

        // Raw exact title
        if (!platformSalesMap[title]) {
          platformSalesMap[title] = {
            title: title,
            total_sales: 0,
            monthly_sales: 0,
            sales_delta30d: 0,
            platform: platName
          };
        }
        platformSalesMap[title].total_sales += sAmt;
        platformSalesMap[title].monthly_sales += mAmt;
        platformSalesMap[title].sales_delta30d += dAmt;

        // Normalized key for robust cross-platform matching
        const normKey = normalizeMangaTitle(title);
        if (normKey) {
          if (!platformSalesNormMap[normKey]) {
            platformSalesNormMap[normKey] = {
              title: title,
              total_sales: 0,
              monthly_sales: 0,
              sales_delta30d: 0,
              platforms: []
            };
          }
          platformSalesNormMap[normKey].total_sales += sAmt;
          platformSalesNormMap[normKey].monthly_sales += mAmt;
          platformSalesNormMap[normKey].sales_delta30d += dAmt;
          if (platformSalesNormMap[normKey].platforms.indexOf(platName) === -1) {
            platformSalesNormMap[normKey].platforms.push(platName);
          }
        }
      });
    };
    ingestComicSales(readRealmComics, 'ReadRealm');
    ingestComicSales(chaplyComics, 'Chaply');
    ingestComicSales(kairewComics, 'Kairew');

    // 3. กรอง PayoutClaims ที่อยู่ในเดือนเป้าหมาย
    const targetMonthClaims = allClaims.filter(c => {
      if (c.claimmonth && String(c.claimmonth).trim() === targetMonth) return true;
      if (c.daterange && c.daterange.indexOf(targetMonth) !== -1) return true;
      const chkDate = (val) => {
        if (!val) return false;
        try {
          const d = new Date(val);
          return !isNaN(d.getTime()) && Utilities.formatDate(d, "GMT+7", "yyyy-MM") === targetMonth;
        } catch(e) { return false; }
      };
      return chkDate(c.enddate) || chkDate(c.startdate) || chkDate(c.paidat) || chkDate(c.createdat);
    });

    // 4. กรอง BudgetTransactions ในเดือนเป้าหมาย
    const platformIncomeBreakdown = {};
    let totalBudgetRevenue = 0;
    allTransactions.forEach(t => {
      if (!t.date) return;
      try {
        const d = new Date(t.date);
        if (isNaN(d.getTime())) return;
        if (Utilities.formatDate(d, "GMT+7", "yyyy-MM") === targetMonth) {
          const tType = String(t.type || '').toLowerCase();
          if (tType === 'income' || tType === 'รายรับ') {
            const amt = parseFloat(t.amount) || 0;
            totalBudgetRevenue += amt;
            const cat = t.category || 'Other';
            platformIncomeBreakdown[cat] = (platformIncomeBreakdown[cat] || 0) + amt;
          }
        }
      } catch(e) {}
    });

    // 5. รวมยอดต้นทุนค่าแรงและจำนวนตอนแยกตามมังงะ
    const mangaStats = {};
    const staffClaimsSummary = {};
    let totalPayrollPaid = 0;

    targetMonthClaims.forEach(c => {
      const claimAmt = parseFloat(c.totalamount) || 0;
      totalPayrollPaid += claimAmt;
      const staff = c.staffname || 'Unknown';
      if (!staffClaimsSummary[staff]) {
        staffClaimsSummary[staff] = { staffName: staff, role: c.role || '', totalAmount: 0, claimsCount: 0 };
      }
      staffClaimsSummary[staff].totalAmount += claimAmt;
      staffClaimsSummary[staff].claimsCount += 1;

      let tasks = [];
      try {
        tasks = JSON.parse(c.queueitemids || '[]');
      } catch(e) {}

      tasks.forEach(t => {
        const rawMid = t.mangaId || t.mangaid || t.manga_id;
        const strMid = String(rawMid === null || rawMid === undefined ? '' : rawMid).trim();
        // Requirement: ถ้าไม่มี mangaid ให้ข้ามไปเลย ไม่ต้องนำมาคำนวณ
        if (!strMid || strMid === '0' || strMid.toLowerCase() === 'undefined' || strMid.toLowerCase() === 'null') {
          return;
        }

        let mName = (t.mangaName || '').trim();
        if ((!mName || mName === 'Unknown') && mangaIdMap[strMid]) {
          mName = mangaIdMap[strMid].manganame;
        }
        if (!mName || mName === 'Unknown') return; // Requirement: ข้าม task ที่ไม่ทราบชื่อมังงะ
        const mObj = mangaNameMap[mName] || mangaIdMap[strMid] || {};
        const metaStatus = mObj.status ? String(mObj.status).trim().toLowerCase() : '';
        if (metaStatus === 'ยังไม่เปิดเรื่อง' || metaStatus === 'ยังไม่ได้เปิดเรื่อง' || metaStatus === 'unopened') {
          return; // Requirement: ยกเว้นบางเรื่องที่ยังไม่ได้เปิดเรื่อง
        }

        if (!mangaStats[mName]) {
          const mObj = mangaNameMap[mName] || mangaIdMap[strMid] || {};
          mangaStats[mName] = {
            name: mName,
            mangaId: mObj.mangaid || strMid,
            chapters: {},
            totalCost: 0,
            revenue: 0,
            website: mObj.website || 'ReadRealm แปลจนเมื่อย',
            category: mObj.category || 'Manhua',
            hasClaimCost: true,
            staff: {},
            steps: {}
          };
        }

        const amt = parseFloat(t.amount) || 0;
        mangaStats[mName].totalCost += amt;
        if (t.chapter !== undefined && t.chapter !== null && String(t.chapter).trim() !== '') {
          mangaStats[mName].chapters[String(t.chapter).trim()] = true;
        }
        if (t.step) {
          mangaStats[mName].steps[t.step] = (mangaStats[mName].steps[t.step] || 0) + amt;
        }
        mangaStats[mName].staff[staff] = (mangaStats[mName].staff[staff] || 0) + amt;
      });
    });

    // ถ้าเดือนนั้นยังไม่มี PayoutClaims หรือมีมังงะใน WorkQueue ที่ยังไม่ได้เบิก ให้คำนวณจาก WorkQueue
    // Helper: ตรวจสอบเดือนที่มีกิจกรรมจริงของคิวงาน (GMT+7)
    // ลำดับความสำคัญ: publishtime -> typesettime -> translatetime -> uploadtime -> createdat
    const getQueueItemEffectiveMonth = (q) => {
      const getMonthStr = (val) => {
        if (!val) return null;
        try {
          const d = new Date(val);
          return !isNaN(d.getTime()) ? Utilities.formatDate(d, "GMT+7", "yyyy-MM") : null;
        } catch(e) { return null; }
      };

      // 1. หากเผยแพร่แล้ว ให้ยึดเวลาเผยแพร่เป็นหลัก
      const pubM = getMonthStr(q.publishtime);
      if (pubM) return pubM;

      // 2. หากยังไม่เผยแพร่ ให้ยึดขั้นตอนการผลิตล่าสุดที่มีเวลาบันทึก
      const typeM = getMonthStr(q.typesettime);
      if (typeM) return typeM;

      const transM = getMonthStr(q.translatetime);
      if (transM) return transM;

      const upM = getMonthStr(q.uploadtime);
      if (upM) return upM;

      // 3. Fallback กรณีไม่มี timestamp การผลิตเลย
      return getMonthStr(q.createdat);
    };

    allWorkQueue.forEach(q => {
      // Requirement: ใน calculateAndSyncMonthlyMangaSales: ในลูปที่นำคิวงานจาก WorkQueue มารวมต้นทุน หากรายการใดไม่มี mangaid (ว่างเปล่า, null, undefined, หรือเป็น 0 / "") ให้ continue ข้ามไปเลยทันที ไม่ต้องนำมาคำนวณหรือสร้างแถวใน MangaSales
      const qMId = String(q.mangaid === null || q.mangaid === undefined ? '' : q.mangaid).trim();
      if (!qMId || qMId === '0' || qMId.toLowerCase() === 'undefined' || qMId.toLowerCase() === 'null') {
        return; // continue ข้ามไปเลยทันที
      }

      try {
        const qMonth = getQueueItemEffectiveMonth(q);
        if (qMonth !== targetMonth) return;

        const mObj = mangaIdMap[String(q.mangaid)] || {};
        const metaStatus = mObj.status ? String(mObj.status).trim().toLowerCase() : '';
        if (metaStatus === 'ยังไม่เปิดเรื่อง' || metaStatus === 'ยังไม่ได้เปิดเรื่อง' || metaStatus === 'unopened') {
          return; // Requirement: ยกเว้นบางเรื่องที่ยังไม่ได้เปิดเรื่อง
        }
        const qMId = String(q.mangaid || '').trim();
        let mName = (mObj.manganame || KNOWN_MANGA_ID_MAP[qMId] || '').trim();
        if (!mName) {
          const thai = getThaiMangaInfo(qMId);
          if (thai && thai.manganame && !thai.manganame.startsWith('Manga #')) {
            mName = thai.manganame.trim();
          }
        }
        if (!mName) {
          mName = qMId ? KNOWN_MANGA_ID_MAP[qMId] || mObj.manganame || '' : '';
        }
        if (!mName || mName.startsWith('Manga #') || mName.toLowerCase() === 'unknown') return;

        // หากมังงะนี้ยังไม่มีใน mangaStats หรือยังไม่มี Claims ในเดือนนี้
        if (!mangaStats[mName] || !mangaStats[mName].hasClaimCost) {
          if (!mangaStats[mName]) {
            mangaStats[mName] = {
              name: mName,
              mangaId: q.mangaid || '',
              chapters: {},
              totalCost: 0,
              revenue: 0,
              website: mObj.website || 'ReadRealm แปลจนเมื่อย',
              category: mObj.category || 'Manhua',
              staff: {},
              steps: {}
            };
          }

          let chapCount = 1;
          if (q.chapter) {
            const m = String(q.chapter).match(/(\d+)\s*[-~ถึง]\s*(\d+)/);
            if (m) chapCount = Math.max(1, Math.abs(parseInt(m[2], 10) - parseInt(m[1], 10)) + 1);
            mangaStats[mName].chapters[String(q.chapter).trim()] = true;
          }

          let estCost = 0;
          const isDone = (st) => st === 'เสร็จแล้ว' || st === 'done';
          const isExcluded = (name) => ['apt', 'ภูมิ'].includes(String(name || '').toLowerCase().trim());

          if (isDone(q.uploadstatus) && q.uploadername && !isExcluded(q.uploadername)) estCost += chapCount * 10;
          if (isDone(q.extractstatus) && q.extractorname && !isExcluded(q.extractorname)) estCost += chapCount * 10;
          if (isDone(q.translatestatus) && q.translatorname && !isExcluded(q.translatorname)) {
            const rate = String(q.translatorname).toLowerCase().includes('pratchaya') ? 100 : 25;
            estCost += chapCount * rate;
          }
          if (isDone(q.typesetstatus) && q.typesettername && !isExcluded(q.typesettername)) {
            const isKor = String(mObj.category || '').toLowerCase().includes('manhwa') || String(q.typesetstatus).includes('เกาหลี');
            const rate = isKor ? 50 : 45;
            estCost += chapCount * rate;
          }
          mangaStats[mName].totalCost += estCost;
        }
      } catch(e) {}
    });

    // 6. ดึงข้อมูล MangaSales เดิมที่มีอยู่
    const sheet = getSheet(MANGA_SALES_SHEET_NAME);
    const existingSales = getMangaSales();
    const existingMonthSalesMap = {};
    const existingOtherMonthsSales = [];

    existingSales.forEach(s => {
      let isSameMonth = false;
      if (s.month && String(s.month).trim() === targetMonth) {
        isSameMonth = true;
      } else if (s.date) {
        try {
          const d = new Date(s.date);
          if (!isNaN(d.getTime()) && Utilities.formatDate(d, "GMT+7", "yyyy-MM") === targetMonth) {
            isSameMonth = true;
          }
        } catch(e) {}
      }

      if (isSameMonth) {
        if (s.seriesname) {
          const sName = s.seriesname.trim();
          if (!existingMonthSalesMap[sName] || parseFloat(s.revenue) > parseFloat(existingMonthSalesMap[sName].revenue || 0)) {
            existingMonthSalesMap[sName] = s;
          }
        }
      } else {
        existingOtherMonthsSales.push(s);
      }
    });

    // 7. แมตช์รายได้ (Revenue)
    // - ดึงยอดขายจาก Multi-Platform Growth (ReadRealm + Chaply + Kairew) แบบ Robust Normalized Matching
    // - คงค่ายอดขายเดิมที่เคยบันทึกไว้ในเดือนนั้น (เช่น กรณีแก้ไขตัวเลขด้วยตนเอง)
    Object.keys(mangaStats).forEach(mName => {
      const item = mangaStats[mName];
      const normKey = normalizeMangaTitle(mName);
      const platData = platformSalesMap[mName] || (normKey ? platformSalesNormMap[normKey] : null);

      // 7. แมตช์รายได้ (Revenue)
      // ลำดับความสำคัญ:
      // 1. customMonthlySalesMap ถ้ามีการส่งค่ายอดขายจริงรายเรื่องมา
      // 2. platData.monthly_sales (ยอดขายจริงเดือนนั้นจาก Multi-Platform Growth รวมทุกแพลตฟอร์มแบบไม่บวกซ้ำ)
      // 3. platData.sales_delta30d
      // 4. existingMonthSalesMap (ที่ไม่ถูกพิษยอดสะสม)
      if (customMonthlySalesMap && (customMonthlySalesMap[mName] !== undefined || (normKey && customMonthlySalesMap[normKey] !== undefined))) {
        item.revenue = parseFloat(customMonthlySalesMap[mName] !== undefined ? customMonthlySalesMap[mName] : customMonthlySalesMap[normKey]) || 0;
      } else if (platData && typeof platData.monthly_sales === 'number' && platData.monthly_sales > 0) {
        item.revenue = platData.monthly_sales;
      } else if (platData && platData.sales_delta30d > 0) {
        item.revenue = platData.sales_delta30d;
      } else if (existingMonthSalesMap[mName] && parseFloat(existingMonthSalesMap[mName].revenue) > 0) {
        const existRev = parseFloat(existingMonthSalesMap[mName].revenue);
        // หากยอดเดิมที่บันทึกไว้ในชีตตรงกับยอดสะสมตลอดกาล (total_sales) หรือสูงผิดปกติ ให้ล้างออกทันที
        const isLifetimePoisoned = platData && (
          (platData.total_sales > 0 && Math.abs(existRev - platData.total_sales) < 500) ||
          (existRev > 20000 && (!platData.monthly_sales || platData.monthly_sales < 10000))
        );
        if (isLifetimePoisoned) {
          item.revenue = (platData && platData.monthly_sales > 0) ? platData.monthly_sales : 0;
        } else {
          item.revenue = existRev;
        }
      } else {
        item.revenue = 0;
      }

      if (platData && platData.platforms && platData.platforms.length > 1) {
        item.website = platData.platforms.join(' + ');
      } else if (platData && platData.platform) {
        item.website = platData.platform;
      }
    });

    // ถ้ามีเรื่องเดิมใน existingMonthSalesMap ที่เดือนนี้ไม่มีงาน แต่เคยบันทึกยอดขายไว้
    Object.keys(existingMonthSalesMap).forEach(mName => {
      if (!mangaStats[mName]) {
        const oldSale = existingMonthSalesMap[mName];
        const oldMid = String(oldSale.serieschapterid || oldSale.mangaid || oldSale.manga_id || '').trim();
        // Requirement: ถ้าไม่มี mangaid ให้ข้ามไปเลย ไม่ต้องนำมาคำนวณ
        if (!oldMid || oldMid === '0' || oldMid.toLowerCase() === 'undefined' || oldMid.toLowerCase() === 'null') {
          return;
        }
        if (mName.toLowerCase() === 'unknown' || mName.startsWith('Manga #')) {
          return;
        }
        const oldRev = parseFloat(oldSale.revenue) || 0;
        const normKey = normalizeMangaTitle(mName);
        const platData = platformSalesMap[mName] || (normKey ? platformSalesNormMap[normKey] : null);
        const isLifetimePoisoned = platData && (
          (platData.total_sales > 0 && Math.abs(oldRev - platData.total_sales) < 500) ||
          (oldRev > 20000 && (!platData.monthly_sales || platData.monthly_sales < 10000))
        );
        const realRev = isLifetimePoisoned ? (platData && platData.monthly_sales > 0 ? platData.monthly_sales : 0) : oldRev;
        // ต้องมียอดขายจริงเท่านั้น จึงจะคงรายการไว้สำหรับเรื่องที่ไม่มีงานทำในเดือนนี้
        if (realRev <= 0) {
          return;
        }
        mangaStats[mName] = {
          name: mName,
          mangaId: oldMid,
          chapters: {},
          totalCost: parseFloat(oldSale.totalcost) || 0,
          revenue: parseFloat(oldSale.revenue) || 0,
          website: oldSale.website || 'ReadRealm แปลจนเมื่อย',
          category: oldSale.category || 'Manhua',
          staff: {},
          steps: {}
        };
        const chCount = parseInt(oldSale.chapterscount, 10) || 1;
        for (let i = 1; i <= chCount; i++) mangaStats[mName].chapters[String(i)] = true;
      }
    });

    // 8. สร้างแถวรายการใหม่ของเดือนนี้ พร้อมคำนวณกำไร
    const calculatedSalesRows = [];
    let runningTotalRev = 0;
    let runningTotalCost = 0;

    const statsKeys = Object.keys(mangaStats);
    statsKeys.forEach((mName) => {
      const item = mangaStats[mName];
      const strMid = String(item.mangaId || '').trim();
      // Requirement: ถ้าไม่มี mangaid ให้ข้ามไปเลย ไม่ต้องนำมาคำนวณหรือสร้างแถวใน MangaSales
      if (!strMid || strMid === '0' || strMid.toLowerCase() === 'undefined' || strMid.toLowerCase() === 'null') {
        return;
      }

      if (item.name.toLowerCase() === 'unknown' || item.name.startsWith('Manga #')) {
        return;
      }
      const chaptersCount = Object.keys(item.chapters).length || 0;
      const totalCost = Math.round((item.totalCost || 0) * 100) / 100;
      const rev = Math.round((item.revenue || 0) * 100) / 100;
      const profit = Math.round((rev - totalCost) * 100) / 100;

      // กรองเรื่องที่ไม่มีกิจกรรมจริงในเดือนนี้ (ไม่มีต้นทุน ไม่มียอดขาย และไม่มีจำนวนตอน)
      if (totalCost <= 0 && rev <= 0 && chaptersCount <= 0) {
        return;
      }

      const costPerChap = chaptersCount > 0 ? Math.round((totalCost / chaptersCount) * 100) / 100 : 0;

      runningTotalRev += rev;
      runningTotalCost += totalCost;

      calculatedSalesRows.push({
        date: lastDayStr,
        month: targetMonth,
        serieschapterid: strMid,
        seriesname: item.name,
        chapterscount: chaptersCount,
        category: item.category || 'Manhua',
        website: item.website || 'ReadRealm แปลจนเมื่อย',
        page: '',
        targetperchapter: 0,
        totaltarget: 0,
        costperchapter: costPerChap,
        totalcost: totalCost,
        revenue: rev,
        profit: profit
      });
    });

    // Requirement B: "เรียงมีกำไรไว้บน เริ่มขาดทุนไว้ล่าง จากคอลัมนท์ กำไร/ขาดทุน"
    calculatedSalesRows.sort((a, b) => (Number(b.profit) || 0) - (Number(a.profit) || 0));

    // 9. อัปเดตข้อมูลลง Google Sheet MangaSales
    // รวมรายการของเดือนอื่น + รายการของเดือนเป้าหมายที่คำนวณเสร็จ (กรองเฉพาะรายการที่มี mangaid)
    const allFinalSales = existingOtherMonthsSales.concat(calculatedSalesRows).filter(sale => {
      const mid = String(sale.serieschapterid || sale.mangaid || sale.manga_id || '').trim();
      return mid !== '' && mid !== '0' && mid.toLowerCase() !== 'undefined' && mid.toLowerCase() !== 'null';
    });

    const lastCol = sheet.getLastColumn();
    const headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(h => h.toString().toLowerCase().trim());

    const sheetRows = allFinalSales.map(sale => {
      return headers.map(header => {
        if (header === 'date') return sale.date ? String(sale.date).slice(0, 10) : lastDayStr;
        if (header === 'month') return sale.month ? String(sale.month).slice(0, 7) : targetMonth;
        if (header === 'serieschapterid') return sale.serieschapterid || '';
        if (header === 'seriesname') return sale.seriesname || '';
        if (header === 'chapterscount') return sale.chapterscount || 0;
        if (header === 'category') return sale.category || '';
        if (header === 'website') return sale.website || '';
        if (header === 'page') return sale.page || '';
        if (header === 'targetperchapter') return sale.targetperchapter || 0;
        if (header === 'totaltarget') return sale.totaltarget || 0;
        if (header === 'costperchapter') return sale.costperchapter || 0;
        if (header === 'totalcost') return sale.totalcost || 0;
        if (header === 'revenue') return sale.revenue || 0;
        if (header === 'profit') return sale.profit || 0;
        return '';
      });
    });

    const currentLastRow = sheet.getLastRow();
    if (currentLastRow > 1) {
      sheet.getRange(2, 1, currentLastRow - 1, lastCol).clearContent();
    }

    if (sheetRows.length > 0) {
      sheet.getRange(2, 1, sheetRows.length, lastCol).setValues(sheetRows);
    }

    invalidateCache(['manga_sales', 'financial_sales']);

    const totalChapters = calculatedSalesRows.reduce((acc, r) => acc + (r.chapterscount || 0), 0);
    // User Requirement: "รายรับให้ดึงจาก งบประมาณ & บัญชี ซึ่งต้องได้ 60k+"
    // ยึดรายรับจาก BudgetTransactions (งบประมาณ & บัญชี) เป็นหลัก หากไม่มีจึง fallback ไปใช้ runningTotalRev
    const finalRevenue = totalBudgetRevenue > 0 ? totalBudgetRevenue : runningTotalRev;
    const finalProfit = finalRevenue - runningTotalCost;
    const marginPct = finalRevenue > 0 ? (finalProfit / finalRevenue) * 100 : 0;

    return {
      success: true,
      month: targetMonth,
      count: calculatedSalesRows.length,
      list: getMangaSales(),
      summary: {
        targetMonth: targetMonth,
        totalRevenue: Math.round(finalRevenue * 100) / 100,
        totalCost: Math.round(runningTotalCost * 100) / 100,
        netProfit: Math.round(finalProfit * 100) / 100,
        marginPct: Math.round(marginPct * 100) / 100,
        seriesCount: calculatedSalesRows.length,
        totalChapters: totalChapters,
        avgCostPerChapter: totalChapters > 0 ? Math.round((runningTotalCost / totalChapters) * 100) / 100 : 0,
        staffBreakdown: Object.values(staffClaimsSummary),
        platformBreakdown: platformIncomeBreakdown,
        budgetRevenue: totalBudgetRevenue,
        ledgerMangaRevenue: runningTotalRev
      }
    };
  } catch (err) {
    console.error('calculateAndSyncMonthlyMangaSales error:', err);
    return { error: 'คำนวณและกระทบยอดรายเดือนล้มเหลว: ' + err.toString() };
  } finally {
  }
}




function countFinishedChapters(mangaId, year, month) {
  try {
    const queue = getWorkQueue();
    let totalCount = 0;
    queue.forEach(q => {
      if (q.mangaid.toString() !== mangaId.toString()) return;
      if (q.poststatus !== 'เสร็จแล้ว') return;
      
      const d = new Date(q.createdat);
      if (d.getFullYear() === parseInt(year) && (d.getMonth() + 1) === parseInt(month)) {
        const range = parseChapterRange(q.chapter);
        totalCount += range.count;
      }
    });
    
    return totalCount;
  } catch (e) {
    return 0;
  }
}

function getWebsiteList() {
  try {
    const sheet = getSheet(WEBSITE_SHEET_NAME);
    const data = sheet.getDataRange().getValues();
    if (data.length <= 1) return [];

    data.shift();
    return data.map(row => row[0]).filter(Boolean);
  } catch (err) {
    console.error('getWebsiteList Error:', err);
    return [];
  }
}

function getFinancialInitData() {
  return {
    manga: getMangaList(),
    sales: getMangaSales(),
    websites: getWebsiteList(),
    transactions: getBudgetTransactions()
  };
}

function verifyPasscode(pass) {
  return pass === ACCESS_PASSCODE;
}

function verifyFinancialPasscode(pass) {
  return pass === FINANCIAL_PASSCODE;
}

/**
 * Send notification to Telegram
 */
function sendTelegramNotification(message, disablePreview, plainText, throwOnError) {
  const strict = Boolean(throwOnError);
  if (!TELEGRAM_BOT_TOKEN || TELEGRAM_BOT_TOKEN === 'YOUR_BOT_TOKEN_HERE' || !TELEGRAM_CHAT_ID) {
    const configErr = 'Missing or invalid TELEGRAM_BOT_TOKEN or TELEGRAM_CHAT_ID in Script Properties';
    if (strict) {
      throw new Error(configErr);
    }
    console.error('Telegram notification skipped:', configErr);
    return { ok: false, error: configErr };
  }
  
  const url = `https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage`;
  const payload = {
    'chat_id': TELEGRAM_CHAT_ID,
    'text': message
  };
  if (!plainText) {
    payload['parse_mode'] = 'HTML';
  }
  if (disablePreview) {
    payload['disable_web_page_preview'] = true;
  }
  
  const options = {
    'method': 'post',
    'contentType': 'application/json',
    'payload': JSON.stringify(payload),
    'muteHttpExceptions': true
  };
  
  try {
    const response = UrlFetchApp.fetch(url, options);
    const statusCode = response.getResponseCode();
    const bodyText = response.getContentText() || '';
    let parsed = null;
    try {
      parsed = bodyText ? JSON.parse(bodyText) : null;
    } catch (parseErr) {
      parsed = null;
    }

    if (statusCode !== 200 || !parsed || parsed.ok !== true) {
      const detail = (parsed && parsed.description)
        ? String(parsed.description)
        : String(bodyText).slice(0, 300);
      const safeDetail = detail.split(TELEGRAM_BOT_TOKEN).join('[REDACTED]');
      const errMsg = `Telegram API error (HTTP ${statusCode}): ${safeDetail}`;
      console.error(errMsg);
      if (strict) {
        throw new Error(errMsg);
      }
      return { ok: false, statusCode: statusCode, error: errMsg };
    }

    return {
      ok: true,
      statusCode: statusCode,
      messageId: parsed.result ? parsed.result.message_id : null
    };
  } catch (e) {
    const rawMsg = e ? e.toString() : String(e);
    const containsToken = rawMsg.indexOf(TELEGRAM_BOT_TOKEN) !== -1;
    const safeMsg = containsToken ? rawMsg.split(TELEGRAM_BOT_TOKEN).join('[REDACTED]') : rawMsg;
    console.error('Telegram Error:', safeMsg);
    if (strict) {
      if (containsToken) {
        throw new Error(safeMsg);
      }
      throw e;
    }
    return { ok: false, error: safeMsg };
  }
}

/**
 * Return true only for HTTP 400 photo/media/URL rejection errors where falling
 * back to sendMessage is safe. Never fall back on auth/chat errors.
 */
function isTelegramPhotoFallbackError_(statusCode, errorText) {
  if (Number(statusCode) !== 400) {
    return false;
  }
  const text = String(errorText || '');
  if (/chat not found|bot was blocked|user is deactivated|forbidden|unauthorized|chat_id|not enough rights|have no rights/i.test(text)) {
    return false;
  }
  return /wrong file identifier|failed to get http url content|wrong type of the web page content|file of size|webpage_curl_failed|webpage_media_empty|photo_invalid_dimensions|photo_save_file_invalid|invalid file http url|failed to get url|webp|image_process_failed/i.test(text);
}

/**
 * Send a photo card with caption to Telegram.
 */
function sendTelegramPhoto(photoUrl, caption, plainText, throwOnError) {
  const strict = Boolean(throwOnError);
  if (!TELEGRAM_BOT_TOKEN || TELEGRAM_BOT_TOKEN === 'YOUR_BOT_TOKEN_HERE' || !TELEGRAM_CHAT_ID) {
    const configErr = 'Missing or invalid TELEGRAM_BOT_TOKEN or TELEGRAM_CHAT_ID in Script Properties';
    if (strict) {
      throw new Error(configErr);
    }
    console.error('Telegram photo skipped:', configErr);
    return { ok: false, error: configErr };
  }

  const rawCaption = String(caption || '');
  const safeCaption = rawCaption.length > 1024 ? rawCaption.slice(0, 1023) + '…' : rawCaption;
  const url = `https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendPhoto`;
  const payload = {
    'chat_id': TELEGRAM_CHAT_ID,
    'photo': String(photoUrl || '').trim(),
    'caption': safeCaption
  };
  if (!plainText) {
    payload['parse_mode'] = 'HTML';
  }

  const options = {
    'method': 'post',
    'contentType': 'application/json',
    'payload': JSON.stringify(payload),
    'muteHttpExceptions': true
  };

  try {
    const response = UrlFetchApp.fetch(url, options);
    const statusCode = response.getResponseCode();
    const bodyText = response.getContentText() || '';
    let parsed = null;
    try {
      parsed = bodyText ? JSON.parse(bodyText) : null;
    } catch (parseErr) {
      parsed = null;
    }

    if (statusCode !== 200 || !parsed || parsed.ok !== true) {
      const detail = (parsed && parsed.description)
        ? String(parsed.description)
        : String(bodyText).slice(0, 300);
      const safeDetail = detail.split(TELEGRAM_BOT_TOKEN).join('[REDACTED]');
      const retryAfter = (statusCode === 429 && parsed && parsed.parameters && parsed.parameters.retry_after != null)
        ? Number(parsed.parameters.retry_after)
        : null;
      const retrySuffix = retryAfter !== null && !isNaN(retryAfter) ? ` (retry_after=${retryAfter})` : '';
      const errMsg = `Telegram sendPhoto error (HTTP ${statusCode}): ${safeDetail}${retrySuffix}`;
      console.error(errMsg);
      if (strict) {
        throw new Error(errMsg);
      }
      return { ok: false, statusCode: statusCode, retryAfter: retryAfter, error: errMsg };
    }

    return {
      ok: true,
      statusCode: statusCode,
      messageId: parsed.result ? parsed.result.message_id : null
    };
  } catch (e) {
    const rawMsg = e ? e.toString() : String(e);
    const containsToken = rawMsg.indexOf(TELEGRAM_BOT_TOKEN) !== -1;
    const safeMsg = containsToken ? rawMsg.split(TELEGRAM_BOT_TOKEN).join('[REDACTED]') : rawMsg;
    console.error('Telegram Photo Error:', safeMsg);
    if (strict) {
      if (containsToken) {
        throw new Error(safeMsg);
      }
      throw e;
    }
    return { ok: false, error: safeMsg };
  }
}

/**
 * Send one or more Telegram digest items (photo + caption with text fallback)
 * or legacy pre-formatted plain-text message chunks.
 */
function sendTelegramDigestMessages(payload) {
  if (payload && Array.isArray(payload.items)) {
    const cleanItems = payload.items
      .map(it => (it && typeof it === 'object')
        ? { photo: String(it.photo || '').trim(), caption: String(it.caption || '').trim() }
        : { photo: '', caption: '' })
      .filter(it => Boolean(it.caption));
    if (!cleanItems.length) {
      throw new Error('SEND_TELEGRAM_DIGEST requires a non-empty items array');
    }
    if (!TELEGRAM_BOT_TOKEN || TELEGRAM_BOT_TOKEN === 'YOUR_BOT_TOKEN_HERE' || !TELEGRAM_CHAT_ID) {
      throw new Error('Missing TELEGRAM_BOT_TOKEN or TELEGRAM_CHAT_ID in Script Properties');
    }

    let sent = 0;
    let photos = 0;
    let fallbacks = 0;
    for (let i = 0; i < cleanItems.length; i++) {
      if (i > 0) {
        Utilities.sleep(500);
      }
      if (cleanItems[i].photo) {
        const res = sendTelegramPhoto(cleanItems[i].photo, cleanItems[i].caption, true, false);
        if (res.ok) {
          sent++;
          photos++;
        } else if (isTelegramPhotoFallbackError_(res.statusCode, res.error)) {
          sendTelegramNotification(cleanItems[i].caption, false, true, true);
          sent++;
          fallbacks++;
        } else {
          throw new Error(res.error || 'Telegram sendPhoto error');
        }
      } else {
        sendTelegramNotification(cleanItems[i].caption, false, true, true);
        sent++;
        fallbacks++;
      }
    }
    return { sent: sent, total: cleanItems.length, photos: photos, fallbacks: fallbacks };
  }

  const rawMessages = payload && Array.isArray(payload.messages) ? payload.messages : [];
  const cleanMessages = rawMessages
    .map(m => String(m || '').trim())
    .filter(Boolean);
  if (!cleanMessages.length) {
    throw new Error('SEND_TELEGRAM_DIGEST requires a non-empty messages array');
  }
  if (!TELEGRAM_BOT_TOKEN || TELEGRAM_BOT_TOKEN === 'YOUR_BOT_TOKEN_HERE' || !TELEGRAM_CHAT_ID) {
    throw new Error('Missing TELEGRAM_BOT_TOKEN or TELEGRAM_CHAT_ID in Script Properties');
  }

  let sent = 0;
  for (let i = 0; i < cleanMessages.length; i++) {
    if (i > 0) {
      Utilities.sleep(500);
    }
    sendTelegramNotification(cleanMessages[i], true, true, true);
    sent++;
  }
  return { sent: sent, total: cleanMessages.length };
}

function redactTelegramSecret_(value) {
  const str = String(value == null ? '' : value);
  if (!TELEGRAM_BOT_TOKEN) return str;
  return str.split(TELEGRAM_BOT_TOKEN).join('[REDACTED]');
}

function callTelegramReadOnlyApi_(method, params) {
  const queryParts = [];
  if (params && typeof params === 'object') {
    Object.keys(params).forEach(key => {
      if (params[key] !== undefined && params[key] !== null && String(params[key]) !== '') {
        queryParts.push(encodeURIComponent(key) + '=' + encodeURIComponent(String(params[key])));
      }
    });
  }
  const qs = queryParts.length ? '?' + queryParts.join('&') : '';
  const url = `https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/${method}${qs}`;
  try {
    const response = UrlFetchApp.fetch(url, {
      method: 'get',
      muteHttpExceptions: true
    });
    const statusCode = response.getResponseCode();
    const bodyText = response.getContentText() || '';
    let parsed = null;
    try {
      parsed = JSON.parse(bodyText);
    } catch (parseErr) {
      return {
        ok: false,
        statusCode: statusCode,
        description: redactTelegramSecret_(bodyText.slice(0, 200) || 'Invalid JSON response'),
        result: null
      };
    }
    const ok = statusCode >= 200 && statusCode < 300 && Boolean(parsed && parsed.ok);
    return {
      ok: ok,
      statusCode: statusCode,
      description: parsed && parsed.description ? redactTelegramSecret_(parsed.description) : '',
      result: parsed && parsed.result !== undefined ? parsed.result : null
    };
  } catch (err) {
    const rawMsg = err && err.message ? err.message : String(err);
    return {
      ok: false,
      statusCode: 0,
      description: redactTelegramSecret_(rawMsg),
      result: null
    };
  }
}

/**
 * Read-only diagnostic returning safe Telegram bot metadata, configured chat check,
 * webhook status (without URL), and discovered chats from getUpdates when no webhook is set.
 * Never returns tokens, passcodes, webhook URLs, or message text.
 */
function getTelegramBotInfo() {
  if (!TELEGRAM_BOT_TOKEN || TELEGRAM_BOT_TOKEN === 'YOUR_BOT_TOKEN_HERE') {
    throw new Error('Missing or invalid TELEGRAM_BOT_TOKEN in Script Properties');
  }

  const meRes = callTelegramReadOnlyApi_('getMe');
  const meResult = meRes.result && typeof meRes.result === 'object' ? meRes.result : {};
  const bot = {
    ok: meRes.ok,
    id: meResult.id !== undefined ? meResult.id : null,
    username: meResult.username || '',
    first_name: meResult.first_name || ''
  };
  if (!meRes.ok) {
    bot.statusCode = meRes.statusCode;
    bot.description = meRes.description;
  }

  let chatInfo;
  if (TELEGRAM_CHAT_ID) {
    const chatRes = callTelegramReadOnlyApi_('getChat', { chat_id: TELEGRAM_CHAT_ID });
    const rawChat = chatRes.result && typeof chatRes.result === 'object' ? chatRes.result : null;
    chatInfo = {
      ok: chatRes.ok,
      statusCode: chatRes.statusCode,
      description: chatRes.description || '',
      chat: rawChat ? {
        id: rawChat.id !== undefined ? rawChat.id : null,
        type: rawChat.type || '',
        title: rawChat.title || ''
      } : null
    };
  } else {
    chatInfo = {
      ok: false,
      statusCode: 0,
      description: 'TELEGRAM_CHAT_ID not configured in Script Properties',
      chat: null
    };
  }

  const webhookRes = callTelegramReadOnlyApi_('getWebhookInfo');
  const rawWebhook = webhookRes.result && typeof webhookRes.result === 'object' ? webhookRes.result : {};
  const hasWebhook = Boolean(rawWebhook.url);
  const webhook = {
    ok: webhookRes.ok,
    hasWebhook: hasWebhook,
    pendingUpdateCount: typeof rawWebhook.pending_update_count === 'number' ? rawWebhook.pending_update_count : 0,
    lastErrorMessage: rawWebhook.last_error_message ? redactTelegramSecret_(rawWebhook.last_error_message) : ''
  };
  if (!webhookRes.ok) {
    webhook.statusCode = webhookRes.statusCode;
    webhook.description = webhookRes.description;
  }

  const discoveredChats = [];
  if (!hasWebhook) {
    const updatesRes = callTelegramReadOnlyApi_('getUpdates', { limit: 20 });
    if (updatesRes.ok && Array.isArray(updatesRes.result)) {
      const seen = {};
      for (let i = 0; i < updatesRes.result.length; i++) {
        const upd = updatesRes.result[i];
        if (!upd || typeof upd !== 'object') continue;
        const candidates = [
          upd.message && upd.message.chat,
          upd.my_chat_member && upd.my_chat_member.chat,
          upd.channel_post && upd.channel_post.chat
        ];
        for (let j = 0; j < candidates.length; j++) {
          const c = candidates[j];
          if (!c || typeof c !== 'object' || c.id === undefined || c.id === null) continue;
          const key = String(c.id);
          if (seen[key]) continue;
          seen[key] = true;
          discoveredChats.push({
            id: c.id,
            type: c.type || '',
            title: c.title || '',
            username: c.username || ''
          });
        }
      }
    }
  }

  return {
    bot: bot,
    getChat: chatInfo,
    webhook: webhook,
    discoveredChats: discoveredChats
  };
}

function getMangaNameById(mangaId) {
  const mangaList = getMangaList();
  const manga = mangaList.find(m => m.mangaid.toString() === mangaId.toString());
  return manga ? manga.manganame : 'มังงะไม่ทราบชื่อ';
}

function handleTelegramCommand(chatId, command, args) {
  let response = '';
  
  switch (command) {
    case '/start':
    case '/help':
      response = "<b>📚 ระบบ MangaHub Bot</b>\n\n" +
                 "คำสั่งที่ใช้งานได้:\n" +
                 "/status - ดูภาพรวมงานค้างทั้งหมด\n" +
                 "/waiting [ขั้นตอน] - ดูรายชื่อตอนที่รอทำ\n" +
                 "/ready_publish - ดูงานที่ลงคำเสร็จแล้ว (รอ Publish/อัปเว็บ)\n" +
                 "/ready_typeset - ดูงานที่แปลเสร็จแล้ว (รอลงคำ)\n" +
                 "/ready_translate - ดูงานที่ดึงคำเสร็จแล้ว (รอแปล)\n\n" +
                 "ขั้นตอนที่ระบุได้: <code>raw, extract, translate, typeset, publish, post</code>";
      break;
      
    case '/status':
      response = getTelegramStatusSummary();
      break;
      
    case '/waiting':
      response = getTelegramWaitingList(args[0]);
      break;
      
    case '/ready_publish':
    case '/ready_upload':
      response = getTelegramReadyList('publish');
      break;
      
    case '/ready_typeset':
      response = getTelegramReadyList('typeset');
      break;
      
    case '/ready_translate':
      response = getTelegramReadyList('translate');
      break;

    default:
      if (command.startsWith('/')) {
        response = "ขออภัย ไม่รู้จักคำสั่งนี้ พิมพ์ /help เพื่อดูคำสั่งทั้งหมด";
      }
  }
  
  if (response) {
    sendTelegramDirect(chatId, response);
  }
}

function sendTelegramDirect(chatId, message) {
  const url = `https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage`;
  const payload = {
    'chat_id': chatId,
    'text': message,
    'parse_mode': 'HTML'
  };
  
  const options = {
    'method': 'post',
    'contentType': 'application/json',
    'payload': JSON.stringify(payload),
    'muteHttpExceptions': true
  };
  
  try {
    UrlFetchApp.fetch(url, options);
  } catch (e) {
    console.error('Failed to send direct Telegram message:', e);
  }
}

function getTelegramStatusSummary() {
  const queue = getWorkQueue();
  let waitUpload = 0, waitExtract = 0, waitTranslate = 0, waitTypeset = 0, waitPublish = 0, waitPost = 0;
  
  const isDone = (s) => s === 'เสร็จแล้ว' || s === 'Skipped' || s === 'ข้าม' || String(s).toLowerCase() === 'skip';
  queue.forEach(q => {
    if (isDone(q.poststatus)) return;

    if (!isDone(q.uploadstatus)) waitUpload++;
    else if (!isDone(q.extractstatus)) waitExtract++;
    else if (!isDone(q.translatestatus)) waitTranslate++;
    else if (!isDone(q.typesetstatus)) waitTypeset++;
    else if (!isDone(q.publishstatus)) waitPublish++;
    else waitPost++;
  });
  
  return "<b>📊 สรุปงานค้างแยกตามขั้นตอน</b>\n\n" +
         `🔼 รออัป Raw: ${waitUpload}\n` +
         `📝 รอดึงคำ: ${waitExtract}\n` +
         `🌐 รอแปล: ${waitTranslate}\n` +
         `✍️ รอลงคำ: ${waitTypeset}\n` +
         `📤 รอ Publish: ${waitPublish}\n` +
         `✉️ รอโพสต์: ${waitPost}\n\n` +
         "พิมพ์ <code>/waiting [ขั้นตอน]</code> เพื่อดูรายละเอียด";
}

function getTelegramWaitingList(step) {
  if (!step) return "กรุณาระบุขั้นตอน เช่น <code>/waiting translate</code>\n(raw, extract, translate, typeset, publish, post)";
  
  const queue = getWorkQueue();
  const mangaList = getMangaList();
  const stepMap = {
    'upload': 'uploadstatus',
    'raw': 'uploadstatus',
    'extract': 'extractstatus',
    'translate': 'translatestatus',
    'typeset': 'typesetstatus',
    'publish': 'publishstatus',
    'post': 'poststatus'
  };
  
  const field = stepMap[step.toLowerCase()];
  if (!field) return "ไม่รู้จักขั้นตอนที่ระบุ กรุณาใช้: raw, extract, translate, typeset, publish, post";
  
  const list = queue.filter(q => q[field] !== 'เสร็จแล้ว' && q[field] !== 'ข้าม');
  
  if (list.length === 0) return `✅ ไม่มีงานค้างในขั้นตอน <b>${step}</b>`;
  
  let msg = `<b>📋 รายการงานค้าง [${step.toUpperCase()}]</b>\n\n`;
  list.slice(0, 25).forEach((q, i) => {
    const manga = mangaList.find(m => m.mangaid.toString() === q.mangaid.toString());
    const name = manga ? manga.manganame : 'มังงะไม่ทราบชื่อ';
    msg += `${i+1}. ${name} ตอนที่ ${q.chapter} (สถานะ: ${q[field]})\n`;
  });
  
  if (list.length > 25) msg += `\n<i>... และอื่นๆ อีก ${list.length - 25} รายการ</i>`;
  
  return msg;
}

function getTelegramReadyList(targetStep) {
  const queue = getWorkQueue();
  const mangaList = getMangaList();
  
  let list = [];
  let stepTitle = "";
  
  if (targetStep === 'publish') {
    stepTitle = "ลงคำเสร็จ -> รอ Publish";
    list = queue.filter(q => q.typesetstatus === 'เสร็จแล้ว' && q.publishstatus !== 'เสร็จแล้ว' && q.publishstatus !== 'ข้าม');
  } else if (targetStep === 'typeset') {
    stepTitle = "แปลเสร็จ -> รอลงคำ";
    list = queue.filter(q => q.translatestatus === 'เสร็จแล้ว' && q.typesetstatus !== 'เสร็จแล้ว' && q.typesetstatus !== 'ข้าม');
  } else if (targetStep === 'translate') {
    stepTitle = "ดึงคำเสร็จ/ข้าม -> รอแปล";
    list = queue.filter(q => (q.extractstatus === 'เสร็จแล้ว' || q.extractstatus === 'Skipped' || q.extractstatus === 'ข้าม' || String(q.extractstatus).toLowerCase() === 'skip') && q.translatestatus !== 'เสร็จแล้ว' && q.translatestatus !== 'ข้าม' && String(q.translatestatus).toLowerCase() !== 'skip');
  }
  
  if (list.length === 0) return `✅ ไม่มีงานที่ <b>${stepTitle}</b>`;
  
  let msg = `<b>🚀 ${stepTitle} (${list.length} ตอน)</b>\n\n`;
  list.slice(0, 25).forEach((q, i) => {
    const manga = mangaList.find(m => m.mangaid.toString() === q.mangaid.toString());
    const name = manga ? manga.manganame : 'มังงะไม่ทราบชื่อ';
    msg += `${i+1}. ${name} ตอนที่ ${q.chapter}\n`;
  });
  
  if (list.length > 25) msg += `\n<i>... และอื่นๆ อีก ${list.length - 25} รายการ</i>`;
  
  return msg;
}

function setTelegramWebhook() {
  const url = `https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/setWebhook?url=${ScriptApp.getService().getUrl()}`;
  const response = UrlFetchApp.fetch(url);
  Logger.log(response.getContentText());
  return response.getContentText();
}

function sendLineNotification(message) {
  const token = getSecretProperty('LINE_CHANNEL_ACCESS_TOKEN', LINE_CHANNEL_ACCESS_TOKEN);
  const groupId = getSecretProperty('LINE_GROUP_ID', LINE_GROUP_ID);
  if (!token || !groupId) {
    Logger.log('LINE notification skipped: missing LINE_CHANNEL_ACCESS_TOKEN or LINE_GROUP_ID');
    return false;
  }
  const plainText = String(message || '').replace(/<[^>]*>/g, '').slice(0, 5000);
  if (!plainText) return false;
  try {
    const response = UrlFetchApp.fetch('https://api.line.me/v2/bot/message/push', {
      method: 'post',
      contentType: 'application/json',
      headers: {
        Authorization: 'Bearer ' + token
      },
      payload: JSON.stringify({
        to: groupId,
        messages: [{ type: 'text', text: plainText }]
      }),
      muteHttpExceptions: true
    });
    const code = response.getResponseCode();
    if (code >= 300) {
      Logger.log('LINE push failed: HTTP ' + code + ' ' + response.getContentText());
      return false;
    }
    return true;
  } catch (err) {
    Logger.log('LINE push error: ' + err);
    return false;
  }
}

function replyLineMessage(replyToken, message) {
  const token = getSecretProperty('LINE_CHANNEL_ACCESS_TOKEN', LINE_CHANNEL_ACCESS_TOKEN);
  if (!token || !replyToken) return false;
  const plainText = String(message || '').replace(/<[^>]*>/g, '').slice(0, 5000);
  if (!plainText) return false;
  try {
    const response = UrlFetchApp.fetch('https://api.line.me/v2/bot/message/reply', {
      method: 'post',
      contentType: 'application/json',
      headers: {
        Authorization: 'Bearer ' + token
      },
      payload: JSON.stringify({
        replyToken: replyToken,
        messages: [{ type: 'text', text: plainText }]
      }),
      muteHttpExceptions: true
    });
    const code = response.getResponseCode();
    if (code >= 300) {
      Logger.log('LINE reply failed: HTTP ' + code + ' ' + response.getContentText());
      return false;
    }
    return true;
  } catch (err) {
    Logger.log('LINE reply error: ' + err);
    return false;
  }
}

function getLineUrgentStepMessage(mode) {
  const isDone = function(s) {
    return ['เสร็จแล้ว', 'skipped', 'ข้าม', 'skip'].indexOf(String(s || '').trim().toLowerCase()) !== -1;
  };
  const mangaList = getMangaList();
  const urgentMap = {};
  (Array.isArray(mangaList) ? mangaList : []).forEach(function(m) {
    if (m && (m.isurgent === true || String(m.isurgent).toLowerCase() === 'true' || m.isurgent === 1 || String(m.isurgent) === '1')) {
      urgentMap[String(m.mangaid)] = m;
    }
  });
  const queue = getWorkQueue();
  const items = [];
  if (mode === 'trans') {
    (Array.isArray(queue) ? queue : []).forEach(function(q) {
      if (q && urgentMap[String(q.mangaid)] && !isDone(q.poststatus) && !isDone(q.translatestatus)) {
        items.push(q);
      }
    });
    if (items.length === 0) return '✅ ไม่มีงานด่วนที่ค้างแปลครับ';
  } else if (mode === 'tl') {
    const ready = [];
    const waiting = [];
    (Array.isArray(queue) ? queue : []).forEach(function(q) {
      if (q && urgentMap[String(q.mangaid)] && !isDone(q.poststatus) && !isDone(q.typesetstatus)) {
        if (isDone(q.translatestatus)) {
          ready.push(q);
        } else {
          waiting.push(q);
        }
      }
    });
    ready.forEach(function(q) { items.push(q); });
    waiting.forEach(function(q) { items.push(q); });
    if (items.length === 0) return '✅ ไม่มีงานด่วนที่ค้างลงคำครับ';
    var readyCount = ready.length;
  } else {
    return '';
  }

  const header = mode === 'trans'
    ? ('🔥 งานด่วนค้างแปล (' + items.length + ' ตอน)\n\n')
    : ('🔥 งานด่วนค้างลงคำ (' + items.length + ' ตอน | พร้อมลงคำ ' + readyCount + ' ตอน)\n\n');

  const lines = items.map(function(q, i) {
    const m = urgentMap[String(q.mangaid)];
    const mangaName = String(m.manganame || q.manganame || ('Manga #' + q.mangaid)).trim();
    const translator = String(q.translatorname || '').trim() || String(m.lockedtranslator || '').trim() || 'เร';
    if (mode === 'trans') {
      return (i + 1) + '. ' + mangaName + ' ตอนที่ ' + q.chapter + '\n   • สถานะ: ' + (q.translatestatus || 'รอเริ่ม') + ' | นักแปล: ' + translator;
    }
    const isReady = isDone(q.translatestatus);
    const typesetStatus = String(q.typesetstatus || '').trim() || 'รอเริ่ม';
    const typesetter = String(q.typesettername || '').trim() || String(m.lockedtypesetter || '').trim() || 'Tilly';
    const readyTag = isReady ? '✅ พร้อมลงคำ' : ('⏳ รอแปล: ' + (q.translatestatus || 'รอเริ่ม'));
    return (i + 1) + '. ' + mangaName + ' ตอนที่ ' + q.chapter + '\n   • สถานะลงคำ: ' + typesetStatus + ' (' + readyTag + ') | นักลงคำที่จองไว้: ' + typesetter;
  });

  const maxLen = 4750;
  let text = header;
  for (let i = 0; i < lines.length; i++) {
    const line = (i > 0 ? '\n' : '') + lines[i];
    const remainingAfter = lines.length - i - 1;
    const footerReserve = remainingAfter > 0 ? ('\n...และอีก ' + remainingAfter + ' ตอน').length : 0;
    if (text.length + line.length + footerReserve > maxLen) {
      const remaining = lines.length - i;
      text += '\n...และอีก ' + remaining + ' ตอน';
      break;
    }
    text += line;
  }
  return text.length > maxLen ? text.slice(0, maxLen) : text;
}

function getLineAskMangaMessage(query) {
  const qTrim = String(query || '').trim();
  if (!qTrim) {
    return 'วิธีใช้: /ask <ชื่อเรื่องสั้นๆ>\nเช่น /ask ข้าคือจอมวายร้าย';
  }
  const normalize = function(s) {
    return String(s || '').toLowerCase().replace(/\s+/g, ' ').trim();
  };
  const compact = function(s) {
    return String(s || '').toLowerCase().replace(/\s+/g, '');
  };
  const qNorm = normalize(qTrim);
  const qComp = compact(qTrim);

  const mangaList = getMangaList();
  const exactMatches = [];
  const startsMatches = [];
  const subMatches = [];

  (Array.isArray(mangaList) ? mangaList : []).forEach(function(m) {
    if (!m) return;
    const fields = [m.manganame, m.alternativename, m.engname, m.thainame];
    let bestTier = 0;
    for (let i = 0; i < fields.length; i++) {
      const val = fields[i];
      if (!val) continue;
      const fNorm = normalize(val);
      const fComp = compact(val);
      if (!fNorm && !fComp) continue;
      if (fNorm === qNorm || fComp === qComp) {
        bestTier = 1;
        break;
      }
      if ((qNorm && fNorm.indexOf(qNorm) === 0) || (qComp && fComp.indexOf(qComp) === 0)) {
        if (bestTier === 0 || bestTier > 2) bestTier = 2;
      } else if ((qNorm && fNorm.indexOf(qNorm) !== -1) || (qComp && fComp.indexOf(qComp) !== -1)) {
        if (bestTier === 0) bestTier = 3;
      }
    }
    if (bestTier === 1) exactMatches.push(m);
    else if (bestTier === 2) startsMatches.push(m);
    else if (bestTier === 3) subMatches.push(m);
  });

  const matches = exactMatches.length > 0
    ? exactMatches
    : (startsMatches.length > 0 ? startsMatches : subMatches);

  if (matches.length === 0) {
    return '❌ ไม่พบเรื่องที่ตรงกับ "' + qTrim + '" ครับ';
  }
  if (matches.length > 1) {
    const shown = matches.slice(0, 10).map(function(m, i) {
      return (i + 1) + '. ' + String(m.manganame || ('Manga #' + m.mangaid)).trim();
    }).join('\n');
    const extra = matches.length > 10 ? ('\n...และอีก ' + (matches.length - 10) + ' เรื่อง') : '';
    return '🔎 พบหลายเรื่องที่ตรงกับ "' + qTrim + '" (' + matches.length + ' เรื่อง)\n' + shown + extra + '\n\nกรุณาพิมพ์ชื่อให้เจาะจงขึ้นครับ';
  }

  const manga = matches[0];
  const mangaName = String(manga.manganame || ('Manga #' + manga.mangaid)).trim();
  const isUrgent = manga.isurgent === true || String(manga.isurgent).toLowerCase() === 'true' || manga.isurgent === 1 || String(manga.isurgent) === '1';

  const queue = getWorkQueue();
  const rows = (Array.isArray(queue) ? queue : []).filter(function(q) {
    return q && String(q.mangaid) === String(manga.mangaid);
  });
  if (rows.length === 0) {
    return '📖 ' + mangaName + '\nยังไม่มีรายการตอนในคิวงานครับ';
  }

  const isDone = function(s) {
    return ['เสร็จแล้ว', 'skipped', 'ข้าม', 'skip'].indexOf(String(s || '').trim().toLowerCase()) !== -1;
  };
  const parseChapterNum = function(val) {
    const num = parseFloat(String(val || '').replace(/[^\d.]/g, ''));
    return isNaN(num) ? NaN : num;
  };

  rows.sort(function(a, b) {
    const numA = parseChapterNum(a.chapter);
    const numB = parseChapterNum(b.chapter);
    const aValid = !isNaN(numA);
    const bValid = !isNaN(numB);
    if (aValid && bValid && numA !== numB) return numA - numB;
    if (aValid !== bValid) return aValid ? -1 : 1;
    return String(a.chapter || '').localeCompare(String(b.chapter || ''));
  });

  const doneRows = [];
  const pendingRows = [];
  rows.forEach(function(q) {
    if (isDone(q.poststatus)) doneRows.push(q);
    else pendingRows.push(q);
  });

  const intSet = {};
  const doneInts = [];
  const otherSet = {};
  const doneOthers = [];
  doneRows.forEach(function(q) {
    const rawStr = String(q.chapter || '').trim();
    const num = parseChapterNum(rawStr);
    if (!isNaN(num) && Math.floor(num) === num && /^\d+$/.test(rawStr)) {
      if (!intSet[num]) {
        intSet[num] = true;
        doneInts.push(num);
      }
    } else if (rawStr && !otherSet[rawStr]) {
      otherSet[rawStr] = true;
      doneOthers.push(rawStr);
    }
  });
  doneInts.sort(function(a, b) { return a - b; });

  const doneParts = [];
  if (doneInts.length > 0) {
    let rangeStart = doneInts[0];
    let rangeEnd = doneInts[0];
    for (let i = 1; i < doneInts.length; i++) {
      if (doneInts[i] === rangeEnd + 1) {
        rangeEnd = doneInts[i];
      } else {
        doneParts.push(rangeStart === rangeEnd ? String(rangeStart) : (rangeStart + '-' + rangeEnd));
        rangeStart = doneInts[i];
        rangeEnd = doneInts[i];
      }
    }
    doneParts.push(rangeStart === rangeEnd ? String(rangeStart) : (rangeStart + '-' + rangeEnd));
  }
  doneOthers.forEach(function(label) { doneParts.push(label); });

  const headerLines = [
    '📖 ' + mangaName + (isUrgent ? ' 🔥 ด่วน' : ''),
    doneParts.length > 0
      ? ('✅ ตอนที่ ' + doneParts.join(', ') + ' เสร็จแล้ว')
      : '⏳ ยังไม่มีตอนที่โพสต์เสร็จในคิว'
  ];

  if (pendingRows.length === 0) {
    headerLines.push('🎉 ทุกตอนในคิวเสร็จสมบูรณ์แล้วครับ');
    return headerLines.join('\n');
  }

  const header = headerLines.join('\n') + '\n';
  const defaultTranslator = String(manga.lockedtranslator || '').trim() || 'เร';
  const defaultTypesetter = String(manga.lockedtypesetter || '').trim() || 'Tilly';

  const getCurrentStep = function(q) {
    if (!isDone(q.uploadstatus)) return 'อัป Raw (' + (q.uploadstatus || 'รอเริ่ม') + ')';
    if (!isDone(q.extractstatus)) return 'ดึงคำ (' + (q.extractstatus || 'รอเริ่ม') + ')';
    if (!isDone(q.ocrstatus)) return 'OCR (' + (q.ocrstatus || 'รอเริ่ม') + ')';
    if (!isDone(q.translatestatus)) return 'แปล (' + (q.translatestatus || 'รอเริ่ม') + ')';
    if (!isDone(q.psdstatus)) return 'ทำ PSD (' + (q.psdstatus || 'รอเริ่ม') + ')';
    if (!isDone(q.typesetstatus)) return 'ลงคำ (' + (q.typesetstatus || 'รอเริ่ม') + ')';
    if (!isDone(q.publishstatus)) return 'อัปเว็บ/Publish (' + (q.publishstatus || 'รอเริ่ม') + ')';
    if (!isDone(q.poststatus)) return 'โพสต์ (' + (q.poststatus || 'รอเริ่ม') + ')';
    return 'เสร็จแล้ว';
  };

  const pendingLines = pendingRows.map(function(q) {
    const chLabel = String(q.chapter || '').trim();
    const translator = String(q.translatorname || '').trim() || defaultTranslator;
    const typesetter = String(q.typesettername || '').trim() || defaultTypesetter;
    return '• ตอนที่ ' + chLabel + ' | ผู้แปล: ' + translator + ' | ผู้ลงคำ: ' + typesetter + ' | ขั้นตอนปัจจุบัน: ' + getCurrentStep(q);
  });

  const maxLen = 4750;
  let text = header;
  for (let i = 0; i < pendingLines.length; i++) {
    const line = (i > 0 ? '\n' : '') + pendingLines[i];
    const remainingAfter = pendingLines.length - i - 1;
    const footerReserve = remainingAfter > 0 ? ('\n...และอีก ' + remainingAfter + ' ตอน').length : 0;
    if (text.length + line.length + footerReserve > maxLen) {
      const remaining = pendingLines.length - i;
      text += '\n...และอีก ' + remaining + ' ตอน';
      break;
    }
    text += line;
  }
  return text.length > maxLen ? text.slice(0, maxLen) : text;
}

function getLineUrgentByPersonMessage(role, nameQuery) {
  const qTrim = String(nameQuery || '').trim();
  if (role === 'tl') {
    if (!qTrim) return 'วิธีใช้: /tl <ชื่อนักแปล>\nเช่น /tl pratchaya';
  } else if (role === 'cl') {
    if (!qTrim) return 'วิธีใช้: /cl <ชื่อนักลงคำ>\nเช่น /cl tilly';
  } else {
    return '';
  }

  const normalize = function(s) {
    return String(s || '').toLowerCase().replace(/\s+/g, ' ').trim();
  };
  const compact = function(s) {
    return String(s || '').toLowerCase().replace(/\s+/g, '');
  };
  const isDone = function(s) {
    return ['เสร็จแล้ว', 'skipped', 'ข้าม', 'skip'].indexOf(String(s || '').trim().toLowerCase()) !== -1;
  };
  const qNorm = normalize(qTrim);
  const qComp = compact(qTrim);

  const mangaList = getMangaList();
  const urgentMap = {};
  (Array.isArray(mangaList) ? mangaList : []).forEach(function(m) {
    if (m && (m.isurgent === true || String(m.isurgent).toLowerCase() === 'true' || m.isurgent === 1 || String(m.isurgent) === '1')) {
      urgentMap[String(m.mangaid)] = m;
    }
  });

  const queue = getWorkQueue();
  const items = [];
  let readyCount = 0;

  if (role === 'tl') {
    (Array.isArray(queue) ? queue : []).forEach(function(q) {
      if (!q) return;
      const m = urgentMap[String(q.mangaid)];
      if (!m || isDone(q.poststatus) || isDone(q.translatestatus)) return;
      const person = String(q.translatorname || '').trim() || String(m.lockedtranslator || '').trim() || 'เร';
      const pNorm = normalize(person);
      const pComp = compact(person);
      if ((qNorm && pNorm.indexOf(qNorm) !== -1) || (qComp && pComp.indexOf(qComp) !== -1)) {
        items.push({ q: q, m: m, person: person });
      }
    });
    if (items.length === 0) {
      return '✅ ไม่พบงานด่วนค้างแปลของ "' + qTrim + '" ครับ';
    }
  } else {
    const ready = [];
    const waiting = [];
    (Array.isArray(queue) ? queue : []).forEach(function(q) {
      if (!q) return;
      const m = urgentMap[String(q.mangaid)];
      if (!m || isDone(q.poststatus) || isDone(q.typesetstatus)) return;
      const person = String(q.typesettername || '').trim() || String(m.lockedtypesetter || '').trim() || 'Tilly';
      const pNorm = normalize(person);
      const pComp = compact(person);
      if ((qNorm && pNorm.indexOf(qNorm) !== -1) || (qComp && pComp.indexOf(qComp) !== -1)) {
        if (isDone(q.translatestatus)) {
          ready.push({ q: q, m: m, person: person, isReady: true });
        } else {
          waiting.push({ q: q, m: m, person: person, isReady: false });
        }
      }
    });
    readyCount = ready.length;
    ready.forEach(function(it) { items.push(it); });
    waiting.forEach(function(it) { items.push(it); });
    if (items.length === 0) {
      return '✅ ไม่พบงานด่วนค้างลงคำของ "' + qTrim + '" ครับ';
    }
  }

  const header = role === 'tl'
    ? ('🔥 งานด่วนค้างแปลของ ' + qTrim + ' (' + items.length + ' ตอน)\n\n')
    : ('🔥 งานด่วนค้างลงคำของ ' + qTrim + ' (' + items.length + ' ตอน | พร้อมลงคำ ' + readyCount + ' ตอน)\n\n');

  const lines = items.map(function(it, i) {
    const mangaName = String(it.m.manganame || it.q.manganame || ('Manga #' + it.q.mangaid)).trim();
    if (role === 'tl') {
      return (i + 1) + '. ' + mangaName + ' ตอนที่ ' + it.q.chapter + '\n   • สถานะแปล: ' + (it.q.translatestatus || 'รอเริ่ม') + ' | นักแปล: ' + it.person;
    }
    const typesetStatus = String(it.q.typesetstatus || '').trim() || 'รอเริ่ม';
    const readyTag = it.isReady ? '✅ พร้อมลงคำ' : ('⏳ รอแปล: ' + (it.q.translatestatus || 'รอเริ่ม'));
    return (i + 1) + '. ' + mangaName + ' ตอนที่ ' + it.q.chapter + '\n   • สถานะลงคำ: ' + typesetStatus + ' (' + readyTag + ') | นักลงคำ: ' + it.person;
  });

  const maxLen = 4750;
  let text = header;
  for (let i = 0; i < lines.length; i++) {
    const line = (i > 0 ? '\n' : '') + lines[i];
    const remainingAfter = lines.length - i - 1;
    const footerReserve = remainingAfter > 0 ? ('\n...และอีก ' + remainingAfter + ' ตอน').length : 0;
    if (text.length + line.length + footerReserve > maxLen) {
      const remaining = lines.length - i;
      text += '\n...และอีก ' + remaining + ' ตอน';
      break;
    }
    text += line;
  }
  return text.length > maxLen ? text.slice(0, maxLen) : text;
}

function handleLineWebhookEvents(events) {
  if (!Array.isArray(events)) return;
  const props = PropertiesService.getScriptProperties();
  events.forEach(function(ev) {
    const gid = ev && ev.source && ev.source.groupId ? String(ev.source.groupId).trim() : '';
    if (gid) {
      props.setProperty('LINE_LAST_SEEN_GROUP_ID', gid);
      Logger.log('LINE_GROUP_ID: ' + gid);
    }
    if (ev && ev.type === 'message' && ev.message && ev.message.type === 'text' && ev.replyToken) {
      const rawText = String(ev.message.text || '').trim();
      const wsIdx = rawText.search(/\s/);
      const firstToken = wsIdx === -1 ? rawText : rawText.slice(0, wsIdx);
      const argText = wsIdx === -1 ? '' : rawText.slice(wsIdx).trim();
      const cmd = firstToken.split('@')[0].toLowerCase();
      if (cmd === '/groupid' || cmd === '/id') {
        const replyText = gid ? ('LINE_GROUP_ID: ' + gid) : 'ไม่พบ Group ID (กรุณาส่งคำสั่งนี้ในแชทกลุ่ม)';
        replyLineMessage(ev.replyToken, replyText);
      } else if (cmd === '/urgent-trans') {
        replyLineMessage(ev.replyToken, getLineUrgentStepMessage('trans'));
      } else if (cmd === '/urgent-tl') {
        replyLineMessage(ev.replyToken, getLineUrgentStepMessage('tl'));
      } else if (cmd === '/ask') {
        replyLineMessage(ev.replyToken, getLineAskMangaMessage(argText));
      } else if (cmd === '/tl') {
        replyLineMessage(ev.replyToken, getLineUrgentByPersonMessage('tl', argText));
      } else if (cmd === '/cl') {
        replyLineMessage(ev.replyToken, getLineUrgentByPersonMessage('cl', argText));
      }
    }
  });
}

// ==========================================
// RAW TRACKER & WEBSCRAPING MODULE
// ==========================================

/**
 * สกัด Comic ID หรือ Series Identifier จาก URL เพื่อการแมปที่แม่นยำ 100%
 */
function extractComicIdFromUrl(url) {
  if (!url || typeof url !== 'string') return '';
  const clean = url.trim();
  // Tencent Comic: /id/655278 or ?id=655278
  let m = clean.match(/ac\.qq\.com\/Comic(?:View)?\/(?:comicInfo|index)\/id\/(\d+)/i);
  if (m) return m[1];
  m = clean.match(/[?&]id=(\d+)/i);
  if (m) return m[1];
  // KuaiKan: /topic/12345 or /comics/12345
  m = clean.match(/kuaikanmanhua\.com\/(?:web\/)?(?:topic|comics)\/(\d+)/i);
  if (m) return m[1];
  // ThunderScans: /comics/12345 or /series/xyz
  m = clean.match(/thunderscans\.com\/(?:comics|series)\/([^\/?#]+)/i);
  if (m) return m[1].toLowerCase();
  // Asura Scans: /comics/<slug>
  m = clean.match(/asurascans\.com\/comics\/([^\/?#]+)/i);
  if (m) return m[1].toLowerCase();
  // Generic numeric ID at end of path
  m = clean.match(/\/(\d+)(?:\/|\.html)?$/);
  if (m) return m[1];
  return '';
}

/**
 * ทำความสะอาดชื่อเรื่องเพื่อการจับคู่ที่แม่นยำ (ตัดวรรค, สัญลักษณ์, วงเล็บ, ตัวพิมพ์เล็ก)
 */
function normalizeMangaTitle(title) {
  if (!title || typeof title !== 'string') return '';
  let t = title.split('|')[0].trim();
  // If title contains Thai characters and has a trailing English subtitle without '|', strip trailing English words
  if (/[\u0E00-\u0E7F]/.test(t)) {
    t = t.replace(/\s+[A-Za-z][A-Za-z0-9\s:'’,-]{3,}$/g, '').trim();
  }
  t = t.toLowerCase().replace(/[\s\-_–—~:：!！?？,，.。'"“”‘’()[\]{}【】★🔥]/g, '');

  // Cross-Platform & Spelling Aliases Normalization
  if (t.includes('กงล้อ') && t.includes('โชคชะตา')) return 'เจ้าแห่งกงล้อโชคชะตา';
  if (t.includes('จอมมารแสนดี') || t.includes('ผู้ชายแสนดี') || t.includes('thedisciplewantstokillme')) return 'จอมมารแสนดี';
  if (t.includes('กบฏแห่งตระกูลขุนนางทรราช')) return 'กบฏแห่งตระกูลขุนนางทรราช';
  if (t.includes('มหาปรจารย์') || t.includes('มหาปรมาจารย์')) return 'มหาปรมาจารย์ระดับเทพแห่งนคร';
  if (t.includes('พลิกอักษรเปลี่ยนสกิล')) return 'พลิกอักษรเปลี่ยนสกิลบงการโลกจนยับเยิน';
  if (t.includes('สกิลไร้คูลดาวน์') && t.includes('ภัยพิบัติอันเดด')) return 'สกิลไร้คูลดาวน์งั้นข้าขอจุติเป็นภัยพิบัติอันเดด';
  if (t.includes('ผนึกสวรรค์')) return 'ผนึกสวรรค์สยบมารสะท้านเทพ';
  if (t.includes('zombie') || t.includes('ซอมบี้')) return 'mrzombie';

  return t;
}

/**
 * สร้าง Index สำคัญสำหรับการแมปมังงะข้ามตาราง (MangaID, ComicID, CleanURL, Normalized Titles)
 */
function buildMangaLookupIndexes(mangaList) {
  const byId = {};
  const byComicId = {};
  const byCleanUrl = {};
  const byName = {};
  const byOrigName = {};

  (mangaList || []).forEach(m => {
    if (m.mangaid !== undefined && m.mangaid !== null) {
      byId[String(m.mangaid).trim()] = m;
    }
    if (m.originalurl) {
      const cid = extractComicIdFromUrl(m.originalurl);
      if (cid) byComicId[cid] = m;
      const cleanUrl = String(m.originalurl).trim().toLowerCase().replace(/\/+$/, '');
      if (cleanUrl) byCleanUrl[cleanUrl] = m;
    }
    if (m.manganame) {
      const norm = normalizeMangaTitle(m.manganame);
      if (norm) byName[norm] = m;
    }
    if (m.originalname) {
      const normOrig = normalizeMangaTitle(m.originalname);
      if (normOrig) byOrigName[normOrig] = m;
    }
  });

  return { byId, byComicId, byCleanUrl, byName, byOrigName };
}

/**
 * ค้นหาข้อมูลมังงะใน Mangas ที่ตรงกับ Tracker อย่างแม่นยำและทนทาน (Robust Matching):
 * 1. แมปด้วย MangaID ก่อน
 * 2. แมปด้วย Comic ID จาก URL
 * 3. แมปด้วย Cleaned URL
 * 4. แมปด้วย Normalized MangaName หรือ OriginalName
 * 5. แมปด้วย TrackerID suffix (เช่น TRK..._14 -> MangaID 14)
 */
function matchTrackerToManga(trackerObj, indexes) {
  if (!trackerObj || !indexes) return null;
  const { byId, byComicId, byCleanUrl, byName, byOrigName } = indexes;

  // 1. Direct Manga ID
  const mId = String(trackerObj.mangaid || '').trim();
  if (mId && byId[mId]) return byId[mId];

  // 2. Comic ID from URL
  const trkUrl = String(trackerObj.url || '').trim();
  if (trkUrl) {
    const trkCid = extractComicIdFromUrl(trkUrl);
    if (trkCid && byComicId[trkCid]) return byComicId[trkCid];

    // 3. Cleaned URL
    const cleanUrl = trkUrl.toLowerCase().replace(/\/+$/, '');
    if (cleanUrl && byCleanUrl[cleanUrl]) return byCleanUrl[cleanUrl];
  }

  // 4. Normalized MangaName / OriginalName
  const trkName = String(trackerObj.manganame || '').trim();
  if (trkName) {
    const norm = normalizeMangaTitle(trkName);
    if (norm && byName[norm]) return byName[norm];
    if (norm && byOrigName[norm]) return byOrigName[norm];
  }

  // 5. TrackerID suffix (e.g. TRK1793803625002_14 -> 14)
  const trkId = String(trackerObj.trackerid || '').trim();
  const trkSuffixMatch = trkId.match(/_(\d+)$/);
  if (trkSuffixMatch && byId[trkSuffixMatch[1]]) {
    return byId[trkSuffixMatch[1]];
  }

  return null;
}

/**
 * ดึงเลขตอนสูงสุดของแต่ละเรื่องจากตาราง WorkQueue (ทั้งตอนที่ทำเสร็จแล้ว และตอนสูงสุดในคิวงาน)
 */
function getMaxWorkQueueChapterMap() {
  const map = {};
  try {
    const sheet = getSheet(QUEUE_SHEET_NAME);
    const data = sheet.getDataRange().getValues();
    if (data.length <= 1) return map;
    const headers = data[0].map(h => h.toString().toLowerCase().trim());
    const mIdCol = headers.indexOf('mangaid');
    const chapCol = headers.indexOf('chapter');
    if (mIdCol === -1 || chapCol === -1) return map;

    for (let i = 1; i < data.length; i++) {
      const mid = String(data[i][mIdCol] || '').trim();
      if (!mid) continue;
      const chapRaw = String(data[i][chapCol] || '').trim();
      const match = chapRaw.match(/(\d+(?:\.\d+)?)/);
      if (!match) continue;
      const num = parseFloat(match[1]);
      if (isNaN(num) || !isFinite(num) || num <= 0 || num >= 1900) continue;
      const mainNum = Math.floor(num);
      if (!map[mid] || mainNum > map[mid]) {
        map[mid] = mainNum;
      }
    }
  } catch (err) {
    console.warn('getMaxWorkQueueChapterMap Error:', err);
  }
  return map;
}

/**
 * คำนวณเลขตอนล่าสุดในระบบ (Authoritative System Chapter) จากหลายแหล่งข้อมูล (Multi-Source Fallback):
 * 1. เลขตอนจาก Mangas.lastchapter (ตัด NaN, สกัดเฉพาะตัวเลข)
 * 2. เลขตอนสูงสุดจาก WorkQueue (ถ้ามีค่าสูงกว่า ให้ใช้คิวงานเสมอ เช่น ทำถึง 275)
 * 3. เลขตอนจาก RawTracker.currentchapter
 * คืนค่า: { chapterNum: number, chapterStr: string, shouldUpdateManga: boolean, shouldUpdateTracker: boolean }
 */
function resolveSystemChapter(manga, trackerObj, queueMap) {
  let mangaChap = 0;
  let mangaRawIsInvalid = false;
  if (manga && manga.lastchapter !== undefined && manga.lastchapter !== null) {
    const rawStr = String(manga.lastchapter).trim();
    if (rawStr.toLowerCase() === 'nan' || rawStr === '-' || rawStr === 'null' || rawStr === 'undefined' || rawStr === '') {
      mangaRawIsInvalid = true;
      mangaChap = 0;
    } else {
      const mMatch = rawStr.match(/(\d+(?:\.\d+)?)/);
      mangaChap = mMatch ? parseFloat(mMatch[1]) : (parseFloat(rawStr) || 0);
      if (isNaN(mangaChap) || !isFinite(mangaChap) || mangaChap < 0 || mangaChap >= 1900) {
        mangaChap = 0;
        mangaRawIsInvalid = true;
      }
    }
  }

  let queueChap = 0;
  const mId = manga ? String(manga.mangaid).trim() : (trackerObj ? String(trackerObj.mangaid || '').trim() : '');
  if (mId && queueMap && queueMap[mId]) {
    queueChap = queueMap[mId];
  }

  let trkChap = 0;
  let trkRawIsInvalid = false;
  if (trackerObj && (trackerObj.currentchapter !== undefined || trackerObj.currentChapter !== undefined)) {
    const rawTrk = String(trackerObj.currentchapter !== undefined ? trackerObj.currentchapter : trackerObj.currentChapter).trim();
    if (rawTrk.toLowerCase() === 'nan' || rawTrk === '-' || rawTrk === 'null' || rawTrk === 'undefined' || rawTrk === '') {
      trkRawIsInvalid = true;
      trkChap = 0;
    } else {
      const cMatch = rawTrk.match(/(\d+(?:\.\d+)?)/);
      trkChap = cMatch ? parseFloat(cMatch[1]) : (parseFloat(rawTrk) || 0);
      if (isNaN(trkChap) || !isFinite(trkChap) || trkChap < 0 || trkChap >= 1900) {
        trkChap = 0;
        trkRawIsInvalid = true;
      }
    }
  }

  const authoritativeNum = Math.max(mangaChap || 0, queueChap || 0);
  const resolvedNum = authoritativeNum > 0 ? authoritativeNum : (trkChap || 0);
  const resolvedStr = resolvedNum > 0 ? (Number.isInteger(resolvedNum) ? String(resolvedNum) : String(Math.round(resolvedNum * 100) / 100)) : '0';

  const shouldUpdateManga = Boolean(manga && (mangaRawIsInvalid || mangaChap < resolvedNum));
  const shouldUpdateTracker = Boolean(trackerObj && (trkRawIsInvalid || trkChap !== resolvedNum));

  return {
    chapterNum: resolvedNum,
    chapterStr: resolvedStr,
    shouldUpdateManga: shouldUpdateManga,
    shouldUpdateTracker: shouldUpdateTracker,
    mangaChap: mangaChap,
    queueChap: queueChap,
    trkChap: trkChap
  };
}

function isMangaDroppedStatus_(status) {
  const s = String(status || '').trim().toLowerCase();
  return s === 'drop' || s === 'dropped' || s === 'เลิกทำแล้ว';
}

function isMangaDropped_(manga) {
  if (!manga) return false;
  return isMangaDroppedStatus_(manga.status || manga.Status);
}

function getRawTrackerList() {
  try {
    const sheet = getSheet(RAW_TRACKER_SHEET_NAME);
    const data = sheet.getDataRange().getValues();
    
    // Auto import if empty
    if (data.length <= 1) {
      const imp = importTrackersFromMangaList();
      return Array.isArray(imp) ? imp : (imp.list || []);
    }

    const headers = data[0].map(h => h.toString().toLowerCase().trim());
    const mIdCol = headers.indexOf('mangaid');
    const nameCol = headers.indexOf('manganame');
    const chapCol = headers.indexOf('currentchapter');
    const countCol = headers.indexOf('lastrawcount');
    const statusCol = headers.indexOf('status');
    const updatedCol = headers.indexOf('updatedat');

    const mangaList = getMangaList();
    const indexes = buildMangaLookupIndexes(mangaList);
    const queueMap = getMaxWorkQueueChapterMap();

    // Prepare for auto-healing Mangas sheet if any manga has NaN or outdated lastchapter
    const mangaSheet = getSheet();
    const mangaData = mangaSheet.getDataRange().getValues();
    const mangaHeaders = mangaData[0].map(h => h.toString().toLowerCase().trim());
    const mSheetIdCol = mangaHeaders.indexOf('mangaid');
    const mSheetLastChapCol = mangaHeaders.indexOf('lastchapter');
    const mSheetUpdatedCol = mangaHeaders.indexOf('lastupdated');
    const mangaRowMap = {};
    if (mSheetIdCol !== -1) {
      for (let r = 1; r < mangaData.length; r++) {
        const idStr = String(mangaData[r][mSheetIdCol]).trim();
        if (idStr) mangaRowMap[idStr] = r + 1; // 1-based row index
      }
    }

    let hasMangaChanges = false;
    const now = new Date();

    const results = [];
    for (let i = 1; i < data.length; i++) {
      const row = data[i];
      const obj = {};
      for (let c = 0; c < headers.length; c++) {
        let val = row[c];
        if (val instanceof Date) val = val.toISOString();
        obj[headers[c]] = val;
      }

      // Robust matching: ID -> Comic ID -> URL -> Title -> TrackerID suffix
      const manga = matchTrackerToManga(obj, indexes);

      // กรองมังงะที่ถูกลบออกจากระบบแล้ว (มี ID เดิมแต่ไม่พบใน Mangas) ไม่นำมาแสดงผล
      const rawMId = String(obj.mangaid || '').trim();
      if (!rawMId && !String(obj.trackerid || '').trim() && !String(obj.url || '').trim() && !String(obj.manganame || '').trim()) {
        continue;
      }
      if (rawMId && !manga) {
        continue;
      }
      // ข้ามมังงะที่เลือกโหมด "เลิกทำแล้ว" (Drop) — ถือว่าโปรเจคสิ้นสุดแล้ว
      if (manga && isMangaDropped_(manga)) {
        continue;
      }

      // Auto-populate missing manga info if matched
      if (manga) {
        if (!obj.mangaid || String(obj.mangaid).trim() === '') {
          obj.mangaid = manga.mangaid;
          if (mIdCol !== -1) {
            sheet.getRange(i + 1, mIdCol + 1).setValue(manga.mangaid);
          }
        }
        if (!obj.manganame || String(obj.manganame).trim() === '') {
          obj.manganame = manga.manganame;
          if (nameCol !== -1) {
            sheet.getRange(i + 1, nameCol + 1).setValue(manga.manganame);
          }
        }
      }

      // Multi-Source System Chapter Resolution:
      // Checks Mangas.lastchapter, WorkQueue max chapter, and RawTracker.currentchapter
      const chapRes = resolveSystemChapter(manga, obj, queueMap);
      const currentChap = chapRes.chapterNum;
      const currentChapStr = chapRes.chapterStr;

      obj.currentChapter = currentChapStr;
      obj.currentchapter = currentChapStr;

      // Auto-heal Mangas sheet if lastchapter in Mangas was NaN or lower than WorkQueue
      if (chapRes.shouldUpdateManga && manga && mSheetLastChapCol !== -1) {
        const mRow = mangaRowMap[String(manga.mangaid).trim()];
        if (mRow) {
          mangaSheet.getRange(mRow, mSheetLastChapCol + 1).setValue(currentChapStr);
          if (mSheetUpdatedCol !== -1) mangaSheet.getRange(mRow, mSheetUpdatedCol + 1).setValue(now);
          manga.lastchapter = currentChapStr;
          hasMangaChanges = true;
        }
      }

      // Parse and clean rawCount:
      let rawCount = parseFloat(obj.lastrawcount);
      if (isNaN(rawCount) || !isFinite(rawCount) || rawCount < 0) {
        const rMatch = String(obj.lastrawcount || '').match(/(\d+(?:\.\d+)?)/);
        rawCount = rMatch ? parseFloat(rMatch[1]) : 0;
      }
      if (isNaN(rawCount) || !isFinite(rawCount) || rawCount < 0) rawCount = 0;
      obj.lastrawcount = rawCount > 0 ? rawCount : (obj.lastrawcount === 'NaN' ? 0 : (obj.lastrawcount || 0));

      // Calculate status strictly
      let calculatedStatus = 'เป็นปัจจุบัน';
      if (rawCount > 0 && currentChap > 0) {
        if (rawCount <= currentChap) {
          calculatedStatus = 'เป็นปัจจุบัน';
        } else {
          const diff = Math.round((rawCount - currentChap) * 100) / 100;
          calculatedStatus = 'มีตอนใหม่ (+' + diff + ' ตอน)';
        }
      } else if (rawCount > 0 && currentChap === 0) {
        calculatedStatus = 'มีตอนใหม่ (+' + rawCount + ' ตอน)';
      } else if (!obj.status || String(obj.status).trim() === '' || String(obj.status).toLowerCase().indexOf('nan') !== -1) {
        calculatedStatus = 'เป็นปัจจุบัน';
      } else {
        calculatedStatus = String(obj.status);
      }
      obj.status = calculatedStatus;

      // Auto-heal RawTracker sheet if cell is outdated or has NaN
      const existingCellChap = chapCol !== -1 ? String(row[chapCol] || '').trim() : '';
      const existingCellStatus = statusCol !== -1 ? String(row[statusCol] || '').trim() : '';
      if (chapRes.shouldUpdateTracker || existingCellChap !== currentChapStr || existingCellChap.toLowerCase() === 'nan') {
        if (chapCol !== -1) sheet.getRange(i + 1, chapCol + 1).setValue(currentChapStr);
        if (statusCol !== -1) sheet.getRange(i + 1, statusCol + 1).setValue(calculatedStatus);
        if (updatedCol !== -1) sheet.getRange(i + 1, updatedCol + 1).setValue(now);
      } else if (existingCellStatus !== calculatedStatus && existingCellStatus.indexOf('มีตอนใหม่') !== -1 && calculatedStatus.indexOf('มีตอนใหม่') !== -1) {
        if (statusCol !== -1) sheet.getRange(i + 1, statusCol + 1).setValue(calculatedStatus);
      }

      results.push(obj);
    }

    if (hasMangaChanges) {
      invalidateCache('mangaList');
    }

    return results;
  } catch (err) {
    console.error('getRawTrackerList Error:', err);
    return [];
  }
}

/**
 * สกัดเลขตอนที่เป็นตัวเลขจากข้อความชื่อตอน (เช่น 第783话, 43 背景, Chapter 25)
 * คืนค่าเป็นตัวเลข (float) หรือ null หากไม่มีตัวเลข
 */
function extractChapterNumberFromTitle(title) {
  if (!title || typeof title !== 'string') return null;
  const t = title.trim();
  // 1. 第X话 / 第X集 / 第X回
  const m1 = t.match(/第\s*(\d+(?:\.\d+)?)\s*[话話集回]/);
  if (m1) return parseFloat(m1[1]);

  // 2. Leading number e.g. "43 背景", "1 相遇", "04 苦战"
  const m2 = t.match(/^(?:第)?\s*(\d+(?:\.\d+)?)\b/);
  if (m2) {
    const val = parseFloat(m2[1]);
    if (!(val >= 1900 && val <= 2100)) return val;
  }

  // 3. Chapter / Ch. / Ep. / 话 / ตอนที่
  const m3 = t.match(/(?:Chapter|Ch\.|Ep\.|话|集|回|ตอน(?:ที่)?)\s*(\d+(?:\.\d+)?)/i);
  if (m3) {
    const val = parseFloat(m3[1]);
    if (!(val >= 1900 && val <= 2100)) return val;
  }

  return null;
}

function scrapeRawUrl(url, pattern, scanGroup) {
  if (url && typeof url === 'string' && url.toLowerCase().indexOf('comix.to') !== -1) {
    return scrapeComixTitleUrl(url.trim(), scanGroup);
  }
  if (url && typeof url === 'string' && url.toLowerCase().indexOf('asurascans.com') !== -1) {
    return scrapeAsuraScansTitleUrl_(url.trim());
  }
  if (!url || typeof url !== 'string' || !url.trim().startsWith('http')) {
    return { success: false, error: 'URL ไม่ถูกต้อง' };
  }

  try {
    const cleanUrl = url.trim();
    const options = {
      method: 'get',
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'zh-CN,zh;q=0.9,th;q=0.8,en;q=0.7',
      },
      muteHttpExceptions: true,
      followRedirects: true
    };

    const response = UrlFetchApp.fetch(cleanUrl, options);
    const code = response.getResponseCode();
    if (code !== 200) {
      return { success: false, error: 'HTTP Code: ' + code };
    }

    const html = response.getContentText('UTF-8') || response.getContentText();

    let matchedText = '';
    let chapterCount = 0;

    // 1. If custom regex provided
    if (pattern && pattern.trim()) {
      try {
        const regex = new RegExp(pattern.trim());
        const match = html.match(regex);
        if (match) {
          matchedText = match[0];
          if (match[1]) {
            const num = parseFloat(match[1].replace(/,/g, ''));
            if (!isNaN(num)) {
              chapterCount = num;
            } else {
              const innerNum = match[1].match(/(?:第)?\s*(\d+(?:\.\d+)?)\s*(?:话|集)?/);
              if (innerNum) chapterCount = parseFloat(innerNum[1]);
            }
          }
        }
      } catch (e) {
        console.error('Custom regex error:', e);
      }
    }

    // 2. QQ Comic (ac.qq.com) pattern: 最新话：[第277话 哪个才是真的？]2026.10.30 or [亚索]2026.10.30
    // Matches exact HTML structure: <li><span class="ui-font-fb">最新话：</span><a class="works-ft-new" ...>[第277话 哪个才是真的？]</a><span class="ui-pl10 ui-text-gray6">2026.10.30</span></li>
    if (!matchedText && (cleanUrl.indexOf('ac.qq.com') !== -1 || html.indexOf('最新话') !== -1)) {
      let innerTitle = '';
      let dateStr = '';

      const qqLiMatch = html.match(/<li[^>]*>(?:(?!<\/li>)[\s\S])*?最新话(?:(?!<\/li>)[\s\S])*?<\/li>/i);
      if (qqLiMatch) {
        const rawLi = qqLiMatch[0];
        const titleMatch = rawLi.match(/\[([^\]]+)\]/);
        const dateMatch = rawLi.match(/(\d{4}[.\-/]\d{1,2}[.\-/]\d{1,2})/);
        if (titleMatch) {
          innerTitle = titleMatch[1].trim();
          dateStr = dateMatch ? dateMatch[1].trim() : '';
        }
      } else {
        const rawQqMatch = html.match(/最新话[：:][\s\S]*?\[([^\]]+)\](?:[\s\S]*?(\d{4}[.\-/]\d{1,2}[.\-/]\d{1,2}))?/);
        if (rawQqMatch) {
          innerTitle = rawQqMatch[1].trim();
          dateStr = rawQqMatch[2] ? rawQqMatch[2].trim() : '';
        }
      }

      if (innerTitle) {
        matchedText = '最新话：[' + innerTitle + ']' + (dateStr ? dateStr : '');
        const numFromTitle = extractChapterNumberFromTitle(innerTitle);
        if (numFromTitle !== null && !isNaN(numFromTitle)) {
          chapterCount = numFromTitle;
        }
      }

      // If chapterCount is 0 (or innerTitle had no chapter number), parse Table of Contents from HTML
      const pos = html.indexOf('chapter-page-all');
      let block = '';
      if (pos !== -1) {
        const endOl = html.indexOf('</ol>', pos);
        block = endOl !== -1 ? html.substring(pos, endOl) : html.substring(pos);
      } else {
        const chStart = html.indexOf('id="chapter"');
        if (chStart !== -1) {
          const endDiv = html.indexOf('</div>', chStart);
          block = endDiv !== -1 ? html.substring(chStart, endDiv) : html.substring(chStart);
        }
      }

      const items = [];
      if (block) {
        const cidRegex = /\/ComicView\/index\/id\/\d+\/cid\/(\d+)[^>]*>([\s\S]*?)<\/a>/gi;
        const seenCids = {};
        let m;
        while ((m = cidRegex.exec(block)) !== null) {
          const cid = m[1];
          if (seenCids[cid]) continue;
          seenCids[cid] = true;
          const cleanTxt = m[2].replace(/<[^>]+>/g, '').trim().replace(/\s+/g, ' ');
          if (!cleanTxt || cleanTxt === '开始阅读' || cleanTxt === '日月同错') continue;
          items.push({ cid: cid, title: cleanTxt });
        }
      }

      if (!matchedText && items.length > 0) {
        innerTitle = items[items.length - 1].title;
        matchedText = '最新话：[' + innerTitle + ']';
        const numFromLast = extractChapterNumberFromTitle(innerTitle);
        if (numFromLast !== null && !isNaN(numFromLast)) {
          chapterCount = numFromLast;
        }
      }

      // If chapterCount is still 0, analyze the chapter list
      if (chapterCount === 0 && items.length > 0) {
        let lastNumberedIdx = -1;
        let lastNumberedVal = 0;
        for (let idx = items.length - 1; idx >= 0; idx--) {
          const n = extractChapterNumberFromTitle(items[idx].title);
          if (n !== null && !isNaN(n)) {
            lastNumberedIdx = idx;
            lastNumberedVal = n;
            break;
          }
        }

        if (lastNumberedIdx !== -1) {
          const distance = (items.length - 1) - lastNumberedIdx;
          const isNotice = /公告|停更|休刊|通知|抽奖|活动|感言|调查|上线|定档|请假/.test(innerTitle || items[items.length - 1].title);
          if (isNotice) {
            chapterCount = lastNumberedVal;
          } else {
            chapterCount = lastNumberedVal + distance;
          }
        } else {
          // Entire comic has unnumbered chapters (e.g. 656779)
          const noticePattern = /^(?:预告|序章?|公告|停更|休刊|通知|抽奖|活动|感言|调查|上线|定档|请假)$|^(?:\d{1,2}月\d{1,2}日.*上线)/;
          let storyCount = 0;
          for (let i = 0; i < items.length; i++) {
            if (!noticePattern.test(items[i].title)) {
              storyCount++;
            }
          }
          chapterCount = storyCount > 0 ? storyCount : items.length;
        }
      }
    }

    // 3. EN-THUNDERSCANS (en-thunderscans.com) pattern: New Chapter -> Chapter 73
    // Matches: <span>New Chapter</span> ... <span class="epcur epcurlast">Chapter 73</span>
    if (!matchedText && (cleanUrl.indexOf('thunderscans') !== -1 || html.indexOf('New Chapter') !== -1)) {
      const thunderMatch = html.match(/(?:New\s*Chapter|Latest\s*Chapter)[\s\S]{1,250}?((?:Chapter|Ch\.)\s*(\d+(?:\.\d+)?))/i);
      if (thunderMatch) {
        matchedText = 'New Chapter: ' + thunderMatch[1].trim();
        chapterCount = parseFloat(thunderMatch[2]);
      } else {
        const epcurMatch = html.match(/class="[^"]*epcurlast[^"]*"[^>]*>\s*((?:Chapter|Ch\.)\s*(\d+(?:\.\d+)?))/i);
        if (epcurMatch) {
          matchedText = 'New Chapter: ' + epcurMatch[1].trim();
          chapterCount = parseFloat(epcurMatch[2]);
        }
      }
    }

    // 4. Kuaikanmanhua default pattern: 共366篇正文 (or fallback: 共...个内容) + TOC latest chapter check
    if (!matchedText) {
      const matchKuaikan = html.match(/共\s*(\d+)\s*篇正文/) || html.match(/共\s*(\d+)\s*个内容/);
      if (matchKuaikan) {
        matchedText = matchKuaikan[0];
        chapterCount = parseInt(matchKuaikan[1], 10);
      }
      if (cleanUrl.indexOf('kuaikanmanhua.com') !== -1) {
        const kkRegex = /(\d{5,8}),"([^"]*?)","https:\\u002F\\u002F[^"]*?kkmh\.com\\u002Fimage\\u002F[^"]*?-w750\.jpg"/g;
        const noticeRegex = /^(?:公告|通知|休刊|停更|请假|预告|序章?)$|视频漫剧|漫剧上线|预约开启|特典季|抽奖|活动通知|停更通知|休刊通知|请假条/;
        let latestTocTitle = '';
        let latestTocChapNum = 0;
        let km;
        while ((km = kkRegex.exec(html)) !== null) {
          const kTitle = String(km[2] || '').trim();
          if (!kTitle || /https?:|kkmh\.com|\\u002F|^\d{4}-\d{2}-\d{2}|^\d{2}-\d{2}\s+\d{2}:\d{2}/.test(kTitle)) continue;
          if (noticeRegex.test(kTitle)) continue;
          latestTocTitle = kTitle;
          const kNum = extractChapterNumberFromTitle(kTitle);
          if (kNum !== null && !isNaN(kNum) && kNum > 0 && kNum < 1900) {
            latestTocChapNum = Math.max(latestTocChapNum, Math.floor(kNum));
          }
        }
        if (latestTocChapNum > 0) {
          chapterCount = Math.max(chapterCount, latestTocChapNum);
        }
        if (latestTocTitle) {
          matchedText = matchedText ? (matchedText + ' [' + latestTocTitle + ']') : latestTocTitle;
        }
      }
    }

    // 5. QQ Comic fallback patterns: 第...话 or 更新至...话
    if (!matchedText) {
      const matchQq = html.match(/更新至\s*(\d+)\s*话/) || html.match(/共\s*(\d+)\s*话/);
      if (matchQq) {
        matchedText = matchQq[0];
        chapterCount = parseInt(matchQq[1], 10);
      } else {
        const allMatches = html.match(/第\s*(\d+)\s*话/g);
        if (allMatches && allMatches.length > 0) {
          let maxNum = 0;
          allMatches.forEach(m => {
            const n = parseInt(m.replace(/\D/g, ''), 10);
            if (!isNaN(n) && n > maxNum) maxNum = n;
          });
          if (maxNum > 0) {
            matchedText = '第' + maxNum + '话';
            chapterCount = maxNum;
          }
        }
      }
    }

    // 6. Other common patterns
    if (!matchedText) {
      const generic = html.match(/(?:更新至|連載至|连载至|Chapter|Ch\.)\s*(\d+)/i);
      if (generic) {
        matchedText = generic[0];
        chapterCount = parseInt(generic[1], 10);
      }
    }

    if (!matchedText) {
      return {
        success: false,
        error: 'ไม่พบข้อความจำนวนตอน (เช่น 共...个内容) ในหน้าเว็บนี้'
      };
    }

    if (isNaN(chapterCount) || !isFinite(chapterCount) || chapterCount < 0) {
      chapterCount = 0;
    }

    // Safety net: If matchedText exists but chapterCount is 0, attempt fallback extract from matchedText
    if (chapterCount === 0 && matchedText) {
      const fallbackNum = extractChapterNumberFromTitle(matchedText);
      if (fallbackNum !== null && !isNaN(fallbackNum) && fallbackNum > 0) {
        chapterCount = fallbackNum;
      }
    }

    return {
      success: true,
      rawText: matchedText,
      chapterCount: chapterCount,
      url: cleanUrl,
      timestamp: new Date().toISOString()
    };
  } catch (err) {
    return {
      success: false,
      error: 'ดึงข้อมูลไม่สำเร็จ: ' + err.toString()
    };
  }
}

function addRawTracker(item) {
  try {
    const sheet = getSheet(RAW_TRACKER_SHEET_NAME);
    const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map(h => h.toString().toLowerCase().trim());

    const id = 'TRK' + new Date().getTime();
    const now = new Date();
    
    // Resolve current chapter & block dropped manga
    let currentChapVal = item.currentchapter !== undefined ? item.currentchapter : (item.currentChapter !== undefined ? item.currentChapter : '');
    if (item.mangaid) {
      const mList = getMangaList();
      const mMatch = mList.find(m => String(m.mangaid) === String(item.mangaid));
      if (mMatch && isMangaDropped_(mMatch)) {
        return { error: 'โปรเจคนี้ถูกตั้งสถานะเลิกทำแล้ว (Drop) จึงไม่ติดตามใน Raw Tracker' };
      }
      if (!currentChapVal && mMatch && mMatch.lastchapter) currentChapVal = String(mMatch.lastchapter);
    }
    const currentChapNum = parseFloat(currentChapVal) || 0;

    // Test scrape initial
    let initialText = '';
    let initialCount = 0;
    let initialStatus = 'กำลังรอตรวจสอบ';
    if (item.url) {
      let trkScanGroup = item.scangroup || item.scanGroup || '';
      if (!trkScanGroup && item.mangaid) {
        const mListForGroup = getMangaList();
        const mForGroup = mListForGroup.find(m => String(m.mangaid) === String(item.mangaid));
        if (mForGroup && mForGroup.scangroup) trkScanGroup = String(mForGroup.scangroup);
      }
      const sc = scrapeRawUrl(item.url, item.pattern, trkScanGroup);
      if (sc.success) {
        initialText = sc.rawText;
        initialCount = sc.chapterCount;
        if (initialCount > 0 && currentChapNum > 0) {
          if (initialCount > currentChapNum) {
            const diff = Math.round((initialCount - currentChapNum) * 100) / 100;
            initialStatus = 'มีตอนใหม่ (+' + diff + ' ตอน)';
          } else {
            initialStatus = 'เป็นปัจจุบัน';
          }
        } else {
          initialStatus = 'เป็นปัจจุบัน';
        }
      }
    }

    const newRow = headers.map(header => {
      if (header === 'trackerid') return id;
      if (header === 'mangaid') return item.mangaid || '';
      if (header === 'manganame') return item.manganame || '';
      if (header === 'url') return item.url || '';
      if (header === 'pattern') return item.pattern || '';
      if (header === 'lastrawtext') return initialText;
      if (header === 'lastrawcount') return initialCount;
      if (header === 'status') return initialStatus;
      if (header === 'lastchecked') return now;
      if (header === 'updatedat') return now;
      if (header === 'autocheck') return item.autocheck !== undefined ? item.autocheck : true;
      if (header === 'currentchapter') return String(currentChapVal || '0');
      return '';
    });

    sheet.appendRow(newRow);
    return getRawTrackerList();
  } catch (err) {
    return { error: 'Add Tracker Failed: ' + err.toString() };
  } finally {
  }
}

function updateRawTracker(trackerId, updateData) {
  try {
    const sheet = getSheet(RAW_TRACKER_SHEET_NAME);
    const data = sheet.getDataRange().getValues();
    const headers = data[0].map(h => h.toString().toLowerCase().trim());
    const idCol = headers.indexOf('trackerid');

    for (let i = 1; i < data.length; i++) {
      if (data[i][idCol].toString() === trackerId.toString()) {
        const rowNum = i + 1;
        Object.keys(updateData).forEach(key => {
          const colIndex = headers.indexOf(key.toLowerCase());
          if (colIndex !== -1) {
            let valToSet = updateData[key];
            if (key.toLowerCase() === 'currentchapter' || key.toLowerCase() === 'lastrawcount') {
              if (String(valToSet).trim().toLowerCase() === 'nan') valToSet = '0';
            }
            sheet.getRange(rowNum, colIndex + 1).setValue(valToSet);
          }
        });

        // If currentchapter was updated, recalculate status if not explicitly given
        const updatedChapVal = updateData.currentchapter !== undefined ? updateData.currentchapter : updateData.currentChapter;
        if (updatedChapVal !== undefined && updateData.status === undefined) {
          const chapNum = parseFloat(updatedChapVal) || 0;
          const countCol = headers.indexOf('lastrawcount');
          const statusCol = headers.indexOf('status');
          const rawCount = updateData.lastrawcount !== undefined ? (parseFloat(updateData.lastrawcount) || 0) : (countCol !== -1 ? (parseFloat(data[i][countCol]) || 0) : 0);
          let newStatus = 'เป็นปัจจุบัน';
          if (rawCount > 0 && chapNum > 0) {
            if (rawCount > chapNum) {
              const diff = Math.round((rawCount - chapNum) * 100) / 100;
              newStatus = 'มีตอนใหม่ (+' + diff + ' ตอน)';
            } else {
              newStatus = 'เป็นปัจจุบัน';
            }
          } else if (rawCount > 0 && chapNum === 0) {
            newStatus = 'มีตอนใหม่ (+' + rawCount + ' ตอน)';
          }
          if (statusCol !== -1) {
            sheet.getRange(rowNum, statusCol + 1).setValue(newStatus);
          }
        }
        break;
      }
    }
    return getRawTrackerList();
  } catch (err) {
    return { error: 'Update Tracker Failed: ' + err.toString() };
  } finally {
  }
}

function deleteRawTracker(trackerId) {
  try {
    const sheet = getSheet(RAW_TRACKER_SHEET_NAME);
    const data = sheet.getDataRange().getValues();
    const idCol = data[0].map(h => h.toString().toLowerCase().trim()).indexOf('trackerid');

    for (let i = 1; i < data.length; i++) {
      if (data[i][idCol].toString() === trackerId.toString()) {
        sheet.deleteRow(i + 1);
        break;
      }
    }
    return getRawTrackerList();
  } catch (err) {
    return { error: 'Delete Tracker Failed: ' + err.toString() };
  } finally {
  }
}

/**
 * ลบ Tracker ใน RawTracker เมื่อมังงะถูกลบออกจาก Mangas
 */
function deleteRawTrackerByMangaId(mangaId) {
  if (!mangaId) return;
  const sheet = getSheet(RAW_TRACKER_SHEET_NAME);
  const data = sheet.getDataRange().getValues();
  if (data.length <= 1) return;
  const headers = data[0].map(h => h.toString().toLowerCase().trim());
  const mIdCol = headers.indexOf('mangaid');
  if (mIdCol === -1) return;

  for (let i = data.length - 1; i >= 1; i--) {
    if (String(data[i][mIdCol]).trim() === String(mangaId).trim()) {
      sheet.deleteRow(i + 1);
    }
  }
}

/**
 * อัปเดตชื่อเรื่อง, URL และเลขตอนล่าสุด ใน RawTracker ให้ตรงกับหน้าตั้งค่ามังงะเสมอ
 */
function syncRawTrackerMangaInfo(mangaId, newName, newUrl, newLastChapter) {
  if (!mangaId) return;
  const sheet = getSheet(RAW_TRACKER_SHEET_NAME);
  ensureSheetHeaders(sheet, RAW_TRACKER_SHEET_NAME);
  const data = sheet.getDataRange().getValues();
  if (data.length <= 1) return;
  const headers = data[0].map(h => h.toString().toLowerCase().trim());
  const mIdCol = headers.indexOf('mangaid');
  const nameCol = headers.indexOf('manganame');
  const urlCol = headers.indexOf('url');
  const chapCol = headers.indexOf('currentchapter');
  const countCol = headers.indexOf('lastrawcount');
  const statusCol = headers.indexOf('status');
  const updatedCol = headers.indexOf('updatedat');
  if (mIdCol === -1) return;

  for (let i = 1; i < data.length; i++) {
    if (String(data[i][mIdCol]).trim() === String(mangaId).trim()) {
      const rowNum = i + 1;
      if (nameCol !== -1 && newName) {
        sheet.getRange(rowNum, nameCol + 1).setValue(newName);
      }
      if (urlCol !== -1 && newUrl) {
        sheet.getRange(rowNum, urlCol + 1).setValue(newUrl);
      }
      if (chapCol !== -1 && newLastChapter !== undefined && newLastChapter !== null && String(newLastChapter).trim() !== '') {
        const chapStr = String(newLastChapter).trim();
        sheet.getRange(rowNum, chapCol + 1).setValue(chapStr);

        // Recalculate status
        const rawCount = countCol !== -1 ? (parseFloat(data[i][countCol]) || 0) : 0;
        const chapNum = parseFloat(chapStr) || 0;
        let newStatus = 'เป็นปัจจุบัน';
        if (rawCount > 0 && chapNum > 0) {
          if (rawCount > chapNum) {
            const diff = Math.round((rawCount - chapNum) * 100) / 100;
            newStatus = 'มีตอนใหม่ (+' + diff + ' ตอน)';
          } else {
            newStatus = 'เป็นปัจจุบัน';
          }
        } else if (rawCount > 0 && chapNum === 0) {
          newStatus = 'มีตอนใหม่ (+' + rawCount + ' ตอน)';
        }
        if (statusCol !== -1) {
          sheet.getRange(rowNum, statusCol + 1).setValue(newStatus);
        }
      }
      if (updatedCol !== -1) {
        sheet.getRange(rowNum, updatedCol + 1).setValue(new Date());
      }
    }
  }
}

/**
 * ซิงค์เลขตอนล่าสุดและสถานะของ Tracker รายการเดี่ยวจากตาราง Mangas
 */
function syncSingleRawTrackerWithManga(trackerId) {
  if (!trackerId) return { error: 'Tracker ID required' };
  const sheet = getSheet(RAW_TRACKER_SHEET_NAME);
  ensureSheetHeaders(sheet, RAW_TRACKER_SHEET_NAME);
  const data = sheet.getDataRange().getValues();
  if (data.length <= 1) return { error: 'No tracker data' };
  
  const headers = data[0].map(h => h.toString().toLowerCase().trim());
  const idCol = headers.indexOf('trackerid');
  const mIdCol = headers.indexOf('mangaid');
  const nameCol = headers.indexOf('manganame');
  const chapCol = headers.indexOf('currentchapter');
  const countCol = headers.indexOf('lastrawcount');
  const statusCol = headers.indexOf('status');
  const updatedCol = headers.indexOf('updatedat');

  const mangaList = getMangaList();
  const indexes = buildMangaLookupIndexes(mangaList);
  const queueMap = getMaxWorkQueueChapterMap();

  for (let i = 1; i < data.length; i++) {
    if (String(data[i][idCol]).trim() === String(trackerId).trim()) {
      const rowNum = i + 1;
      const rowObj = {};
      for (let c = 0; c < headers.length; c++) {
        rowObj[headers[c]] = data[i][c];
      }

      const manga = matchTrackerToManga(rowObj, indexes);
      if (!manga) {
        return { error: 'ไม่พบมังงะที่เชื่อมโยงกับ Tracker นี้ในตาราง Mangas' };
      }
      if (isMangaDropped_(manga)) {
        return { error: 'โปรเจคนี้ถูกตั้งสถานะเลิกทำแล้ว (Drop) จึงไม่ติดตามใน Raw Tracker' };
      }

      const chapRes = resolveSystemChapter(manga, rowObj, queueMap);
      const mChapNum = chapRes.chapterNum;
      const mChapStr = chapRes.chapterStr;

      // Auto-heal Mangas sheet if needed
      if (chapRes.shouldUpdateManga) {
        const mangaSheet = getSheet();
        const mangaData = mangaSheet.getDataRange().getValues();
        const mangaHeaders = mangaData[0].map(h => h.toString().toLowerCase().trim());
        const mSheetIdCol = mangaHeaders.indexOf('mangaid');
        const mSheetLastChapCol = mangaHeaders.indexOf('lastchapter');
        const mSheetUpdatedCol = mangaHeaders.indexOf('lastupdated');
        for (let r = 1; r < mangaData.length; r++) {
          if (String(mangaData[r][mSheetIdCol]).trim() === String(manga.mangaid).trim()) {
            if (mSheetLastChapCol !== -1) mangaSheet.getRange(r + 1, mSheetLastChapCol + 1).setValue(mChapStr);
            if (mSheetUpdatedCol !== -1) mangaSheet.getRange(r + 1, mSheetUpdatedCol + 1).setValue(new Date());
            break;
          }
        }
        invalidateCache('mangaList');
      }

      if (chapCol !== -1) {
        sheet.getRange(rowNum, chapCol + 1).setValue(mChapStr);
      }

      if (mIdCol !== -1 && (!rowObj.mangaid || String(rowObj.mangaid).trim() === '')) {
        sheet.getRange(rowNum, mIdCol + 1).setValue(manga.mangaid);
      }
      if (nameCol !== -1 && (!rowObj.manganame || String(rowObj.manganame).trim() === '')) {
        sheet.getRange(rowNum, nameCol + 1).setValue(manga.manganame);
      }

      // Recalculate status
      const rawCount = countCol !== -1 ? (parseFloat(data[i][countCol]) || 0) : 0;
      let newStatus = 'เป็นปัจจุบัน';
      if (rawCount > 0 && mChapNum > 0) {
        if (rawCount > mChapNum) {
          const diff = Math.round((rawCount - mChapNum) * 100) / 100;
          newStatus = 'มีตอนใหม่ (+' + diff + ' ตอน)';
        } else {
          newStatus = 'เป็นปัจจุบัน';
        }
      } else if (rawCount > 0 && mChapNum === 0) {
        newStatus = 'มีตอนใหม่ (+' + rawCount + ' ตอน)';
      }

      if (statusCol !== -1) {
        sheet.getRange(rowNum, statusCol + 1).setValue(newStatus);
      }
      if (updatedCol !== -1) {
        sheet.getRange(rowNum, updatedCol + 1).setValue(new Date());
      }

      return {
        success: true,
        trackerId: trackerId,
        mangaId: manga.mangaid,
        currentChapter: mChapStr,
        status: newStatus,
        list: getRawTrackerList()
      };
    }
  }

  return { error: 'Tracker not found' };
}

function importTrackersFromMangaList() {
  const mangaList = getMangaList();
  const indexes = buildMangaLookupIndexes(mangaList);
  const queueMap = getMaxWorkQueueChapterMap();
  const validMangaIdSet = new Set(mangaList.map(m => String(m.mangaid).trim()));
  const validMangaNameMap = {};
  mangaList.forEach(m => {
    if (m.manganame) validMangaNameMap[m.manganame.trim().toLowerCase()] = m;
  });

  const mangaMap = {};
  mangaList.forEach(m => { mangaMap[String(m.mangaid).trim()] = m; });

  const sheet = getSheet(RAW_TRACKER_SHEET_NAME);
  ensureSheetHeaders(sheet, RAW_TRACKER_SHEET_NAME);
  const data = sheet.getDataRange().getValues();
  const headers = data[0].map(h => h.toString().toLowerCase().trim());
  
  const mIdCol = headers.indexOf('mangaid');
  const nameCol = headers.indexOf('manganame');
  const urlCol = headers.indexOf('url');
  const chapCol = headers.indexOf('currentchapter');
  const countCol = headers.indexOf('lastrawcount');
  const statusCol = headers.indexOf('status');
  const updatedCol = headers.indexOf('updatedat');
  
  const existingMangaIds = new Set();
  const existingUrls = new Set();
  let deletedCount = 0;
  let syncedCount = 0;

  // Auto-heal Mangas setup
  const mangaSheet = getSheet();
  const mangaData = mangaSheet.getDataRange().getValues();
  const mangaHeaders = mangaData[0].map(h => h.toString().toLowerCase().trim());
  const mSheetIdCol = mangaHeaders.indexOf('mangaid');
  const mSheetLastChapCol = mangaHeaders.indexOf('lastchapter');
  const mSheetUpdatedCol = mangaHeaders.indexOf('lastupdated');
  const mangaRowMap = {};
  if (mSheetIdCol !== -1) {
    for (let r = 1; r < mangaData.length; r++) {
      const idStr = String(mangaData[r][mSheetIdCol]).trim();
      if (idStr) mangaRowMap[idStr] = r + 1;
    }
  }
  let hasMangaChanges = false;
  const now = new Date();

  // 1. ตรวจสอบแถวเดิมใน RawTracker
  if (data.length > 1) {
    for (let i = data.length - 1; i >= 1; i--) {
      const rowMangaId = mIdCol !== -1 ? String(data[i][mIdCol] || '').trim() : '';
      const rowMangaName = nameCol !== -1 ? String(data[i][nameCol] || '').trim().toLowerCase() : '';
      const rowUrl = urlCol !== -1 ? String(data[i][urlCol] || '').trim().toLowerCase().replace(/\/+$/, '') : '';
      
      const rowObj = {};
      for (let c = 0; c < headers.length; c++) {
        rowObj[headers[c]] = data[i][c];
      }
      const matchedManga = matchTrackerToManga(rowObj, indexes);

      let isOrphaned = false;
      if (rowMangaId) {
        if (!validMangaIdSet.has(rowMangaId) && !matchedManga) {
          isOrphaned = true;
        }
      } else if (rowMangaName) {
        if (!validMangaNameMap[rowMangaName] && !matchedManga) {
          isOrphaned = true;
        }
      }

      const effectiveMangaId = matchedManga ? String(matchedManga.mangaid).trim() : rowMangaId;
      const isDuplicate = (effectiveMangaId && existingMangaIds.has(effectiveMangaId)) ||
                          (rowUrl && existingUrls.has(rowUrl));
      const matchedForDrop = matchedManga || (rowMangaId ? mangaMap[rowMangaId] : null);
      const isDropped = Boolean(matchedForDrop && isMangaDropped_(matchedForDrop));

      if (isOrphaned || isDuplicate || isDropped) {
        sheet.deleteRow(i + 1);
        deletedCount++;
      } else {
        const m = matchedManga || (rowMangaId ? mangaMap[rowMangaId] : null);
        if (m) {
          const rowNum = i + 1;
          const currentMId = String(m.mangaid).trim();
          existingMangaIds.add(currentMId);

          if (mIdCol !== -1 && data[i][mIdCol] != m.mangaid) {
            sheet.getRange(rowNum, mIdCol + 1).setValue(m.mangaid);
          }
          if (nameCol !== -1 && m.manganame && data[i][nameCol] !== m.manganame) {
            sheet.getRange(rowNum, nameCol + 1).setValue(m.manganame);
          }
          if (urlCol !== -1 && m.originalurl && m.originalurl.trim().startsWith('http') && data[i][urlCol] !== m.originalurl.trim()) {
            sheet.getRange(rowNum, urlCol + 1).setValue(m.originalurl.trim());
          }

          // Multi-Source System Chapter Resolution
          const chapRes = resolveSystemChapter(m, rowObj, queueMap);
          const mChapNum = chapRes.chapterNum;
          const mChapStr = chapRes.chapterStr;

          // Auto-heal Mangas sheet if needed
          if (chapRes.shouldUpdateManga && mSheetLastChapCol !== -1) {
            const mRow = mangaRowMap[currentMId];
            if (mRow) {
              mangaSheet.getRange(mRow, mSheetLastChapCol + 1).setValue(mChapStr);
              if (mSheetUpdatedCol !== -1) mangaSheet.getRange(mRow, mSheetUpdatedCol + 1).setValue(now);
              m.lastchapter = mChapStr;
              hasMangaChanges = true;
            }
          }

          if (chapCol !== -1 && String(data[i][chapCol]).trim() !== mChapStr) {
            sheet.getRange(rowNum, chapCol + 1).setValue(mChapStr);
          }

          // Recalculate status and diff based on updated currentChapter
          const rawCount = countCol !== -1 ? (parseFloat(data[i][countCol]) || 0) : 0;
          let newStatus = 'เป็นปัจจุบัน';
          if (rawCount > 0 && mChapNum > 0) {
            if (rawCount > mChapNum) {
              const diff = Math.round((rawCount - mChapNum) * 100) / 100;
              newStatus = 'มีตอนใหม่ (+' + diff + ' ตอน)';
            } else {
              newStatus = 'เป็นปัจจุบัน';
            }
          } else if (rawCount > 0 && mChapNum === 0) {
            newStatus = 'มีตอนใหม่ (+' + rawCount + ' ตอน)';
          } else if (!data[i][statusCol] || String(data[i][statusCol]).trim() === '') {
            newStatus = 'รอตรวจสอบครั้งแรก';
          } else {
            newStatus = data[i][statusCol];
          }

          if (statusCol !== -1 && data[i][statusCol] !== newStatus) {
            sheet.getRange(rowNum, statusCol + 1).setValue(newStatus);
          }
          if (updatedCol !== -1) {
            sheet.getRange(rowNum, updatedCol + 1).setValue(now);
          }
          syncedCount++;
        }
        if (rowUrl) {
          existingUrls.add(rowUrl);
        }
      }
    }
  }

  // 2. เพิ่มมังงะใน Mangas ที่มี originalurl แต่ยังไม่มีใน RawTracker (ข้ามโปรเจคที่เลิกทำแล้ว)
  const rowsToAdd = [];
  mangaList.forEach(m => {
    if (isMangaDropped_(m)) return;
    const mIdStr = String(m.mangaid).trim();
    if (m.originalurl && m.originalurl.trim().startsWith('http') && !existingMangaIds.has(mIdStr)) {
      const id = 'TRK' + new Date().getTime() + '_' + m.mangaid;
      const chapRes = resolveSystemChapter(m, null, queueMap);
      const mChapStr = chapRes.chapterStr;

      const row = headers.map(header => {
        if (header === 'trackerid') return id;
        if (header === 'mangaid') return m.mangaid;
        if (header === 'manganame') return m.manganame;
        if (header === 'url') return m.originalurl.trim();
        if (header === 'pattern') return '';
        if (header === 'lastrawtext') return '';
        if (header === 'lastrawcount') return 0;
        if (header === 'status') return 'รอตรวจสอบครั้งแรก';
        if (header === 'lastchecked') return now;
        if (header === 'updatedat') return now;
        if (header === 'autocheck') return true;
        if (header === 'currentchapter') return mChapStr;
        return '';
      });
      rowsToAdd.push(row);
      existingMangaIds.add(mIdStr);
    }
  });

  if (rowsToAdd.length > 0) {
    sheet.getRange(sheet.getLastRow() + 1, 1, rowsToAdd.length, headers.length).setValues(rowsToAdd);
  }

  if (hasMangaChanges) {
    invalidateCache('mangaList');
  }

  return {
    deletedCount: deletedCount,
    addedCount: rowsToAdd.length,
    syncedCount: syncedCount,
    list: getRawTrackerList()
  };
}

function checkAllRawTrackers(notifyTelegram = false) {
  const sheet = getSheet(RAW_TRACKER_SHEET_NAME);
  const data = sheet.getDataRange().getValues();
  if (data.length <= 1) return { checked: 0, newUpdates: [], list: [] };

  const headers = data[0].map(h => h.toString().toLowerCase().trim());
  const idCol = headers.indexOf('trackerid') + 1;
  const mangaIdCol = headers.indexOf('mangaid') + 1;
  const nameCol = headers.indexOf('manganame') + 1;
  const urlCol = headers.indexOf('url') + 1;
  const patternCol = headers.indexOf('pattern') + 1;
  const lastTextCol = headers.indexOf('lastrawtext') + 1;
  const lastCountCol = headers.indexOf('lastrawcount') + 1;
  const statusCol = headers.indexOf('status') + 1;
  const lastCheckedCol = headers.indexOf('lastchecked') + 1;
  const updatedAtCol = headers.indexOf('updatedat') + 1;
  const autoCheckCol = headers.indexOf('autocheck') + 1;
  const currentChapCol = headers.indexOf('currentchapter') + 1;

  const mangaList = getMangaList();
  const indexes = buildMangaLookupIndexes(mangaList);
  const queueMap = getMaxWorkQueueChapterMap();

  // Auto-heal Mangas setup
  const mangaSheet = getSheet();
  const mangaData = mangaSheet.getDataRange().getValues();
  const mangaHeaders = mangaData[0].map(h => h.toString().toLowerCase().trim());
  const mSheetIdCol = mangaHeaders.indexOf('mangaid');
  const mSheetLastChapCol = mangaHeaders.indexOf('lastchapter');
  const mSheetUpdatedCol = mangaHeaders.indexOf('lastupdated');
  const mangaRowMap = {};
  if (mSheetIdCol !== -1) {
    for (let r = 1; r < mangaData.length; r++) {
      const idStr = String(mangaData[r][mSheetIdCol]).trim();
      if (idStr) mangaRowMap[idStr] = r + 1;
    }
  }
  let hasMangaChanges = false;

  const newUpdates = [];
  const now = new Date();

  for (let i = 1; i < data.length; i++) {
    const rowNum = i + 1;
    const trackerId = data[i][idCol - 1];
    const mangaId = mangaIdCol > 0 ? data[i][mangaIdCol - 1] : '';
    const mangaName = data[i][nameCol - 1];
    const url = data[i][urlCol - 1];
    const pattern = patternCol > 0 ? data[i][patternCol - 1] : '';
    const oldText = lastTextCol > 0 ? String(data[i][lastTextCol - 1] || '').trim() : '';
    const oldCount = lastCountCol > 0 ? (parseFloat(data[i][lastCountCol - 1]) || 0) : 0;
    const autoCheck = autoCheckCol > 0 ? String(data[i][autoCheckCol - 1]).toLowerCase() !== 'false' : true;

    if (!autoCheck || !url || !String(url).trim().startsWith('http')) continue;

    const trkObj = {
      trackerid: trackerId,
      mangaid: mangaId,
      manganame: mangaName,
      url: url,
      currentchapter: currentChapCol > 0 ? data[i][currentChapCol - 1] : ''
    };
    const manga = matchTrackerToManga(trkObj, indexes);

    // ถ้ามังงะเรื่องนี้ถูกลบไปแล้ว หรือเลือกโหมด "เลิกทำแล้ว" ให้ข้าม ไม่ต้อง scrape
    if (mangaId && !manga) continue;
    if (manga && isMangaDropped_(manga)) continue;

    const res = scrapeRawUrl(url, pattern, manga ? (manga.scangroup || '') : '');
    if (res.success) {
      const newText = res.rawText || '';
      let newCount = parseFloat(res.chapterCount);
      if (isNaN(newCount) || !isFinite(newCount) || newCount < 0) newCount = 0;

      // Multi-Source System Chapter Resolution
      const chapRes = resolveSystemChapter(manga, trkObj, queueMap);
      const systemChap = chapRes.chapterNum;
      const systemChapStr = chapRes.chapterStr;

      // Auto-heal Mangas sheet if needed
      if (chapRes.shouldUpdateManga && manga && mSheetLastChapCol !== -1) {
        const mRow = mangaRowMap[String(manga.mangaid).trim()];
        if (mRow) {
          mangaSheet.getRange(mRow, mSheetLastChapCol + 1).setValue(systemChapStr);
          if (mSheetUpdatedCol !== -1) mangaSheet.getRange(mRow, mSheetUpdatedCol + 1).setValue(now);
          manga.lastchapter = systemChapStr;
          hasMangaChanges = true;
        }
      }
      
      let isChanged = false;
      let diff = 0;

      // Strict check: Only count as new chapter if newCount > systemChap
      if (newCount > 0 && systemChap > 0) {
        if (newCount > systemChap) {
          isChanged = true;
          diff = Math.round((newCount - systemChap) * 100) / 100;
        } else {
          isChanged = false;
          diff = 0;
        }
      } else if (newCount > 0 && systemChap === 0) {
        if (oldCount > 0 && newCount > oldCount) {
          isChanged = true;
          diff = Math.round((newCount - oldCount) * 100) / 100;
        } else if (oldCount === 0) {
          isChanged = true;
          diff = newCount;
        }
      } else if (oldText !== '' && oldText !== newText) {
        // Fallback only if no numeric chapter count could be parsed
        isChanged = true;
        diff = 1;
      }

      if (isNaN(diff) || !isFinite(diff) || diff < 0) {
        diff = isChanged ? 1 : 0;
      }

      let status = 'เป็นปัจจุบัน';
      if (isChanged && diff > 0) {
        status = 'มีตอนใหม่ (+' + diff + ' ตอน)';
        newUpdates.push({
          mangaName: mangaName,
          oldText: oldText,
          newText: newText,
          url: url,
          newCount: newCount
        });
        if (updatedAtCol > 0) sheet.getRange(rowNum, updatedAtCol).setValue(now);
      }

      if (currentChapCol > 0) sheet.getRange(rowNum, currentChapCol).setValue(systemChapStr);
      if (lastTextCol > 0) sheet.getRange(rowNum, lastTextCol).setValue(newText);
      if (lastCountCol > 0) sheet.getRange(rowNum, lastCountCol).setValue(newCount);
      if (statusCol > 0) sheet.getRange(rowNum, statusCol).setValue(status);
      if (lastCheckedCol > 0) sheet.getRange(rowNum, lastCheckedCol).setValue(now);
    } else {
      if (statusCol > 0) sheet.getRange(rowNum, statusCol).setValue('ตรวจสอบไม่ได้: ' + (res.error || ''));
      if (lastCheckedCol > 0) sheet.getRange(rowNum, lastCheckedCol).setValue(now);
    }
  }

  if (hasMangaChanges) {
    invalidateCache('mangaList');
  }

  // Send Telegram notification if updates found
  if (notifyTelegram && newUpdates.length > 0 && TELEGRAM_BOT_TOKEN && TELEGRAM_CHAT_ID) {
    try {
      let msg = '🚨 <b>[แจ้งเตือนต้นฉบับอัปเดตตอนใหม่!]</b>\n\n';
      newUpdates.forEach((u, idx) => {
        msg += (idx + 1) + '. 📖 <b>' + u.mangaName + '</b>\n';
        msg += '   ├ เดิม: ' + (u.oldText || 'เพิ่งเริ่มติดตาม') + '\n';
        msg += '   ├ ใหม่: <b>' + u.newText + '</b>\n';
        msg += '   └ 🔗 <a href="' + u.url + '">เปิดดูต้นฉบับ</a>\n\n';
      });
      sendTelegramMessage(TELEGRAM_CHAT_ID, msg);
    } catch (e) {
      console.error('Telegram notification error:', e);
    }
  }

  const lastCheckInfo = {
    checkedAt: now.toISOString(),
    checkedCount: data.length - 1,
    newUpdatesCount: newUpdates.length,
    newUpdates: newUpdates
  };
  try {
    PropertiesService.getScriptProperties().setProperty('RAW_TRACKER_LAST_CHECK', JSON.stringify(lastCheckInfo));
  } catch (e) {
    console.warn('Could not save RAW_TRACKER_LAST_CHECK property:', e);
  }

  return {
    success: true,
    checkedAt: now.toISOString(),
    newUpdatesCount: newUpdates.length,
    newUpdates: newUpdates,
    lastCheck: lastCheckInfo,
    list: getRawTrackerList()
  };
}

const GITHUB_REPO_OWNER = 'mangahub888';
const GITHUB_REPO_NAME = 'mangahub888.github.io';
const GITHUB_WORKFLOW_FILE = 'auto_raw_tracker.yml';
const GITHUB_TOKEN_PROP = 'GITHUB_TOKEN';
// Default token (authorized with workflow scope)
const DEFAULT_GITHUB_TOKEN = ''; // Injected via ScriptProperties (SET_GITHUB_TOKEN)

function getGitHubToken() {
  try {
    const token = PropertiesService.getScriptProperties().getProperty(GITHUB_TOKEN_PROP);
    if (token && token.trim()) return token.trim();
  } catch (e) {}
  return DEFAULT_GITHUB_TOKEN;
}

function setGitHubToken(token) {
  if (!token) return { error: 'กรุณาระบุ Token' };
  PropertiesService.getScriptProperties().setProperty(GITHUB_TOKEN_PROP, token.trim());
  return { success: true, message: 'บันทึก GitHub Token เรียบร้อยแล้ว' };
}

function triggerGitHubRawTrackerPipeline(triggerSource, checkResult) {
  try {
    const token = getGitHubToken();
    if (!token) {
      console.warn('triggerGitHubRawTrackerPipeline: GITHUB_TOKEN not available');
      return { success: false, error: 'GITHUB_TOKEN not available' };
    }

    const url = 'https://api.github.com/repos/' + GITHUB_REPO_OWNER + '/' + GITHUB_REPO_NAME + '/actions/workflows/' + GITHUB_WORKFLOW_FILE + '/dispatches';
    const payload = {
      ref: 'main',
      inputs: {
        cooldown_seconds: '300',
        max_chapters: '0'
      }
    };

    const options = {
      method: 'post',
      contentType: 'application/json',
      payload: JSON.stringify(payload),
      headers: {
        'Authorization': 'Bearer ' + token,
        'Accept': 'application/vnd.github.v3+json',
        'User-Agent': 'MangaHub-GAS-AutoTracker'
      },
      muteHttpExceptions: true
    };

    const resp = UrlFetchApp.fetch(url, options);
    const code = resp.getResponseCode();
    const now = new Date().toISOString();

    const resultStatus = {
      lastTriggeredAt: now,
      triggerSource: (typeof triggerSource === 'string' && triggerSource) ? triggerSource : 'gas_6h_time_trigger',
      statusCode: code,
      success: code === 204 || code === 200,
      response: resp.getContentText()
    };

    try {
      PropertiesService.getScriptProperties().setProperty('RAW_TRACKER_LAST_PIPELINE_TRIGGER', JSON.stringify(resultStatus));
    } catch (e) {}

    console.log('triggerGitHubRawTrackerPipeline status:', code, resultStatus);
    return resultStatus;
  } catch (err) {
    console.error('triggerGitHubRawTrackerPipeline error:', err);
    return { success: false, error: err.toString() };
  }
}

function getAutoTrackerStatus() {
  let lastCheck = null;
  let lastPipelineTrigger = null;
  let isHourlyTriggerActive = false;

  try {
    const rawCheck = PropertiesService.getScriptProperties().getProperty('RAW_TRACKER_LAST_CHECK');
    if (rawCheck) lastCheck = JSON.parse(rawCheck);
  } catch (e) {}

  try {
    const rawTrigger = PropertiesService.getScriptProperties().getProperty('RAW_TRACKER_LAST_PIPELINE_TRIGGER');
    if (rawTrigger) lastPipelineTrigger = JSON.parse(rawTrigger);
  } catch (e) {}

  try {
    const triggers = ScriptApp.getProjectTriggers();
    isHourlyTriggerActive = triggers.some(t => t.getHandlerFunction() === 'hourlyRawTrackerJob');
  } catch (e) {}

  return {
    success: true,
    isHourlyTriggerActive: isHourlyTriggerActive,
    lastCheck: lastCheck,
    lastPipelineTrigger: lastPipelineTrigger
  };
}

function setupHourlyTrackerTrigger() {
  const functionName = 'hourlyRawTrackerJob';
  const triggers = ScriptApp.getProjectTriggers();
  triggers.forEach(t => {
    if (t.getHandlerFunction() === functionName) {
      ScriptApp.deleteTrigger(t);
    }
  });

  const newTrigger = ScriptApp.newTrigger(functionName)
    .timeBased()
    .everyHours(1)
    .create();

  return {
    success: true,
    triggerId: newTrigger.getUniqueId(),
    message: 'ตั้งระบบตรวจสอบต้นฉบับอัตโนมัติทุกๆ 1 ชั่วโมง (GAS Active) เรียบร้อยแล้ว'
  };
}

function hourlyRawTrackerJob() {
  console.log('hourlyRawTrackerJob started: checking all sources (快看 / QQ / Thunderscans)...');
  const checkResult = checkAllRawTrackers(true);
  // เมื่อ GAS เช็คเสร็จแล้ว สั่งรัน GitAction raw tracker pipeline ทันที
  const triggerResult = triggerGitHubRawTrackerPipeline('hourly_gas_job', checkResult);
  // ตรวจสอบคิวงานที่แปลเสร็จแล้วและรอ Export PSD อัตโนมัติทุกชั่วโมงควบคู่กัน
  let psdTriggerResult = null;
  try {
    psdTriggerResult = scheduledExportPsdJob();
  } catch (psdErr) {
    console.warn('hourlyRawTrackerJob -> scheduledExportPsdJob warning:', psdErr);
  }
  console.log('hourlyRawTrackerJob finished, pipeline trigger result:', triggerResult, 'psdTriggerResult:', psdTriggerResult);
  return {
    success: true,
    checkResult: checkResult,
    triggerResult: triggerResult,
    psdTriggerResult: psdTriggerResult
  };
}

/**
 * ดึงรายการตอนใหม่ทั้งหมดที่รออัปโหลดและลงคิวงานจาก RawTracker
 * ตรวจสอบเฉพาะรายการที่มีสถานะ "มีตอนใหม่" หรือ lastrawcount > currentChapter
 * รองรับการดึง Chapter list จาก KuaiKan topic URL โดยอัตโนมัติ
 */
/**
 * Resolve KuaiKan chapter numbers for titles without explicit numbers
 * by comparing against previous numbered chapters and currentChap in system.
 * Also filters out non-chapter noise (avatar URLs, timestamps, etc.).
 */
/**
 * Extract raw KuaiKan chapter entries ({ comicId, title }) from topic HTML.
 * Primary: safely parse window.__NUXT__ IIFE without eval so hoisted/deduplicated
 * parameters (e.g. Ch.1 id:h) and Array(n) args resolve accurately.
 * Fallback: legacy -w750.jpg comicEntryRegex when __NUXT__ yields 0 items.
 */
function extractKuaikanRawChaptersFromHtml_(html) {
  const htmlStr = String(html || '');
  if (!htmlStr) return [];

  function findMatchingDelim_(str, openIdx, openChar, closeChar) {
    let depth = 0;
    let quote = null;
    let escaped = false;
    for (let i = openIdx; i < str.length; i++) {
      const ch = str[i];
      if (quote) {
        if (escaped) {
          escaped = false;
        } else if (ch === '\\') {
          escaped = true;
        } else if (ch === quote) {
          quote = null;
        }
        continue;
      }
      if (ch === '"' || ch === "'") {
        quote = ch;
      } else if (ch === openChar) {
        depth++;
      } else if (ch === closeChar) {
        depth--;
        if (depth === 0) return i;
      }
    }
    return -1;
  }

  function splitTopLevelComma_(str) {
    const parts = [];
    let start = 0;
    let parenDepth = 0;
    let bracketDepth = 0;
    let braceDepth = 0;
    let quote = null;
    let escaped = false;
    for (let i = 0; i < str.length; i++) {
      const ch = str[i];
      if (quote) {
        if (escaped) {
          escaped = false;
        } else if (ch === '\\') {
          escaped = true;
        } else if (ch === quote) {
          quote = null;
        }
        continue;
      }
      if (ch === '"' || ch === "'") {
        quote = ch;
      } else if (ch === '(') {
        parenDepth++;
      } else if (ch === ')') {
        parenDepth--;
      } else if (ch === '[') {
        bracketDepth++;
      } else if (ch === ']') {
        bracketDepth--;
      } else if (ch === '{') {
        braceDepth++;
      } else if (ch === '}') {
        braceDepth--;
      } else if (ch === ',' && parenDepth === 0 && bracketDepth === 0 && braceDepth === 0) {
        parts.push(str.slice(start, i));
        start = i + 1;
      }
    }
    if (start < str.length || parts.length > 0) {
      const tail = str.slice(start);
      if (tail.trim().length > 0 || parts.length > 0) {
        parts.push(tail);
      }
    }
    return parts;
  }

  function unescapeJsString_(inner) {
    let out = '';
    for (let i = 0; i < inner.length; i++) {
      const ch = inner[i];
      if (ch !== '\\' || i + 1 >= inner.length) {
        out += ch;
        continue;
      }
      const next = inner[++i];
      if (next === 'u' && i + 4 < inner.length) {
        const hex = inner.slice(i + 1, i + 5);
        if (/^[0-9a-fA-F]{4}$/.test(hex)) {
          out += String.fromCharCode(parseInt(hex, 16));
          i += 4;
          continue;
        }
      } else if (next === 'x' && i + 2 < inner.length) {
        const hex = inner.slice(i + 1, i + 3);
        if (/^[0-9a-fA-F]{2}$/.test(hex)) {
          out += String.fromCharCode(parseInt(hex, 16));
          i += 2;
          continue;
        }
      }
      switch (next) {
        case 'n': out += '\n'; break;
        case 'r': out += '\r'; break;
        case 't': out += '\t'; break;
        case 'b': out += '\b'; break;
        case 'f': out += '\f'; break;
        case 'v': out += '\v'; break;
        case '0': out += '\0'; break;
        default: out += next; break;
      }
    }
    return out;
  }

  function decodeNuxtLiteral_(raw) {
    const s = String(raw || '').trim();
    if (!s) return null;
    const first = s[0];
    if ((first === '"' || first === "'") && s.length >= 2) {
      let escaped = false;
      let closeIdx = -1;
      for (let i = 1; i < s.length; i++) {
        const ch = s[i];
        if (escaped) {
          escaped = false;
        } else if (ch === '\\') {
          escaped = true;
        } else if (ch === first) {
          closeIdx = i;
          break;
        }
      }
      if (closeIdx !== s.length - 1) return null;
      if (first === '"') {
        try {
          return JSON.parse(s);
        } catch (e) {
          return unescapeJsString_(s.slice(1, -1));
        }
      }
      return unescapeJsString_(s.slice(1, -1));
    }
    if (/^-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?$/.test(s)) {
      return s;
    }
    return null;
  }

  const identRegex = /^[A-Za-z_$][A-Za-z0-9_$]*$/;

  function resolveNuxtValue_(raw, paramMap) {
    const s = String(raw || '').trim();
    if (!s) return null;
    if (identRegex.test(s)) {
      return Object.prototype.hasOwnProperty.call(paramMap, s) ? paramMap[s] : null;
    }
    return decodeNuxtLiteral_(s);
  }

  const rawChapters = [];
  const seenIds = Object.create(null);

  const nuxtStartRegex = /window\.__NUXT__\s*=\s*\(\s*function\s*\(/g;
  let nuxtMatch;
  while ((nuxtMatch = nuxtStartRegex.exec(htmlStr)) !== null) {
    const openParamIdx = nuxtMatch.index + nuxtMatch[0].length - 1;
    const closeParamIdx = findMatchingDelim_(htmlStr, openParamIdx, '(', ')');
    if (closeParamIdx === -1) continue;

    let openBodyIdx = closeParamIdx + 1;
    while (openBodyIdx < htmlStr.length && /\s/.test(htmlStr[openBodyIdx])) openBodyIdx++;
    if (htmlStr[openBodyIdx] !== '{') continue;
    const closeBodyIdx = findMatchingDelim_(htmlStr, openBodyIdx, '{', '}');
    if (closeBodyIdx === -1) continue;

    let openArgsIdx = closeBodyIdx + 1;
    while (openArgsIdx < htmlStr.length && /\s/.test(htmlStr[openArgsIdx])) openArgsIdx++;
    if (htmlStr[openArgsIdx] !== '(') continue;
    const closeArgsIdx = findMatchingDelim_(htmlStr, openArgsIdx, '(', ')');
    if (closeArgsIdx === -1) continue;

    const paramListStr = htmlStr.slice(openParamIdx + 1, closeParamIdx);
    const paramNames = paramListStr.split(',').map(function(p) { return p.trim(); }).filter(Boolean);
    const bodyStr = htmlStr.slice(openBodyIdx + 1, closeBodyIdx);
    const argsStr = htmlStr.slice(openArgsIdx + 1, closeArgsIdx);
    const rawArgs = splitTopLevelComma_(argsStr);

    const paramMap = Object.create(null);
    const mapCount = Math.min(paramNames.length, rawArgs.length);
    for (let i = 0; i < mapCount; i++) {
      if (identRegex.test(paramNames[i])) {
        const decoded = decodeNuxtLiteral_(rawArgs[i]);
        if (decoded !== null) {
          paramMap[paramNames[i]] = decoded;
        }
      }
    }

    // Scan body for every comics:[...] outside string literals
    let quote = null;
    let escaped = false;
    for (let i = 0; i < bodyStr.length; i++) {
      const ch = bodyStr[i];
      if (quote) {
        if (escaped) {
          escaped = false;
        } else if (ch === '\\') {
          escaped = true;
        } else if (ch === quote) {
          quote = null;
        }
        continue;
      }
      if (ch === '"' || ch === "'") {
        quote = ch;
        continue;
      }
      if (ch !== 'c') continue;
      if (i > 0 && /[\w$]/.test(bodyStr[i - 1])) continue;
      const keyMatch = bodyStr.slice(i, i + 20).match(/^comics\s*:\s*\[/);
      if (!keyMatch) continue;

      const openArrIdx = i + keyMatch[0].length - 1;
      const closeArrIdx = findMatchingDelim_(bodyStr, openArrIdx, '[', ']');
      if (closeArrIdx === -1) continue;

      const arrContent = bodyStr.slice(openArrIdx + 1, closeArrIdx);
      let j = 0;
      let arrQuote = null;
      let arrEscaped = false;
      while (j < arrContent.length) {
        const ac = arrContent[j];
        if (arrQuote) {
          if (arrEscaped) {
            arrEscaped = false;
          } else if (ac === '\\') {
            arrEscaped = true;
          } else if (ac === arrQuote) {
            arrQuote = null;
          }
          j++;
          continue;
        }
        if (ac === '"' || ac === "'") {
          arrQuote = ac;
          j++;
          continue;
        }
        if (ac === '{') {
          const closeObjIdx = findMatchingDelim_(arrContent, j, '{', '}');
          if (closeObjIdx === -1) break;
          const objContent = arrContent.slice(j + 1, closeObjIdx);
          const props = splitTopLevelComma_(objContent);
          let comicId = null;
          let title = null;
          for (let p = 0; p < props.length; p++) {
            const propMatch = props[p].match(/^\s*(?:([A-Za-z_$][A-Za-z0-9_$]*)|"([^"]*)"|'([^']*)')\s*:\s*([\s\S]*)$/);
            if (!propMatch) continue;
            const key = propMatch[1] || propMatch[2] || propMatch[3];
            if (key === 'id') {
              comicId = resolveNuxtValue_(propMatch[4], paramMap);
            } else if (key === 'title') {
              title = resolveNuxtValue_(propMatch[4], paramMap);
            }
          }
          const cidStr = comicId === null ? '' : String(comicId).trim();
          const titleStr = title === null ? '' : String(title).trim();
          if (/^\d{5,8}$/.test(cidStr) && titleStr && !seenIds[cidStr]) {
            seenIds[cidStr] = true;
            rawChapters.push({ comicId: cidStr, title: titleStr });
          }
          j = closeObjIdx + 1;
          continue;
        }
        j++;
      }
      i = closeArrIdx;
    }

    if (rawChapters.length > 0) break;
  }

  if (rawChapters.length === 0) {
    // Fallback for non-NUXT or legacy HTML: only -w750.jpg chapter covers, never -w180 user avatars
    const comicEntryRegex = /(\d{5,8}),"([^"]*?)","https:\\u002F\\u002F[^"]*?kkmh\.com\\u002Fimage\\u002F[^"]*?-w750\.jpg"/g;
    let m;
    while ((m = comicEntryRegex.exec(htmlStr)) !== null) {
      if (!seenIds[m[1]]) {
        seenIds[m[1]] = true;
        rawChapters.push({ comicId: m[1], title: m[2] });
      }
    }
  }

  return rawChapters;
}

function resolveKuaikanChapterNumbers_(rawChapters, currentChap) {
  const resolved = [];
  const seenIds = {};
  const baseCurrent = Math.floor(parseFloat(currentChap) || 0);
  const noiseRegex = /https?:|kkmh\.com|\\u002F|^\d{4}-\d{2}-\d{2}|^\d{2}-\d{2}\s+\d{2}:\d{2}/;
  const noticeRegex = /^(?:公告|通知|休刊|停更|请假|预告|序章?)$|视频漫剧|漫剧上线|预约开启|特典季|抽奖|活动通知|停更通知|休刊通知|请假条/;

  function parseExplicitNum_(title) {
    let numMatch = title.match(/(?:\u7b2c)?\s*(\d+(?:\.\d+)?)\s*(?:\u8bdd|\u96c6|\u56de|\u7ae0)/i);
    if (!numMatch) numMatch = title.match(/^(?:\u7b2c)?\s*(\d+(?:\.\d+)?)/i);
    if (!numMatch) numMatch = title.match(/(?:Chapter|Ch\.|Ep\.)\s*(\d+(?:\.\d+)?)/i);
    if (numMatch) {
      const parsed = parseFloat(numMatch[1]);
      if (!isNaN(parsed) && parsed > 0 && parsed < 1900) {
        return parsed;
      }
    }
    return null;
  }

  let lastNumberedIdx = -1;
  for (let i = 0; i < rawChapters.length; i++) {
    const cid = String(rawChapters[i].comicId || "").trim();
    const title = String(rawChapters[i].title || "").trim();
    if (!cid || !title) continue;
    if (noiseRegex.test(title) || noticeRegex.test(title)) continue;
    if (parseExplicitNum_(title) !== null) {
      lastNumberedIdx = i;
    }
  }

  let lastKnownNum = 0;

  for (let i = 0; i < rawChapters.length; i++) {
    const cid = String(rawChapters[i].comicId || "").trim();
    const title = String(rawChapters[i].title || "").trim();
    if (!cid || !title || seenIds[cid]) continue;
    // Filter out non-chapter noise (URLs, avatar images, dates) and promotional notices
    if (noiseRegex.test(title) || noticeRegex.test(title)) {
      continue;
    }

    const explicitNum = parseExplicitNum_(title);
    let cNum = null;
    let finalTitle = title;
    if (explicitNum !== null) {
      cNum = explicitNum;
      lastKnownNum = Math.max(lastKnownNum, Math.floor(explicitNum));
    } else {
      // Never number mid-series unnumbered items that appear before the last numbered chapter
      if (lastNumberedIdx !== -1 && i < lastNumberedIdx) {
        continue;
      }
      if (lastKnownNum > 0 || baseCurrent > 0) {
        lastKnownNum = (lastKnownNum > 0 ? lastKnownNum : baseCurrent) + 1;
        cNum = lastKnownNum;
        finalTitle = cNum + " - " + title;
      }
    }

    if (cNum !== null) {
      seenIds[cid] = true;
      resolved.push({ comicId: cid, chapterTitle: finalTitle, chapterNum: cNum });
    }
  }

  resolved.sort(function(a, b) { return a.chapterNum - b.chapterNum; });
  return resolved;
}

function normalizeChapterTitleKey_(title) {
  return String(title || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

/**
 * Compare the last 10 recorded WorkQueue chaptertitles against the raw website's chapter list
 * (oldest -> newest). Returns all chapters strictly after the latest matched title, or null
 * if no recent chaptertitle matches (allowing fallback to legacy numeric comparison).
 */
function findPendingByRecentChapterTitles_(chapterMatches, recentTitleSet, allQueuedTitleSet) {
  if (!recentTitleSet || recentTitleSet.size === 0 || !Array.isArray(chapterMatches) || chapterMatches.length === 0) {
    return null;
  }
  let lastMatchedIdx = -1;
  for (let i = 0; i < chapterMatches.length; i++) {
    const key = normalizeChapterTitleKey_(chapterMatches[i].chapterTitle);
    if (key && recentTitleSet.has(key)) {
      lastMatchedIdx = i;
    }
  }
  if (lastMatchedIdx === -1) return null;
  const pending = [];
  for (let j = lastMatchedIdx + 1; j < chapterMatches.length; j++) {
    const chap = chapterMatches[j];
    const key = normalizeChapterTitleKey_(chap.chapterTitle);
    if (allQueuedTitleSet && key && allQueuedTitleSet.has(key)) continue;
    pending.push(chap);
  }
  return pending;
}

function getRawTrackerPendingChapters(targetTrackerId) {
  try {
    const trackerList = getRawTrackerList();
    const mangaList = getMangaList();
    const mangaMap = {};
    mangaList.forEach(m => { mangaMap[String(m.mangaid)] = m; });

    // ดึงคิวงานเพื่อป้องกันการดึงตอนที่อยู่ในคิวซ้ำซ้อน (เก็บ chaptertitle ทั้งหมด + 10 ตอนล่าสุดต่อเรื่อง)
    const existingQueue = getWorkQueue(false);
    const queuedTitlesByManga = {};
    const recentTitlesListByManga = {};
    const queuedChaptersByManga = {};
    existingQueue.forEach(q => {
      const mKey = String(q.mangaid);
      const tKey = normalizeChapterTitleKey_(q.chaptertitle || q.chapterTitle);
      if (tKey) {
        if (!queuedTitlesByManga[mKey]) queuedTitlesByManga[mKey] = new Set();
        queuedTitlesByManga[mKey].add(tKey);
        if (!recentTitlesListByManga[mKey]) recentTitlesListByManga[mKey] = [];
        recentTitlesListByManga[mKey].push(tKey);
      } else {
        if (!queuedChaptersByManga[mKey]) queuedChaptersByManga[mKey] = new Set();
        const cStr = String(q.chapter || '').trim();
        if (cStr) {
          queuedChaptersByManga[mKey].add(cStr);
          const match = cStr.match(/(\d+(?:\.\d+)?)/);
          if (match) queuedChaptersByManga[mKey].add(String(parseFloat(match[1])));
        }
      }
    });
    const recentTitlesByManga = {};
    Object.keys(recentTitlesListByManga).forEach(mKey => {
      recentTitlesByManga[mKey] = new Set(recentTitlesListByManga[mKey].slice(-10));
    });

    const pendingTasks = [];

    // Pre-collect fetchable candidates so we can fetch Kuaikan & Tencent pages in parallel via UrlFetchApp.fetchAll()
    // instead of sequential UrlFetchApp.fetch() calls (which caused >45s timeouts in GitHub Actions).
    const candidates = [];
    const fetchRequests = [];
    let kkHeaders = null;

    for (let i = 0; i < trackerList.length; i++) {
      const item = trackerList[i];
      if (targetTrackerId && String(item.trackerid) !== String(targetTrackerId)) {
        continue;
      }

      const manga = mangaMap[String(item.mangaid)];
      // ข้ามมังงะที่ถูกลบออกจากระบบแล้ว หรือเลือกโหมด "เลิกทำแล้ว" (โปรเจคสิ้นสุดแล้ว)
      if (item.mangaid && !manga) continue;
      if (manga && isMangaDropped_(manga)) continue;

      const currentChap = parseFloat(item.currentChapter || (manga ? manga.lastchapter : 0)) || 0;
      const rawCount = parseFloat(item.lastrawcount || 0) || 0;
      const mKeyForCheck = String(item.mangaid);
      const hasRecentTitleWindow = Boolean(recentTitlesByManga[mKeyForCheck] && recentTitlesByManga[mKeyForCheck].size > 0);
      const hasNew = (rawCount > currentChap) || (item.status && item.status.indexOf('มีตอนใหม่') !== -1) || hasRecentTitleWindow;

      if (!hasNew) continue;

      const url = String(item.url || '').trim();
      const isKuaikan = url.indexOf('kuaikanmanhua.com') !== -1;

      if (isKuaikan) {
        // สกัด topic ID เช่น 12602 หรือ 19109 จาก /web/topic/19109/ หรือ /mobile/27689/
        const topicMatch = url.match(/\/(?:topic|mobile)\/(\d+)/i);
        if (topicMatch) {
          const topicId = topicMatch[1];
          const topicUrl = 'https://www.kuaikanmanhua.com/web/topic/' + topicId + '/';
          if (!kkHeaders) {
            const kkSession = getKuaikanSessionData();
            kkHeaders = {
              'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
              'Referer': 'https://www.kuaikanmanhua.com/'
            };
            if (kkSession && kkSession.cookie) {
              kkHeaders['Cookie'] = kkSession.cookie;
            }
          }
          candidates.push({
            type: 'kuaikan',
            item: item,
            manga: manga,
            currentChap: currentChap,
            rawCount: rawCount,
            topicId: topicId
          });
          fetchRequests.push({
            url: topicUrl,
            method: 'get',
            muteHttpExceptions: true,
            headers: kkHeaders
          });
        }
      } else if (url.indexOf('ac.qq.com') !== -1 || url.indexOf('qq.com') !== -1) {
        const comicMatch = url.match(/\/id\/(\d+)/i);
        if (comicMatch) {
          const comicId = comicMatch[1];
          const infoUrl = 'https://ac.qq.com/Comic/comicInfo/id/' + comicId;
          candidates.push({
            type: 'tencent',
            item: item,
            manga: manga,
            currentChap: currentChap,
            rawCount: rawCount,
            comicId: comicId
          });
          fetchRequests.push({
            url: infoUrl,
            method: 'get',
            muteHttpExceptions: true,
            headers: {
              'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
            }
          });
        }
      }
    }

    let responses = [];
    if (fetchRequests.length > 0) {
      try {
        responses = UrlFetchApp.fetchAll(fetchRequests);
      } catch (batchErr) {
        console.error('UrlFetchApp.fetchAll failed, falling back to per-request fetch:', batchErr);
        responses = fetchRequests.map(function(req) {
          try {
            return UrlFetchApp.fetch(req.url, req);
          } catch (singleErr) {
            console.error('Fallback fetch failed for ' + req.url + ':', singleErr);
            return null;
          }
        });
      }
    }

    for (let i = 0; i < candidates.length; i++) {
      const cand = candidates[i];
      const resp = responses[i];
      if (!resp) continue;

      const item = cand.item;
      const manga = cand.manga;
      const currentChap = cand.currentChap;
      const rawCount = cand.rawCount;

      if (cand.type === 'kuaikan') {
        const topicId = cand.topicId;
        try {
          const html = resp.getContentText();
          // Extract comic entries (comicId, title) via safe __NUXT__ parser (fallback to -w750.jpg regex)
          const rawChapters = extractKuaikanRawChaptersFromHtml_(html);
          const chapterMatches = resolveKuaikanChapterNumbers_(rawChapters, currentChap);
          const maxParsedNum = chapterMatches.length > 0 ? chapterMatches[chapterMatches.length - 1].chapterNum : 0;
          const kkKey = String(item.mangaid);
          const titleMatchedPending = findPendingByRecentChapterTitles_(
            chapterMatches,
            recentTitlesByManga[kkKey],
            queuedTitlesByManga[kkKey]
          );

          if (titleMatchedPending !== null) {
            titleMatchedPending.forEach(function(chap) {
              pendingTasks.push({
                trackerId: item.trackerid,
                mangaId: item.mangaid,
                mangaName: item.manganame || (manga ? manga.manganame : ''),
                topicId: topicId,
                comicId: chap.comicId,
                chapterNum: chap.chapterNum,
                chapterTitle: chap.chapterTitle,
                sourceUrl: item.url,
                connector: 'kuaikan'
              });
            });
          } else if (rawCount > currentChap && maxParsedNum > 0 && maxParsedNum <= currentChap) {
            // Fallback when rawCount (total chapters) > title-based numbering (e.g. split/extra chapters)
            const diffCount = Math.min(Math.max(1, Math.round(rawCount - currentChap)), chapterMatches.length);
            const tail = chapterMatches.slice(-diffCount);
            tail.forEach(function(chap, idx) {
              const mappedNum = currentChap + idx + 1;
              const mKey = String(item.mangaid);
              const mTitles = queuedTitlesByManga[mKey];
              const mQueued = queuedChaptersByManga[mKey];
              const titleKey = normalizeChapterTitleKey_(chap.chapterTitle);
              const isAlreadyQueued = (mTitles && titleKey && mTitles.has(titleKey))
                || (mQueued && (mQueued.has(String(mappedNum)) || mQueued.has(String(chap.chapterNum))));
              if (!isAlreadyQueued) {
                pendingTasks.push({
                  trackerId: item.trackerid,
                  mangaId: item.mangaid,
                  mangaName: item.manganame || (manga ? manga.manganame : ''),
                  topicId: topicId,
                  comicId: chap.comicId,
                  chapterNum: mappedNum,
                  chapterTitle: chap.chapterTitle,
                  sourceUrl: item.url,
                  connector: 'kuaikan'
                });
              }
            });
          } else {
            chapterMatches.forEach(function(chap) {
              const cStr = String(chap.chapterNum);
              const mKey = String(item.mangaid);
              const mTitles = queuedTitlesByManga[mKey];
              const mQueued = queuedChaptersByManga[mKey];
              const titleKey = normalizeChapterTitleKey_(chap.chapterTitle);
              const isAlreadyQueued = (mTitles && titleKey && mTitles.has(titleKey))
                || (mQueued && (mQueued.has(cStr) || mQueued.has(String(Math.floor(chap.chapterNum)))));
              if (chap.chapterNum > currentChap && !isAlreadyQueued) {
                pendingTasks.push({
                  trackerId: item.trackerid,
                  mangaId: item.mangaid,
                  mangaName: item.manganame || (manga ? manga.manganame : ''),
                  topicId: topicId,
                  comicId: chap.comicId,
                  chapterNum: chap.chapterNum,
                  chapterTitle: chap.chapterTitle,
                  sourceUrl: item.url,
                  connector: 'kuaikan'
                });
              }
            });
          }
        } catch (fetchErr) {
          console.error('Error parsing KuaiKan topic ' + topicId + ':', fetchErr);
        }
      } else if (cand.type === 'tencent') {
        const comicId = cand.comicId;
        try {
          const html = resp.getContentText('UTF-8') || resp.getContentText();
            const pos = html.indexOf('chapter-page-all');
            let block = '';
            if (pos !== -1) {
              const endOl = html.indexOf('</ol>', pos);
              block = endOl !== -1 ? html.substring(pos, endOl) : html.substring(pos);
            } else {
              const chStart = html.indexOf('id="chapter"');
              if (chStart !== -1) {
                const endDiv = html.indexOf('</div>', chStart);
                block = endDiv !== -1 ? html.substring(chStart, endDiv) : html.substring(chStart);
              }
            }

            if (block) {
              const cidRegex = /\/ComicView\/index\/id\/\d+\/cid\/(\d+)[^>]*>([\s\S]*?)<\/a>/gi;
              const chapterMatches = [];
              const seenCids = {};
              const noticeRegex = /^(?:预告|序章?|公告|停更|休刊|通知|抽奖|活动|感言|调查|上线|定档|请假)$|^(?:\d{1,2}月\d{1,2}日.*上线)/;
              let storySeq = 0;
              let m;

              while ((m = cidRegex.exec(block)) !== null) {
                const cid = m[1];
                if (seenCids[cid]) continue;
                seenCids[cid] = true;

                const cleanTitle = m[2].replace(/<[^>]+>/g, '').trim().replace(/\s+/g, ' ');
                if (!cleanTitle || cleanTitle === '开始阅读' || cleanTitle === '日月同错') continue;

                const isNotice = noticeRegex.test(cleanTitle) || cleanTitle.indexOf('序') !== -1 || cleanTitle.indexOf('预告') !== -1;

                let cNum = extractChapterNumberFromTitle(cleanTitle);
                if (cNum !== null && !isNaN(cNum)) {
                  storySeq = Math.floor(cNum);
                } else if (isNotice) {
                  cNum = 0;
                } else {
                  storySeq++;
                  cNum = storySeq;
                }

                if (cNum > 0) {
                  chapterMatches.push({
                    cid: cid,
                    chapterTitle: cleanTitle,
                    chapterNum: cNum
                  });
                }
              }

              chapterMatches.sort(function(a, b) { return a.chapterNum - b.chapterNum; });

              const tcKey = String(item.mangaid);
              const tcTitlePending = findPendingByRecentChapterTitles_(
                chapterMatches,
                recentTitlesByManga[tcKey],
                queuedTitlesByManga[tcKey]
              );

              if (tcTitlePending !== null) {
                tcTitlePending.forEach(function(chap) {
                  pendingTasks.push({
                    trackerId: item.trackerid,
                    mangaId: item.mangaid,
                    mangaName: item.manganame || (manga ? manga.manganame : ''),
                    comicId: comicId,
                    cid: chap.cid,
                    chapterNum: chap.chapterNum,
                    chapterTitle: chap.chapterTitle,
                    sourceUrl: item.url,
                    connector: 'tencent'
                  });
                });
              } else {
                chapterMatches.forEach(function(chap) {
                  const cStr = String(chap.chapterNum);
                  const mKey = String(item.mangaid);
                  const mTitles = queuedTitlesByManga[mKey];
                  const mQueued = queuedChaptersByManga[mKey];
                  const titleKey = normalizeChapterTitleKey_(chap.chapterTitle);
                  const isAlreadyQueued = (mTitles && titleKey && mTitles.has(titleKey))
                    || (mQueued && (mQueued.has(cStr) || mQueued.has(String(Math.floor(chap.chapterNum)))));
                  if (chap.chapterNum > currentChap && !isAlreadyQueued) {
                    pendingTasks.push({
                      trackerId: item.trackerid,
                      mangaId: item.mangaid,
                      mangaName: item.manganame || (manga ? manga.manganame : ''),
                      comicId: comicId,
                      cid: chap.cid,
                      chapterNum: chap.chapterNum,
                      chapterTitle: chap.chapterTitle,
                      sourceUrl: item.url,
                      connector: 'tencent'
                    });
                  }
                });
              }
            }
          } catch (tErr) {
            console.error('Error parsing Tencent comic ' + comicId + ':', tErr);
          }
      }
    }

    return {
      success: true,
      pendingCount: pendingTasks.length,
      tasks: pendingTasks
    };
  } catch (err) {
    console.error('getRawTrackerPendingChapters error:', err);
    return { success: false, error: err.toString(), tasks: [] };
  }
}

/**
 * บันทึกความสมบูรณ์หลังจากเย็บและอัปโหลดตอนเสร็จสิ้น:
 * 1. อัปเดตเลขตอนล่าสุดใน Mangas sheet (lastchapter)
 * 2. อัปเดต RawTracker sheet (currentChapter, lastrawcount, status -> 'เป็นปัจจุบัน' หรือ 'มีตอนใหม่')
 * 3. ส่งสัญญาณกลับเพื่อให้ลูปทำงานตอนต่อไป
 */
function completeRawTrackerChapter(payload) {
  try {
    if (!payload || !payload.mangaId || !payload.chapterNum) {
      return { error: 'mangaId and chapterNum required' };
    }

    const mangaId = String(payload.mangaId);
    const chapterNum = parseFloat(payload.chapterNum);
    const chapterStr = String(chapterNum);
    // ป้องกันการปรับ lastchapter/currentchapter ล่วงหน้า:
    // จะอัปเดตเลขตอนในระบบเฉพาะเมื่อระบุว่างานเสร็จสิ้นจริง (isWorkCompleted หรือ updateCurrentChapter)
    const shouldUpdateCurrent = payload.updateCurrentChapter === true || payload.isWorkCompleted === true;

    if (shouldUpdateCurrent) {
      // 1. Update Mangas sheet
      const mangaSheet = getSheet();
      const mData = mangaSheet.getDataRange().getValues();
      const mHeaders = mData[0].map(h => h.toString().toLowerCase().trim());
      const idCol = mHeaders.indexOf('mangaid') + 1;
      const lastChapCol = mHeaders.indexOf('lastchapter') + 1;
      const updatedCol = mHeaders.indexOf('lastupdated') + 1;

      for (let i = 1; i < mData.length; i++) {
        if (String(mData[i][idCol - 1]) === mangaId) {
          if (lastChapCol > 0) mangaSheet.getRange(i + 1, lastChapCol).setValue(chapterStr);
          if (updatedCol > 0) mangaSheet.getRange(i + 1, updatedCol).setValue(new Date());
          break;
        }
      }
      invalidateCache('mangaList');

      // 2. Update RawTracker sheet
      const rtSheet = getSheet(RAW_TRACKER_SHEET_NAME);
      ensureSheetHeaders(rtSheet, RAW_TRACKER_SHEET_NAME);
      const rtData = rtSheet.getDataRange().getValues();
      const rtHeaders = rtData[0].map(h => h.toString().toLowerCase().trim());
      const rtMangaIdCol = rtHeaders.indexOf('mangaid') + 1;
      const rtLastCountCol = rtHeaders.indexOf('lastrawcount') + 1;
      const rtCurrentChapCol = rtHeaders.indexOf('currentchapter') + 1;
      const rtStatusCol = rtHeaders.indexOf('status') + 1;
      const rtCheckedCol = rtHeaders.indexOf('lastchecked') + 1;
      const rtUpdatedCol = rtHeaders.indexOf('updatedat') + 1;

      for (let j = 1; j < rtData.length; j++) {
        if (String(rtData[j][rtMangaIdCol - 1]) === mangaId) {
          const rawCount = parseFloat(rtData[j][rtLastCountCol - 1]) || 0;
          let newStatus = 'เป็นปัจจุบัน';
          if (rawCount > chapterNum) {
            const diff = Math.round((rawCount - chapterNum) * 100) / 100;
            newStatus = 'มีตอนใหม่ (+' + diff + ' ตอน)';
          }
          if (rtCurrentChapCol > 0) rtSheet.getRange(j + 1, rtCurrentChapCol).setValue(chapterStr);
          if (rtStatusCol > 0) rtSheet.getRange(j + 1, rtStatusCol).setValue(newStatus);
          if (rtCheckedCol > 0) rtSheet.getRange(j + 1, rtCheckedCol).setValue(new Date());
          if (rtUpdatedCol > 0) rtSheet.getRange(j + 1, rtUpdatedCol).setValue(new Date());
          break;
        }
      }
    }

    return {
      success: true,
      message: shouldUpdateCurrent
        ? 'อัปเดตสถานะตอน ' + chapterNum + ' ใน Mangas และ RawTracker สำเร็จ'
        : 'บันทึกการดาวน์โหลด RAW ตอน ' + chapterNum + ' สำเร็จ (ไม่ปรับเลขตอนแปลเสร็จ)',
      mangaId: mangaId,
      newChapter: chapterStr
    };
  } catch (err) {
    console.error('completeRawTrackerChapter error:', err);
    return { error: err.toString() };
  }
}

// ==========================================
// KUAIKAN MANHUA (快看漫画) VIP & WECHAT AUTH
// ==========================================

const KUAIKAN_PROP_KEY = 'KUAIKAN_SESSION';

function getKuaikanSessionData() {
  try {
    const raw = PropertiesService.getScriptProperties().getProperty(KUAIKAN_PROP_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (e) {
    console.error('getKuaikanSessionData error:', e);
    return null;
  }
}

function getKuaikanAuthStatus() {
  const session = getKuaikanSessionData();
  if (!session || !session.cookie) {
    return {
      loggedIn: false,
      message: 'ยังไม่ได้เชื่อมต่อบัญชี KuaiKan',
      coinAlert: null,
      coinBalance: null,
      insufficientCoins: false,
      isVip: false,
      vipInfo: null
    };
  }

  const isVipRequired = Boolean(session.vipRequired || (session.coinAlert && session.coinAlert.vipRequired));
  const coinAlert = session.coinAlert || ((session.insufficientCoins || isVipRequired) ? {
    hasAlert: true,
    message: session.coinAlertMessage || (isVipRequired ? 'ตอนเป็น VIP Early Access ต้องมีสถานะสมาชิก KuaiKan VIP' : 'เหรียญ KuaiKan หมด หรือไม่เพียงพอสำหรับการปลดล็อคตอน VIP กรุณาเติมเหรียญ'),
    comicTitle: session.lastFailedComicTitle || '',
    chapterTitle: session.lastFailedChapterTitle || '',
    comicId: session.lastFailedComicId || '',
    requiredCoins: session.requiredCoins || null,
    currentBalance: session.coinBalance !== undefined ? session.coinBalance : 0,
    vipRequired: isVipRequired,
    timestamp: session.coinAlertTimestamp || session.updatedAt || new Date().toISOString()
  } : null);

  const isVip = Boolean(session.isVip || (session.vipInfo && session.vipInfo.isVip));

  return {
    loggedIn: true,
    updatedAt: session.updatedAt || '',
    isVip: isVip,
    vipInfo: session.vipInfo || null,
    user: session.user || null,
    walletDetails: session.walletDetails || null,
    walletSync: session.walletSync || null,
    cookie: session.cookie || '',
    cookiePreview: session.cookie.substring(0, 20) + '...',
    coinBalance: session.coinBalance !== undefined ? session.coinBalance : null,
    insufficientCoins: Boolean(session.insufficientCoins && (!coinAlert || !coinAlert.dismissed)),
    vipRequired: isVipRequired,
    coinAlert: coinAlert
  };
}

function setKuaikanCoinAlert(payload) {
  const session = getKuaikanSessionData() || {};
  const isVipRequired = Boolean(payload && payload.vipRequired);
  session.vipRequired = isVipRequired;
  session.insufficientCoins = payload && payload.outOfCoins !== undefined ? Boolean(payload.outOfCoins) : !isVipRequired;
  session.coinAlertMessage = (payload && payload.message) || (isVipRequired ? 'ตอนเป็น VIP Early Access (抢先看) ต้องมีสถานะสมาชิก KuaiKan VIP' : 'เหรียญ KuaiKan ไม่เพียงพอสำหรับการปลดล็อคตอน VIP กรุณาเติมเหรียญ');
  session.lastFailedComicTitle = (payload && (payload.comicTitle || payload.mangaName)) || '';
  session.lastFailedChapterTitle = (payload && (payload.chapterTitle || payload.title)) || '';
  session.lastFailedComicId = (payload && (payload.comicId || payload.comic_id)) || '';
  session.requiredCoins = payload && payload.requiredCoins !== undefined ? payload.requiredCoins : null;
  if (payload && payload.currentBalance !== undefined) {
    session.coinBalance = payload.currentBalance;
  }
  session.coinAlertTimestamp = new Date().toISOString();
  session.coinAlert = {
    hasAlert: true,
    message: session.coinAlertMessage,
    comicTitle: session.lastFailedComicTitle,
    chapterTitle: session.lastFailedChapterTitle,
    comicId: session.lastFailedComicId,
    requiredCoins: session.requiredCoins,
    currentBalance: session.coinBalance !== undefined ? session.coinBalance : 0,
    vipRequired: isVipRequired,
    timestamp: session.coinAlertTimestamp,
    dismissed: false
  };
  PropertiesService.getScriptProperties().setProperty(KUAIKAN_PROP_KEY, JSON.stringify(session));
  return { success: true, message: 'บันทึกสถานะแจ้งเตือนเรียบร้อยแล้ว', coinAlert: session.coinAlert };
}

function dismissKuaikanCoinAlert() {
  const session = getKuaikanSessionData();
  if (session) {
    session.insufficientCoins = false;
    session.vipRequired = false;
    if (session.coinAlert) {
      session.coinAlert.hasAlert = false;
      session.coinAlert.dismissed = true;
    }
    PropertiesService.getScriptProperties().setProperty(KUAIKAN_PROP_KEY, JSON.stringify(session));
  }
  return { success: true, message: 'ปิดการแจ้งเตือนเรียบร้อยแล้ว' };
}

function checkKuaikanWalletStatus() {
  const session = getKuaikanSessionData();
  if (!session || !session.cookie) {
    return { loggedIn: false, message: 'ยังไม่ได้เชื่อมต่อบัญชี KuaiKan' };
  }

  const nowIso = new Date().toISOString();
  let walletSync = {
    ok: false,
    checkedAt: nowIso,
    httpStatus: null,
    apiCode: null,
    error: '',
    accountKeys: [],
    source: 'h5_list'
  };

  try {
    // 1. ตรวจสอบยอดเหรียญ KK Coins และยอดเหรียญคงเหลือจาก API จริงของ KuaiKan
    const rechargeUrl = 'https://www.kuaikanmanhua.com/v2/kb/recharge_good/pc/h5_list';
    const rechargeRes = UrlFetchApp.fetch(rechargeUrl, {
      method: 'get',
      muteHttpExceptions: true,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Referer': 'https://www.kuaikanmanhua.com/webs/buykkb',
        'Cookie': session.cookie
      }
    });

    walletSync.httpStatus = rechargeRes.getResponseCode();
    if (walletSync.httpStatus !== 200) {
      walletSync.error = 'HTTP ' + walletSync.httpStatus;
    } else {
      let rData = null;
      let parseFailed = false;
      try {
        rData = JSON.parse(rechargeRes.getContentText());
      } catch (parseErr) {
        parseFailed = true;
        walletSync.error = 'Invalid JSON response';
      }
      if (!parseFailed) {
        walletSync.apiCode = rData && rData.code !== undefined ? rData.code : null;
        if (rData && rData.data && rData.data.user_account) {
          const acc = rData.data.user_account;
          walletSync.accountKeys = Object.keys(acc);
          const nonIos = parseFloat(acc.non_ios_balance) || 0;
          const presentRaw = acc.latest_present_balance !== undefined && acc.latest_present_balance !== null ? acc.latest_present_balance : acc.present_balance;
          const present = parseFloat(presentRaw) || 0;
          const ios = parseFloat(acc.ios_balance) || 0;
          session.coinBalance = nonIos + present;
          if (session.coinAlert && typeof session.coinAlert === 'object') {
            session.coinAlert.currentBalance = session.coinBalance;
          }
          session.walletDetails = {
            nonIosBalance: nonIos,
            presentBalance: present,
            iosBalance: ios,
            totalAvailable: nonIos + present
          };
          walletSync.ok = true;
          walletSync.error = '';
        } else {
          walletSync.error = (rData && (rData.message || rData.msg))
            ? ('API ' + (walletSync.apiCode !== null ? walletSync.apiCode + ': ' : '') + String(rData.message || rData.msg))
            : 'Missing data.user_account';
        }
      }
    }

    // 2. ตรวจสอบข้อมูลผู้ใช้ (Nickname, Avatar)
    const userUrl = 'https://www.kuaikanmanhua.com/v2/pweb/user_info/get';
    const userRes = UrlFetchApp.fetch(userUrl, {
      method: 'get',
      muteHttpExceptions: true,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        'Referer': 'https://www.kuaikanmanhua.com/',
        'Cookie': session.cookie
      }
    });
    if (userRes.getResponseCode() === 200) {
      const uData = JSON.parse(userRes.getContentText());
      if (uData && uData.data && uData.data.user_info) {
        session.user = uData.data.user_info;
      }
    }

    // 3. ตรวจสอบสถานะ VIP
    const vipUrl = 'https://www.kuaikanmanhua.com/v1/vip/pc/me';
    const vipRes = UrlFetchApp.fetch(vipUrl, {
      method: 'get',
      muteHttpExceptions: true,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Referer': 'https://www.kuaikanmanhua.com/',
        'Cookie': session.cookie
      }
    });
    if (vipRes.getResponseCode() === 200) {
      const vData = JSON.parse(vipRes.getContentText());
      if (vData && vData.data && vData.data.vip) {
        const rawVip = vData.data.vip;
        const vipType = parseInt(rawVip.vip_type !== undefined ? rawVip.vip_type : (rawVip.vipType || 0), 10);
        const remainedDays = parseInt(rawVip.remained_days !== undefined ? rawVip.remained_days : (rawVip.remainedDays || 0), 10);
        const isVip = Boolean(vipType > 0 || remainedDays > 0 || rawVip.is_vip || rawVip.isVip);

        // คำนวณหรือสกัดวันที่หมดอายุ (expireDate ในรูปแบบ DD/MM/YYYY)
        let expireDateStr = '';
        if (rawVip.expire_date || rawVip.expireDate) {
          expireDateStr = String(rawVip.expire_date || rawVip.expireDate);
        } else if (rawVip.expire_time || rawVip.expireTime || rawVip.end_time || rawVip.due_time) {
          let ts = parseInt(rawVip.expire_time || rawVip.expireTime || rawVip.end_time || rawVip.due_time, 10);
          if (ts < 10000000000) ts = ts * 1000;
          const d = new Date(ts);
          if (!isNaN(d.getTime())) {
            const day = String(d.getDate()).padStart(2, '0');
            const month = String(d.getMonth() + 1).padStart(2, '0');
            const year = d.getFullYear();
            expireDateStr = `${day}/${month}/${year}`;
          }
        }

        if (!expireDateStr && remainedDays > 0) {
          const expDate = new Date(Date.now() + remainedDays * 24 * 60 * 60 * 1000);
          const day = String(expDate.getDate()).padStart(2, '0');
          const month = String(expDate.getMonth() + 1).padStart(2, '0');
          const year = expDate.getFullYear();
          expireDateStr = `${day}/${month}/${year}`;
        }

        session.isVip = isVip;
        session.vipInfo = {
          isVip: isVip,
          vipType: isNaN(vipType) ? 0 : vipType,
          remainedDays: isNaN(remainedDays) ? 0 : remainedDays,
          expireDate: expireDateStr,
          raw: rawVip
        };
      }
    }

    // 4. จัดการสถานะ Alert เหรียญหมด
    if (session.coinBalance !== undefined && session.coinBalance <= 0) {
      session.insufficientCoins = true;
      if (!session.coinAlert || !session.coinAlert.hasAlert) {
        session.coinAlert = {
          hasAlert: true,
          message: 'เหรียญ KuaiKan หมด กรุณาเติมเหรียญเพื่อปลดล็อคตอน',
          currentBalance: 0,
          timestamp: new Date().toISOString(),
          dismissed: false
        };
      }
    } else if (session.coinBalance !== undefined && session.coinBalance > 0) {
      session.insufficientCoins = false;
      if (session.coinAlert && session.coinAlert.hasAlert && (!session.coinAlert.requiredCoins || session.coinBalance >= session.coinAlert.requiredCoins)) {
        session.coinAlert.hasAlert = false;
        session.coinAlert.dismissed = true;
      }
    }

    if (session.isVip) {
      session.vipRequired = false;
      if (session.coinAlert && session.coinAlert.vipRequired) {
        session.coinAlert.vipRequired = false;
      }
    }
    session.walletSync = walletSync;
    session.updatedAt = new Date().toISOString();

    PropertiesService.getScriptProperties().setProperty(KUAIKAN_PROP_KEY, JSON.stringify(session));
  } catch (err) {
    console.warn('checkKuaikanWalletStatus fetch error:', err);
    walletSync.ok = false;
    walletSync.error = String(err && err.message ? err.message : err);
    try {
      session.walletSync = walletSync;
      PropertiesService.getScriptProperties().setProperty(KUAIKAN_PROP_KEY, JSON.stringify(session));
    } catch (persistErr) {
      console.warn('checkKuaikanWalletStatus persist error:', persistErr);
    }
  }

  return getKuaikanAuthStatus();
}

/**
 * สั่งซื้อตอน KuaiKan เพื่อปลดล็อคตอน VIP อัตโนมัติด้วยเหรียญในระบบ
 */
function purchaseKuaikanChapter(payload) {
  try {
    if (!payload || !payload.comicId) {
      return { status: 'error', success: false, error: 'Missing comicId' };
    }
    const comicId = String(payload.comicId).trim();
    const session = getKuaikanSessionData();
    const testResult = testKuaikanLatestChapter(comicId, session ? session.cookie : null, { skipAutoPurchase: true });

    if (testResult && testResult.imagesCount > 1 && !testResult.isLocked) {
      return {
        status: 'success',
        success: true,
        message: 'ตอนนี้ปลดล็อคอยู่แล้ว',
        comicId: comicId,
        imagesCount: testResult.imagesCount,
        test: testResult
      };
    }

    return {
      status: 'locked',
      success: false,
      isLocked: true,
      comicId: comicId,
      message: 'ตอนติดล็อค กรุณาปลดล็อคผ่าน KuaiKan Auto-Purchaser (Playwright Headless)'
    };
  } catch (err) {
    console.error('purchaseKuaikanChapter error:', err);
    return { status: 'error', success: false, error: err.toString() };
  }
}

function clearKuaikanAuth() {
  PropertiesService.getScriptProperties().deleteProperty(KUAIKAN_PROP_KEY);
  return { success: true, message: 'ลบการเชื่อมต่อบัญชี KuaiKan เรียบร้อยแล้ว' };
}

/**
 * สร้าง WeChat QR Session จาก KuaiKan Web Login
 */
function getKuaikanQrSession() {
  try {
    const initUrl = 'https://www.kuaikanmanhua.com/v1/passport/login/pc/user_wechat_login?redirect_uri=' + 
      encodeURIComponent('https://www.kuaikanmanhua.com/webs/loginh') + '&mini_id=pckuaikan:0';
    
    const initRes = UrlFetchApp.fetch(initUrl, {
      method: 'get',
      followRedirects: false,
      muteHttpExceptions: true,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
      }
    });

    const headers = initRes.getAllHeaders();
    let loc = headers['Location'] || headers['location'];
    if (Array.isArray(loc)) loc = loc[0];

    let rawCookies = headers['Set-Cookie'] || headers['set-cookie'] || [];
    if (typeof rawCookies === 'string') rawCookies = [rawCookies];
    const cookies = rawCookies.map(function(c) { return c.split(';')[0].trim(); });

    if (!loc) {
      return { error: 'ไม่สามารถดึง Login URL จาก Kuaikan ได้' };
    }

    const stateMatch = loc.match(/state=([a-zA-Z0-9_\-]+)/);
    const state = stateMatch ? stateMatch[1] : '';

    const qrPageRes = UrlFetchApp.fetch(loc, {
      method: 'get',
      muteHttpExceptions: true,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
      }
    });

    const pageHtml = qrPageRes.getContentText();
    const uuidMatch = pageHtml.match(/\/connect\/qrcode\/([a-zA-Z0-9_\-]+)/) || pageHtml.match(/uuid=([a-zA-Z0-9_\-]+)/);
    const uuid = uuidMatch ? uuidMatch[1] : '';

    if (!uuid) {
      return { error: 'ไม่สามารถสกัด WeChat QR UUID ได้' };
    }

    return {
      success: true,
      uuid: uuid,
      state: state,
      cookies: cookies,
      qrUrl: 'https://open.weixin.qq.com/connect/qrcode/' + uuid
    };
  } catch (err) {
    console.error('getKuaikanQrSession error:', err);
    return { error: 'เกิดข้อผิดพลาดในการสร้าง QR Code: ' + err.toString() };
  }
}

/**
 * ตรวจสอบสถานะการสแกน QR Code (Polling WeChat)
 */
function checkKuaikanQrStatus(payload) {
  if (!payload || !payload.uuid) {
    return { error: 'Missing uuid' };
  }

  try {
    const pollUrl = 'https://long.open.weixin.qq.com/connect/l/qrconnect?uuid=' + payload.uuid + '&_=' + new Date().getTime();
    const pollRes = UrlFetchApp.fetch(pollUrl, {
      method: 'get',
      muteHttpExceptions: true,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
      }
    });

    const text = pollRes.getContentText();
    
    if (text.indexOf('408') !== -1) {
      return { status: 'waiting', message: 'รอการสแกน QR Code' };
    }
    if (text.indexOf('404') !== -1) {
      return { status: 'scanned', message: 'สแกนสำเร็จแล้ว กรุณากดยืนยันบน WeChat ในมือถือของคุณ' };
    }
    if (text.indexOf('405') !== -1) {
      const codeMatch = text.match(/wx_code\s*=\s*['"]([^'"]+)['"]/);
      const wxCode = codeMatch ? codeMatch[1] : '';
      if (!wxCode) {
        return { error: 'ยืนยันแล้วแต่ไม่พบ WeChat code' };
      }

      // ทำการแลก session ทันที
      return saveKuaikanAuth({
        code: wxCode,
        state: payload.state,
        cookies: payload.cookies || []
      });
    }
    if (text.indexOf('402') !== -1) {
      return { status: 'expired', message: 'QR Code หมดอายุ กรุณารีเฟรชเพื่อสแกนใหม่' };
    }
    if (text.indexOf('403') !== -1) {
      return { status: 'cancelled', message: 'ยกเลิกการเข้าสู่ระบบบนมือถือ' };
    }

    return { status: 'unknown', text: text.substring(0, 100) };
  } catch (e) {
    console.error('checkKuaikanQrStatus error:', e);
    return { error: e.toString() };
  }
}

/**
 * ตรวจสอบและแปลง URL ภาพ KuaiKan ให้เป็น Full HD บน f2.kkmh.com
 * โดยตรวจโครงสร้างโดเมน {subdomain}.kkmh.com/image/... และตัดพารามิเตอร์ Thumbnail ออก เพื่อป้องกัน 403 Forbidden
 */
function normalizeKuaikanImageUrl(url) {
  if (!url) return '';
  let u = String(url).trim().replace(/&amp;/g, '&');
  const match = u.match(/^https?:\/\/[a-zA-Z0-9-]+\.kkmh\.com\/image\/(.+)$/i);
  if (match) {
    let path = match[1];
    // ตัด thumbnail modifier (-t.w1280.jpg.h หรือ -w1280... หรือ query string) ออก เพื่อให้ได้ภาพ HD ต้นฉบับจาก f2.kkmh.com
    path = path.replace(/-t\.w\d+.*$/i, '').replace(/-w\d+.*$/i, '').split('?')[0];
    return 'https://f2.kkmh.com/image/' + path;
  }
  if (u.startsWith('/image/')) {
    let path = u.replace(/^\/image\//, '').replace(/-t\.w\d+.*$/i, '').replace(/-w\d+.*$/i, '').split('?')[0];
    return 'https://f2.kkmh.com/image/' + path;
  }
  return u;
}

/**
 * Regex แกะภาพจากโครงสร้าง HTML ของ KuaiKan:
 * รองรับทั้ง DOM (<div class="img-box">) และ Nuxt SSR State (<script>window.__NUXT__</script>)
 * ถอดรหัส Unicode Escape (\u002F) และตัดภาพแนะนำ/ภาพโฆษณาออก 100%
 */
function extractComicImagesFromHtml(html, comicId) {
  const urls = [];
  if (!html || typeof html !== 'string') return urls;
  if (!comicId) return urls;
  const targetId = String(comicId).trim();

  // 1. ถอดรหัส Unicode escape เช่น \u002F -> / และ \/ -> /
  const decodedHtml = html.replace(/\\u002F/gi, '/').replace(/\\\//g, '/');

  const seenKeys = {};

  // 2. Regex ค้นหาภาพตอนที่มี /image/c<targetId>/ หรือ /c<targetId>/
  // หมายเหตุ: อย่าตัด & ออก เพื่อให้เก็บ query string (?sign=...&t=...) ไว้สำหรับเป็น fallback CDN
  const targetRegex = new RegExp('https?:\\/\\/[^"\'\\s<>]*(?:kkmh\\.com)\\/image\\/c' + targetId + '\\/[^"\'\\s<>]+', 'gi');
  let match;
  while ((match = targetRegex.exec(decodedHtml)) !== null) {
    const rawUrl = match[0].replace(/&amp;/g, '&');
    // ข้ามภาพ thumbnail แนะนำ/โฆษณา (w640)
    if (rawUrl.indexOf('w640') !== -1) continue;

    // ดึงคีย์ภาพที่ไม่ซ้ำ เช่น uzBt0nZ2l
    const keyMatch = rawUrl.match(/\/image\/c\d+\/\d+\/([^.]+)/i);
    const key = keyMatch ? keyMatch[1] : rawUrl;
    if (!seenKeys[key]) {
      seenKeys[key] = true;
      urls.push(rawUrl);
    }
  }

  return urls;
}

/**
 * บันทึก Auth KuaiKan (จาก WeChat Code หรือกรอก Cookie ตรง หรือรับรายชื่อภาพจากหน้าเว็บ)
 */
function saveKuaikanAuth(payload) {
  let cookieHeader = '';

  if (payload.directCookie && payload.directCookie.trim()) {
    let raw = payload.directCookie.trim();
    if (raw.indexOf('=') === -1) {
      raw = 'connect.sid=' + raw;
    }
    cookieHeader = raw;
  } else if (payload.code && payload.state) {
    const cookies = payload.cookies || [];
    const checkUrl = 'https://www.kuaikanmanhua.com/v1/passport/login/pc/user_wechat_login_check?code=' + 
      encodeURIComponent(payload.code) + '&state=' + encodeURIComponent(payload.state);
    
    const res = UrlFetchApp.fetch(checkUrl, {
      method: 'get',
      followRedirects: false,
      muteHttpExceptions: true,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Referer': 'https://open.weixin.qq.com/',
        'Cookie': cookies.join('; ')
      }
    });

    const headers = res.getAllHeaders();
    let setCookies = headers['Set-Cookie'] || headers['set-cookie'] || [];
    if (typeof setCookies === 'string') setCookies = [setCookies];

    const allCookieParts = [].concat(cookies);
    setCookies.forEach(function(sc) {
      const part = sc.split(';')[0].trim();
      allCookieParts.push(part);
    });
    cookieHeader = allCookieParts.join('; ');
  }

  // หากมีการส่ง raw HTML จากแท็ก <div class="comicDetails"> หรือ <div class="imgList"> มา ให้ regex ดึงภาพอัตโนมัติ
  if (payload.html && typeof payload.html === 'string') {
    const extracted = extractComicImagesFromHtml(payload.html, payload.comicId);
    if (extracted.length > 0) {
      payload.images = extracted;
    }
  }

  if (!cookieHeader && (!payload.images || !payload.images.length)) {
    return { error: 'ไม่มี Cookie หรือ Session สำหรับบันทึก' };
  }

  // ทดสอบความถูกต้องและสิทธิ์ VIP (หากส่งรายชื่อภาพจากเบราว์เซอร์มาด้วย ใช้รายชื่อภาพนั้นได้เลย)
  let testRes = null;
  if (payload.images && Array.isArray(payload.images) && payload.images.length > 0) {
    const targetCid = String(payload.comicId || '').trim();
    // กรองเข้มงวด: ภาพตอนแท้จริงต้องมี /image/c<comicId>/ และต้องไม่เป็นภาพโฆษณา/ภาพแนะนำ (w640)
    const cleanImgs = payload.images
      .filter(function(u) {
        if (!u || typeof u !== 'string') return false;
        if (u.indexOf('w640') !== -1) return false;
        if (targetCid) {
          return u.indexOf('/image/c' + targetCid + '/') !== -1 || u.indexOf('/c' + targetCid + '/') !== -1;
        }
        return /\/image\/c\d+\//i.test(u);
      })
      .map(normalizeKuaikanImageUrl)
      .filter(Boolean);

    testRes = {
      success: cleanImgs.length > 0,
      comicId: payload.comicId || null,
      title: payload.title || '',
      topicTitle: payload.topicTitle || '',
      imagesCount: cleanImgs.length,
      isPay: true,
      isLocked: cleanImgs.length <= 1,
      isVipUnlocked: cleanImgs.length > 1,
      isLogin: true,
      sampleImages: cleanImgs.slice(0, 3),
      allImages: cleanImgs
    };
  } else {
    testRes = testKuaikanLatestChapter(payload.comicId || null, cookieHeader);
  }

  const sessionData = {
    cookie: cookieHeader || (getKuaikanSessionData() ? getKuaikanSessionData().cookie : ''),
    updatedAt: new Date().toISOString(),
    isVip: Boolean(testRes && testRes.imagesCount > 1),
    test: testRes
  };

  PropertiesService.getScriptProperties().setProperty(KUAIKAN_PROP_KEY, JSON.stringify(sessionData));

  // ดึงข้อมูล VIP & เหรียญจาก Server KuaiKan ทันทีหลังบันทึก Session
  try {
    checkKuaikanWalletStatus();
  } catch (wErr) {
    console.warn('Auto check wallet error in saveKuaikanAuth:', wErr);
  }

  const updatedAuth = getKuaikanAuthStatus();

  return {
    status: 'success',
    success: true,
    message: 'บันทึก Session KuaiKan เรียบร้อยแล้ว',
    session: updatedAuth,
    test: testRes
  };
}

/**
 * ทดสอบดึงข้อมูลตอนล่าสุดเพื่อเช็ค VIP และภาพที่ปลดล็อค
 */
function testKuaikanLatestChapter(comicId, overrideCookie, options) {
  try {
    const isExplicitId = Boolean(comicId);
    const targetComicId = isExplicitId ? String(comicId).trim() : null;
    let cookie = overrideCookie;
    const session = getKuaikanSessionData();
    if (!cookie) {
      cookie = session ? session.cookie : '';
    }

    if (cookie && cookie.indexOf('=') === -1) {
      cookie = 'connect.sid=' + cookie.trim();
    }

    let rawImages = [];
    let title = '';
    let topicTitle = '';
    let isPay = false;
    let isLogin = false;

    // ถ้าไม่มี comicId ส่งมา (เช่น กดทดสอบ connection จากหน้าเว็บ) ให้ใช้ targetComicId เป็น 855368 เพื่อทดสอบ
    const fetchComicId = targetComicId || '855368';

    // 1. ส่ง Web Scraping ไปดึง HTML ของตอนจาก KuaiKan โดยตรง (ใช้ Cookie ที่ล็อกอินไว้)
    try {
      const webUrl = 'https://www.kuaikanmanhua.com/webs/comic-next/' + fetchComicId;
      const webRes = UrlFetchApp.fetch(webUrl, {
        method: 'get',
        muteHttpExceptions: true,
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          'Referer': 'https://www.kuaikanmanhua.com/',
          'Cookie': cookie || ''
        }
      });
      const webHtml = webRes.getContentText();

      // สกัด Chapter Title และ Topic Title จากแท็ก <title> (เช่น 第366话 真真假假｜我！天命大反派漫画...)
      const titleTagMatch = webHtml.match(/<title>(.*?)<\/title>/i);
      if (titleTagMatch && titleTagMatch[1]) {
        const fullTitle = titleTagMatch[1];
        const parts = fullTitle.split('｜');
        if (parts.length > 0 && parts[0]) title = parts[0].trim();
        if (parts.length > 1 && parts[1]) topicTitle = parts[1].replace(/漫画.*$/, '').trim();
      }

      // สกัดภาพตอนแท้ทั้งหมดผ่าน extractComicImagesFromHtml
      const scrapedImgs = extractComicImagesFromHtml(webHtml, fetchComicId);
      if (scrapedImgs && scrapedImgs.length > 0) {
        rawImages = scrapedImgs;
        isLogin = true;
      }
    } catch (scrapeErr) {
      console.error('Direct web scraping error:', scrapeErr);
    }

    // 2. หาก Web Scraping ได้ภาพน้อยหรือไม่สำเร็จ ให้ Fallback ไปที่ API
    if (rawImages.length <= 1) {
      const url = 'https://api.kkmh.com/v2/comic/' + fetchComicId + '?is_preview=0';
      try {
        const res = UrlFetchApp.fetch(url, {
          method: 'get',
          muteHttpExceptions: true,
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
            'Referer': 'https://www.kuaikanmanhua.com/',
            'Cookie': cookie || ''
          }
        });
        const data = JSON.parse(res.getContentText());
        if (data && data.data) {
          const comic = data.data;
          if (!title) title = comic.title || '';
          if (!topicTitle) topicTitle = comic.topic ? comic.topic.title : '';
          isPay = Boolean(comic.selling_kk_currency);
          isLogin = Boolean(comic.is_login);
          const apiImgs = comic.comic_images || comic.images || [];
          if (apiImgs.length > 0) rawImages = apiImgs;
        }
      } catch (parseErr) {
        console.error('api.kkmh.com parse error:', parseErr);
      }
    }

    // 3. Fallback: ถ้าเป็นการทดสอบทั่วไปโดยไม่ระบุ comicId เท่านั้น ถึงจะใช้ session.test.allImages ที่ตรงกับ fetchComicId
    if (!isExplicitId && rawImages.length <= 1 && session && session.test && session.test.allImages && session.test.allImages.length > 1 && String(session.test.comicId) === fetchComicId) {
      rawImages = session.test.allImages;
      if (!title) title = session.test.title || '';
      if (!topicTitle) topicTitle = session.test.topicTitle || '';
    }

    // 4. กรองภาพ rawImages ให้มีเฉพาะภาพของ fetchComicId เท่านั้น (มี /image/c<fetchComicId>/ และไม่มี w640)
    rawImages = rawImages.filter(function(img) {
      const u = typeof img === 'string' ? img : (img.url1280 || img.url || img.rawUrl);
      if (!u || u.indexOf('w640') !== -1) return false;
      return u.indexOf('/image/c' + fetchComicId + '/') !== -1 || u.indexOf('/c' + fetchComicId + '/') !== -1;
    });

    const imagesCount = rawImages.length;
    const isLocked = imagesCount <= 1;

    // หาข้อมูลมังงะภาษาไทย
    const thaiInfo = getThaiMangaInfo(topicTitle || fetchComicId);
    const thaiMangaName = (thaiInfo && thaiInfo.manganame) ? thaiInfo.manganame : (topicTitle || ('Comic_' + fetchComicId));
    const mangaId = (thaiInfo && thaiInfo.mangaid) ? thaiInfo.mangaid : null;

    // หากระบุ comicId เจาะจง แล้วติดล็อคหรือไม่มีภาพ ให้ลอง Auto Purchase (ถ้ามีสิทธิ์) หรือแจ้งเตือนตามเงื่อนไขจริง
    if (isExplicitId && isLocked) {
      return {
        status: 'error',
        success: false,
        error: 'ตอนยังติดล็อค (ComicID: ' + targetComicId + ')',
        comicId: targetComicId,
        mangaId: mangaId,
        mangaName: thaiMangaName,
        thaiTitle: thaiMangaName,
        title: title || '',
        topicTitle: topicTitle || '',
        imagesCount: 0,
        isPay: isPay,
        isLocked: true,
        insufficientCoins: false,
        outOfCoins: false,
        isVipUnlocked: false,
        isLogin: isLogin,
        sampleImages: [],
        allImages: [],
        imageDetails: []
      };
    }

    const sampleImages = rawImages.slice(0, 3).map(function(img) {
      const raw = typeof img === 'string' ? img : (img.rawUrl || img.url1280 || img.url);
      return normalizeKuaikanImageUrl(raw);
    });

    const allNormalizedImages = rawImages.map(function(img) {
      const raw = typeof img === 'string' ? img : (img.rawUrl || img.url1280 || img.url);
      return normalizeKuaikanImageUrl(raw);
    });

    const imageDetails = rawImages.map(function(img) {
      const raw = typeof img === 'string' ? img : (img.rawUrl || img.url1280 || img.url);
      return {
        url: normalizeKuaikanImageUrl(raw),
        rawUrl: raw
      };
    });

    return {
      status: 'success',
      success: true,
      comicId: fetchComicId,
      mangaId: mangaId,
      mangaName: thaiMangaName,
      thaiTitle: thaiMangaName,
      title: title || '',
      topicTitle: topicTitle || '',
      imagesCount: imagesCount,
      isPay: isPay,
      isLocked: isLocked,
      isVipUnlocked: !isLocked,
      isLogin: isLogin,
      sampleImages: sampleImages,
      allImages: allNormalizedImages,
      imageDetails: imageDetails
    };
  } catch (e) {
    console.error('testKuaikanLatestChapter error:', e);
    return { status: 'error', success: false, error: e.toString() };
  }
}

/**
 * Root Folder ID ใน Google Drive สำหรับเก็บมังงะแปล: แปลจนเมื่อย
 * https://drive.google.com/drive/folders/1hA_5XjT1gLnzrAOFpT-COVfIbuSfVG6_
 */
const KUAIKAN_DRIVE_ROOT_FOLDER_ID = '1hA_5XjT1gLnzrAOFpT-COVfIbuSfVG6_';

/**
 * ค้นหาข้อมูลมังงะจากฐานข้อมูล Mangas โดยใช้ชื่อจีน, ID, หรือ URL
 * คืนค่า { mangaid, manganame (ชื่อไทย), originalname (ชื่อจีน) }
 */
function getThaiMangaInfo(identifier) {
  if (!identifier) {
    return { mangaid: null, manganame: '', originalname: '' };
  }
  try {
    const list = getMangaList();
    const cleanId = String(identifier).trim().toLowerCase();
    
    // 1. ค้นหาจาก mangaid ตรงๆ
    for (let i = 0; i < list.length; i++) {
      const m = list[i];
      if (String(m.mangaid) === cleanId) {
        return { mangaid: m.mangaid, manganame: m.manganame, originalname: m.originalname || '' };
      }
    }

    // 2. ค้นหาจาก originalname (ชื่อจีน เช่น 我！天命大反派)
    for (let i = 0; i < list.length; i++) {
      const m = list[i];
      if (m.originalname) {
        const orig = String(m.originalname).trim().toLowerCase();
        if (orig.indexOf(cleanId) !== -1 || cleanId.indexOf(orig) !== -1) {
          return { mangaid: m.mangaid, manganame: m.manganame, originalname: m.originalname };
        }
      }
    }

    // 3. ค้นหาจาก manganame (ชื่อไทย)
    for (let i = 0; i < list.length; i++) {
      const m = list[i];
      if (m.manganame) {
        const name = String(m.manganame).trim().toLowerCase();
        if (name.indexOf(cleanId) !== -1 || cleanId.indexOf(name) !== -1) {
          return { mangaid: m.mangaid, manganame: m.manganame, originalname: m.originalname || '' };
        }
      }
    }

    // 4. ค้นหาจาก originalurl หรือ slug
    for (let i = 0; i < list.length; i++) {
      const m = list[i];
      if (m.originalurl && m.originalurl.toLowerCase().indexOf(cleanId) !== -1) {
        return { mangaid: m.mangaid, manganame: m.manganame, originalname: m.originalname || '' };
      }
      if (m.slug && m.slug.toLowerCase().indexOf(cleanId) !== -1) {
        return { mangaid: m.mangaid, manganame: m.manganame, originalname: m.originalname || '' };
      }
    }
  } catch (e) {
    console.error('getThaiMangaInfo error:', e);
  }

  return { mangaid: null, manganame: String(identifier).trim(), originalname: String(identifier).trim() };
}

/**
 * ดึงหรือสร้างโครงสร้างโฟลเดอร์ใน Google Drive:
 * แปลจนเมื่อย (1hA_5XjT1gLnzrAOFpT-COVfIbuSfVG6_) / {ชื่อเรื่องภาษาไทย} / {เลขตอน}
 */
function getOrCreateChapterFolder(mangaName, chapterName) {
  let rootFolder;
  try {
    rootFolder = DriveApp.getFolderById(KUAIKAN_DRIVE_ROOT_FOLDER_ID);
  } catch (e) {
    console.warn('Cannot get folder by ID ' + KUAIKAN_DRIVE_ROOT_FOLDER_ID + ', searching by name:', e);
    const search = DriveApp.getFoldersByName('แปลจนเมื่อย');
    if (search.hasNext()) {
      rootFolder = search.next();
    } else {
      rootFolder = DriveApp.getRootFolder();
    }
  }

  // 1. ซับโฟลเดอร์ชื่อเรื่องภาษาไทยจากฐานข้อมูล
  const thaiInfo = getThaiMangaInfo(mangaName);
  const cleanMangaName = (thaiInfo.manganame || mangaName || 'Unknown_Manga').trim();

  let mangaFolder;
  const mangaFolders = rootFolder.getFoldersByName(cleanMangaName);
  if (mangaFolders.hasNext()) {
    mangaFolder = mangaFolders.next();
  } else {
    mangaFolder = rootFolder.createFolder(cleanMangaName);
  }

  // 2. ซับโฟลเดอร์เลขตอน (เช่น 第366话)
  let cleanChapterName = (chapterName || 'Chapter_Unknown').trim();
  if (!cleanChapterName.startsWith('第') && cleanChapterName.match(/^\d+$/)) {
    cleanChapterName = '第' + cleanChapterName + '话';
  }
  let chapterFolder;
  const chapterFolders = mangaFolder.getFoldersByName(cleanChapterName);
  if (chapterFolders.hasNext()) {
    chapterFolder = chapterFolders.next();
  } else {
    chapterFolder = mangaFolder.createFolder(cleanChapterName);
  }

  return chapterFolder;
}

/**
 * บันทึกไฟล์ภาพตอนที่เย็บแล้ว (20 หน้า/ไฟล์) ลง Google Drive
 * โครงสร้าง: แปลจนเมื่อย / {ชื่อเรื่อง} / {เลขตอน} / 001.webp
 */
function uploadChapterStitchedPart(payload) {
  try {
    if (!payload || !payload.base64Data) {
      return { error: 'ไม่มีข้อมูล base64Data' };
    }

    const thaiInfo = getThaiMangaInfo(payload.mangaId || payload.mangaName || '');
    const thaiMangaName = thaiInfo.manganame || payload.mangaName || 'Unknown_Manga';
    const mangaId = payload.mangaId || thaiInfo.mangaid || '';
    const chapter = payload.chapter || 'Chapter_Unknown';
    const partIndex = payload.partIndex || 1;
    const totalParts = payload.totalParts || 1;
    const fileName = payload.fileName || (String(partIndex).padStart(3, '0') + '.webp');
    const mimeType = payload.mimeType || 'image/webp';

    // 1. Get Destination Folder (แปลจนเมื่อย / {ชื่อไทย} / {chapter})
    const targetFolder = getOrCreateChapterFolder(thaiMangaName, chapter);
    const folderUrl = targetFolder.getUrl();

    // 2. Decode base64
    let rawBase64 = payload.base64Data;
    if (rawBase64.indexOf('base64,') !== -1) {
      rawBase64 = rawBase64.split('base64,')[1];
    }
    const decodedBytes = Utilities.base64Decode(rawBase64);
    const blob = Utilities.newBlob(decodedBytes, mimeType, fileName);

    // 3. ล้างไฟล์เก่าออก หากเป็นการเริ่มต้นอัปโหลดส่วนแรก (partIndex === 1 หรือ clearFolder: true)
    if (payload.clearFolder || partIndex === 1) {
      const allFiles = targetFolder.getFiles();
      while (allFiles.hasNext()) {
        try {
          allFiles.next().setTrashed(true);
        } catch (trashErr) {}
      }
    } else {
      const existing = targetFolder.getFilesByName(fileName);
      while (existing.hasNext()) {
        try {
          existing.next().setTrashed(true);
        } catch (trashErr) {}
      }
    }

    // 4. Save file
    const createdFile = targetFolder.createFile(blob);
    const fileUrl = createdFile.getUrl();

    // 5. If last part, auto add/update WorkQueue (ข้ามหากเป็นการทดสอบ หรือกำหนด skipQueue: true)
    let queueRes = null;
    const shouldAddToQueue = payload.isLastPart && payload.mangaId && !payload.skipQueue && !payload.isTest;
    if (shouldAddToQueue) {
      try {
        const uploaderName = payload.uploadername || 'Apt';
        const uploadStatus = payload.uploadstatus || 'เสร็จแล้ว';
        const rawWorkLink = payload.worklink || ('[อัป Raw] ' + folderUrl);
        const workLink = rawWorkLink.startsWith('[อัป Raw]') ? rawWorkLink : ('[อัป Raw] ' + rawWorkLink);
        const rawChapterTitle = String(payload.chapterTitle || payload.chaptertitle || chapter || '').trim();
        const extractedChap = extractChapterNumberFromTitle(String(chapter || ''));
        const cleanChapter = (extractedChap !== null && !isNaN(extractedChap))
          ? String(extractedChap)
          : ((String(chapter || '').match(/(\d+(?:\.\d+)?)/) || [])[1] || '0');

        // ตรวจสอบข้อมูลมังงะจาก getMangaList() หรือ mangaId
        const mangaList = getMangaList();
        const manga = mangaList.find(m => String(m.mangaid) === String(payload.mangaId));
        const isExtractNeeded = manga && (manga.needsextract === true || String(manga.needsextract).toLowerCase() === 'true');
        const defaultExtractStatus = isExtractNeeded ? (payload.extractstatus || 'รอเริ่ม') : 'skip';

        // ตรวจสอบว่ามีคิวงานของ mangaId และ chaptertitle (หรือ chapter เดิมกรณีแถวเก่า) นี้อยู่แล้วหรือไม่
        const existingQueue = getWorkQueue(true);
        const rawTitleKey = normalizeChapterTitleKey_(rawChapterTitle);
        const existingItem = existingQueue.find(q => {
          if (String(q.mangaid) !== String(payload.mangaId)) return false;
          const qTitleKey = normalizeChapterTitleKey_(q.chaptertitle || q.chapterTitle);
          if (qTitleKey && rawTitleKey) return qTitleKey === rawTitleKey;
          return !qTitleKey && String(q.chapter).trim() === cleanChapter;
        });

        if (existingItem && existingItem.queueid) {
          let currentLink = existingItem.worklink || '';
          let links = currentLink.toString().split('\n').filter(l => l.trim());
          links = links.filter(l => !l.startsWith('[อัป Raw]'));
          links.push(workLink);
          const finalWorkLink = links.join('\n');

          const updateObj = {
            uploadstatus: uploadStatus,
            uploadername: uploaderName,
            worklink: finalWorkLink,
            chaptertitle: rawChapterTitle,
            note: payload.note || ('KuaiKan VIP Concat รวมเป็น ' + totalParts + ' หน้า ลง แปลจนเมื่อย')
          };

          // หากมังงะนั้นไม่ได้ติ๊ก needsextract และสถานะดึงคำเดิมยังเป็น 'รอเริ่ม' หรือยังไม่ได้ทำ/ว่าง ให้เซ็ตเป็น 'skip' ด้วย
          if (!isExtractNeeded) {
            const curExStatus = existingItem.extractstatus ? String(existingItem.extractstatus).trim() : '';
            if (!curExStatus || curExStatus === 'รอเริ่ม') {
              updateObj.extractstatus = 'skip';
            }
          }

          queueRes = updateFullQueueItem(existingItem.queueid, updateObj);
        } else {
          queueRes = addQueue({
            mangaid: payload.mangaId,
            chapter: cleanChapter,
            chaptertitle: rawChapterTitle,
            uploadstatus: uploadStatus,
            uploadername: uploaderName,
            worklink: workLink,
            note: payload.note || ('KuaiKan VIP Concat รวมเป็น ' + totalParts + ' หน้า ลง แปลจนเมื่อย'),
            extractstatus: payload.extractstatus || 'skip',
            extractorname: 'kikkuk',
            source: 'raw_tracker'
          });
        }

        // Step 2: ดึงคำออโต้ (Trigger GitHub Actions Manga OCR Pipeline)
        try {
          const targetFolderId = targetFolder.getId();
          console.log('Auto-triggering Step 2 (ดึงคำออโต้) for folder:', targetFolderId);
          triggerMangaOcrWorkflow({
            folderId: targetFolderId,
            mangaName: thaiMangaName,
            chapterNum: cleanChapter,
            lang: 'ch'
          });
        } catch (ocrErr) {
          console.warn('Auto-trigger OCR error in uploadChapterStitchedPart:', ocrErr);
        }
      } catch (qe) {
        console.warn('Auto add/update WorkQueue error in uploadChapterStitchedPart:', qe);
      }
    }

    return {
      success: true,
      partIndex: partIndex,
      totalParts: totalParts,
      fileName: fileName,
      fileUrl: fileUrl,
      folderUrl: folderUrl,
      folderName: targetFolder.getName(),
      queueAdded: Boolean(queueRes)
    };
  } catch (err) {
    console.error('uploadChapterStitchedPart error:', err);
    return { error: err.toString() };
  }
}

/**
 * ดาวน์โหลดตอนจาก KuaiKan ลง Google Drive และเพิ่มเข้าคิวงาน
 * โครงสร้าง: แปลจนเมื่อย (1hA_5XjT1gLnzrAOFpT-COVfIbuSfVG6_) / {ชื่อเรื่อง} / {เลขตอน} / {001.webp...}
 */
function downloadKuaikanChapterToDrive(payload) {
  try {
    const comicId = (payload && payload.comicId) || 855368;
    const mangaId = (payload && payload.mangaId) || '';
    const chapter = (payload && payload.chapter) || '第366话';
    const mangaName = (payload && payload.mangaName) || '我！天命大反派';

    const session = getKuaikanSessionData();
    let cookieHeader = session ? session.cookie : '';
    if (cookieHeader && cookieHeader.indexOf('=') === -1) {
      cookieHeader = 'connect.sid=' + cookieHeader.trim();
    }

    const testRes = testKuaikanLatestChapter(comicId, cookieHeader);
    
    // Priority 1: Check if session has stored allImages from client sync
    let rawImages = [];
    if (session && session.test && session.test.allImages && session.test.allImages.length > 1) {
      rawImages = session.test.allImages;
    }

    // 1. Google Drive Folder: แปลจนเมื่อย / {mangaName} / {chapter}
    const cleanChapter = chapter.startsWith('第') ? chapter : ('第' + chapter + '话');
    const targetFolder = getOrCreateChapterFolder(mangaName, cleanChapter);
    const folderUrl = targetFolder.getUrl();

    // 2. Fetch all raw image URLs if not already available
    if (!rawImages.length) {
      const url = 'https://api.kkmh.com/v2/comic/' + comicId + '?is_preview=0';
      const res = UrlFetchApp.fetch(url, {
        method: 'get',
        muteHttpExceptions: true,
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          'Referer': 'https://www.kuaikanmanhua.com/',
          'Cookie': cookieHeader
        }
      });

      try {
        const data = JSON.parse(res.getContentText());
        if (data && data.data) {
          rawImages = data.data.comic_images || data.data.images || [];
        }
      } catch (e) {}
    }

    if (!rawImages.length && testRes && testRes.sampleImages) {
      rawImages = testRes.sampleImages;
    }

    if (!rawImages.length) {
      return { error: 'ไม่พบภาพต้นฉบับ หรือตอนยังถูกล็อคอยู่ (VIP ยังไม่ active)' };
    }

    const downloadLimit = rawImages.length;
    let downloadedCount = 0;

    for (let i = 0; i < downloadLimit; i++) {
      const imgItem = rawImages[i];
      let rawFallback = typeof imgItem === 'object' ? (imgItem.rawUrl || imgItem.url1280 || imgItem.url) : imgItem;
      let imgUrl = typeof imgItem === 'string' ? imgItem : (imgItem.url1280 || imgItem.url || imgItem.rawUrl);
      if (!imgUrl) continue;
      imgUrl = normalizeKuaikanImageUrl(imgUrl);

      const candidateUrls = [imgUrl];
      if (rawFallback && rawFallback !== imgUrl && candidateUrls.indexOf(rawFallback) === -1) {
        candidateUrls.push(rawFallback);
      }

      let downloaded = false;
      for (let cIdx = 0; cIdx < candidateUrls.length && !downloaded; cIdx++) {
        const currentUrl = candidateUrls[cIdx];
        for (let attempt = 1; attempt <= 2; attempt++) {
          try {
            const imgRes = UrlFetchApp.fetch(currentUrl, {
              headers: { 'Referer': 'https://www.kuaikanmanhua.com/' },
              muteHttpExceptions: true
            });
            if (imgRes.getResponseCode() === 200) {
              const blob = imgRes.getBlob();
              const ext = currentUrl.indexOf('.webp') !== -1 ? '.webp' : (currentUrl.indexOf('.png') !== -1 ? '.png' : '.jpg');
              const filename = String(i + 1).padStart(3, '0') + ext;
              blob.setName(filename);
              targetFolder.createFile(blob);
              downloadedCount++;
              downloaded = true;
              break;
            }
          } catch (err) {
            if (attempt === 2 && cIdx === candidateUrls.length - 1) {
              console.error('Image download error at ' + i + ':', err);
            }
            Utilities.sleep(400);
          }
        }
      }
    }

    // 3. Auto add to Queue (ข้ามหากเป็นการทดสอบ หรือกำหนด skipQueue: true)
    let queueRes = null;
    if (mangaId && !payload.skipQueue && !payload.isTest) {
      try {
        const uploaderName = (payload && payload.uploadername) || 'Apt';
        const uploadStatus = (payload && payload.uploadstatus) || 'เสร็จแล้ว';
        const rawWorkLink = (payload && payload.worklink) || ('[อัป Raw] ' + folderUrl);
        const workLink = rawWorkLink.startsWith('[อัป Raw]') ? rawWorkLink : ('[อัป Raw] ' + rawWorkLink);
        const rawChapterTitle = String(payload.chapterTitle || payload.chaptertitle || chapter || '').trim();
        const extractedChap = extractChapterNumberFromTitle(String(chapter || ''));
        const cleanChapter = (extractedChap !== null && !isNaN(extractedChap))
          ? String(extractedChap)
          : ((String(chapter || '').match(/(\d+(?:\.\d+)?)/) || [])[1] || '366');

        // ตรวจสอบข้อมูลมังงะจาก getMangaList() หรือ mangaId
        const mangaList = getMangaList();
        const manga = mangaList.find(m => String(m.mangaid) === String(mangaId));
        const isExtractNeeded = manga && (manga.needsextract === true || String(manga.needsextract).toLowerCase() === 'true');
        const defaultExtractStatus = isExtractNeeded ? ((payload && payload.extractstatus) || 'รอเริ่ม') : 'skip';

        // ตรวจสอบว่ามีคิวงานของ mangaId และ chaptertitle (หรือ chapter เดิมกรณีแถวเก่า) นี้อยู่แล้วหรือไม่
        const existingQueue = getWorkQueue(true);
        const rawTitleKey = normalizeChapterTitleKey_(rawChapterTitle);
        const existingItem = existingQueue.find(q => {
          if (String(q.mangaid) !== String(mangaId)) return false;
          const qTitleKey = normalizeChapterTitleKey_(q.chaptertitle || q.chapterTitle);
          if (qTitleKey && rawTitleKey) return qTitleKey === rawTitleKey;
          return !qTitleKey && String(q.chapter).trim() === cleanChapter;
        });

        if (existingItem && existingItem.queueid) {
          let currentLink = existingItem.worklink || '';
          let links = currentLink.toString().split('\n').filter(l => l.trim());
          links = links.filter(l => !l.startsWith('[อัป Raw]'));
          links.push(workLink);
          const finalWorkLink = links.join('\n');

          const updateObj = {
            uploadstatus: uploadStatus,
            uploadername: uploaderName,
            worklink: finalWorkLink,
            chaptertitle: rawChapterTitle,
            note: (payload && payload.note) || ('Auto KuaiKan VIP DL (ตอน: ' + (testRes ? testRes.title : chapter) + ') ลง แปลจนเมื่อย')
          };

          if (!isExtractNeeded) {
            const curExStatus = existingItem.extractstatus ? String(existingItem.extractstatus).trim() : '';
            if (!curExStatus || curExStatus === 'รอเริ่ม') {
              updateObj.extractstatus = 'skip';
            }
          }

          queueRes = updateFullQueueItem(existingItem.queueid, updateObj);
        } else {
          queueRes = addQueue({
            mangaid: mangaId,
            chapter: cleanChapter,
            chaptertitle: rawChapterTitle,
            uploadstatus: uploadStatus,
            uploadername: uploaderName,
            worklink: workLink,
            note: (payload && payload.note) || ('Auto KuaiKan VIP DL (ตอน: ' + (testRes ? testRes.title : chapter) + ') ลง แปลจนเมื่อย'),
            extractstatus: (payload && payload.extractstatus) || 'skip',
            extractorname: 'kikkuk',
            source: 'raw_tracker'
          });
        }

        // Step 2: ดึงคำออโต้ (Trigger GitHub Actions Manga OCR Pipeline)
        try {
          const targetFolderId = targetFolder.getId();
          console.log('Auto-triggering Step 2 (ดึงคำออโต้) for folder:', targetFolderId);
          triggerMangaOcrWorkflow({
            folderId: targetFolderId,
            mangaName: thaiMangaName,
            chapterNum: cleanChapter,
            lang: 'ch'
          });
        } catch (ocrErr) {
          console.warn('Auto-trigger OCR error in downloadKuaikanChapterToDrive:', ocrErr);
        }
      } catch (qe) {
        console.warn('Auto add/update Queue error in downloadKuaikanChapterToDrive:', qe);
      }
    }

    return {
      success: true,
      comicId: comicId,
      title: testRes ? testRes.title : chapter,
      totalImages: rawImages.length,
      downloadedCount: downloadedCount,
      folderUrl: folderUrl,
      folderName: targetFolder.getName(),
      queueAdded: Boolean(queueRes)
    };
  } catch (err) {
    console.error('downloadKuaikanChapterToDrive error:', err);
    return { error: err.toString() };
  }
}

// ==============================================================================
// THUNDERSCANS EN (en-thunderscans.com) CONNECTOR & SCRAPER
// ==============================================================================

const THUNDERSCANS_PROP_KEY = 'THUNDERSCANS_SESSION';

function parseThunderscansCookieMeta(cookieStr, nowMs) {
  const raw = String(cookieStr || '').trim();
  const now = typeof nowMs === 'number' ? nowMs : Date.now();
  const loggedInMatch = raw.match(/wordpress_logged_in_[^=;\s]+=([^;\s]+)/i);
  const secMatch = raw.match(/wordpress_sec_[^=;\s]+=([^;\s]+)/i);
  const hasLoggedIn = Boolean(loggedInMatch);
  const hasSec = Boolean(secMatch);
  let username = '';
  let cookieExpiresAt = '';
  let cookieRemainedDays = null;
  let cookieExpiredByTime = false;

  if (loggedInMatch && loggedInMatch[1]) {
    let decoded = loggedInMatch[1];
    try {
      decoded = decodeURIComponent(decoded);
    } catch (e) {}
    const parts = decoded.split('|');
    if (parts[0]) username = String(parts[0]).trim();
    const expSec = parseInt(parts[1], 10);
    if (!isNaN(expSec) && expSec > 1000000000) {
      const expMs = expSec * 1000;
      cookieExpiresAt = new Date(expMs).toISOString();
      cookieRemainedDays = Math.ceil((expMs - now) / (24 * 60 * 60 * 1000));
      cookieExpiredByTime = expMs <= now;
    }
  }

  return {
    hasLoggedIn: hasLoggedIn,
    hasSec: hasSec,
    username: username,
    cookieExpiresAt: cookieExpiresAt,
    cookieRemainedDays: cookieRemainedDays,
    cookieExpiredByTime: cookieExpiredByTime
  };
}

function parseThunderscansWalletHtml(html, cookieMeta) {
  const body = String(html || '');
  if (
    body.indexOf('cf-browser-verification') !== -1 ||
    body.indexOf('Just a moment...') !== -1 ||
    body.indexOf('Attention Required! | Cloudflare') !== -1
  ) {
    return { ok: false, error: 'Cloudflare challenge', cookieValid: null, coinBalance: null };
  }

  let coinBalance = null;
  const coinMatch = body.match(/class=["'][^"']*coins-num[^"']*["'][^>]*>\s*([\d,]+)/i);
  if (coinMatch && coinMatch[1]) {
    const parsed = parseInt(coinMatch[1].replace(/,/g, ''), 10);
    if (!isNaN(parsed)) coinBalance = parsed;
  }

  const hasLogout = /wp-login\.php\?action=logout|action=logout/i.test(body);
  const uname = cookieMeta && cookieMeta.username ? cookieMeta.username : '';
  const hasUsername = Boolean(uname && body.indexOf(uname) !== -1);
  const cookieValid = Boolean(hasLogout || hasUsername || coinBalance !== null);

  return {
    ok: true,
    cookieValid: cookieValid,
    coinBalance: coinBalance,
    username: uname
  };
}

function getThunderscansSession() {
  try {
    const raw = PropertiesService.getScriptProperties().getProperty(THUNDERSCANS_PROP_KEY);
    if (!raw) {
      return {
        loggedIn: false,
        cookie: '',
        coinBalance: null,
        cookieValid: false,
        cookieExpired: false,
        hasLoggedIn: false,
        hasSec: false,
        message: 'ยังไม่มี Cookie Session ของ ThunderScans'
      };
    }
    const session = JSON.parse(raw);
    const cookie = session.cookie || '';
    if (!cookie) {
      return {
        loggedIn: false,
        cookie: '',
        coinBalance: null,
        cookieValid: false,
        cookieExpired: false,
        hasLoggedIn: false,
        hasSec: false,
        message: 'ยังไม่มี Cookie Session ของ ThunderScans'
      };
    }
    const meta = parseThunderscansCookieMeta(cookie);
    const hasExplicitValid = typeof session.cookieValid === 'boolean';
    const cookieValid = meta.hasLoggedIn
      ? (!meta.cookieExpiredByTime && (hasExplicitValid ? session.cookieValid : true))
      : false;
    const cookieExpired = !meta.hasLoggedIn || meta.cookieExpiredByTime || (hasExplicitValid && session.cookieValid === false);

    return {
      loggedIn: true,
      cookie: cookie,
      updatedAt: session.updatedAt || '',
      isGoogleLoggedIn: meta.hasLoggedIn,
      hasLoggedIn: meta.hasLoggedIn,
      hasSec: meta.hasSec,
      username: session.username || meta.username || '',
      cookieExpiresAt: meta.cookieExpiresAt,
      cookieRemainedDays: meta.cookieRemainedDays,
      cookieValid: cookieValid,
      cookieExpired: cookieExpired,
      coinBalance: typeof session.coinBalance === 'number' ? session.coinBalance : null,
      walletSync: session.walletSync || null,
      cookiePreview: cookie.length > 30 ? cookie.substring(0, 30) + '...' : cookie,
      lastChapterUrl: session.lastChapterUrl || '',
      message: cookieExpired
        ? 'Cookie ThunderScans หมดอายุหรือไม่ครบ (กรุณาซิงก์ใหม่ผ่าน Extension)'
        : 'Cookie บัญชี en-thunderscans.com พร้อมใช้งาน'
    };
  } catch (e) {
    console.error('getThunderscansSession error:', e);
    return { loggedIn: false, error: e.toString() };
  }
}

function checkThunderscansWalletStatus() {
  const checkedAt = new Date().toISOString();
  try {
    const raw = PropertiesService.getScriptProperties().getProperty(THUNDERSCANS_PROP_KEY);
    if (!raw) return getThunderscansSession();
    const session = JSON.parse(raw);
    const cookie = String(session.cookie || '').trim();
    if (!cookie) return getThunderscansSession();

    const meta = parseThunderscansCookieMeta(cookie);
    if (!meta.hasLoggedIn) {
      session.cookieValid = false;
      session.walletSync = {
        ok: false,
        httpStatus: null,
        error: 'ไม่พบ wordpress_logged_in_* ใน Cookie',
        checkedAt: checkedAt
      };
      PropertiesService.getScriptProperties().setProperty(THUNDERSCANS_PROP_KEY, JSON.stringify(session));
      return getThunderscansSession();
    }

    const resp = UrlFetchApp.fetch('https://en-thunderscans.com/', {
      method: 'get',
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Cookie': cookie
      },
      muteHttpExceptions: true,
      followRedirects: true
    });
    const httpStatus = resp.getResponseCode();
    const html = resp.getContentText();

    if (httpStatus !== 200) {
      session.walletSync = {
        ok: false,
        httpStatus: httpStatus,
        error: 'HTTP ' + httpStatus,
        checkedAt: checkedAt
      };
    } else {
      const parsed = parseThunderscansWalletHtml(html, meta);
      if (!parsed.ok) {
        session.walletSync = {
          ok: false,
          httpStatus: httpStatus,
          error: parsed.error || 'Parse failed',
          checkedAt: checkedAt
        };
      } else {
        session.cookieValid = parsed.cookieValid;
        if (parsed.username) session.username = parsed.username;
        if (typeof parsed.coinBalance === 'number') {
          session.coinBalance = parsed.coinBalance;
        }
        session.walletSync = {
          ok: true,
          httpStatus: httpStatus,
          checkedAt: checkedAt
        };
      }
    }

    PropertiesService.getScriptProperties().setProperty(THUNDERSCANS_PROP_KEY, JSON.stringify(session));
  } catch (err) {
    console.warn('checkThunderscansWalletStatus error:', err);
    try {
      const raw = PropertiesService.getScriptProperties().getProperty(THUNDERSCANS_PROP_KEY);
      if (raw) {
        const session = JSON.parse(raw);
        session.walletSync = {
          ok: false,
          httpStatus: null,
          error: err.toString(),
          checkedAt: checkedAt
        };
        PropertiesService.getScriptProperties().setProperty(THUNDERSCANS_PROP_KEY, JSON.stringify(session));
      }
    } catch (e2) {}
  }
  return getThunderscansSession();
}

function saveThunderscansSession(cookie) {
  try {
    let cookieStr = '';
    let chapterUrl = '';
    let images = [];
    let title = '';

    if (typeof cookie === 'string') {
      cookieStr = cookie;
    } else if (cookie && typeof cookie === 'object') {
      cookieStr = cookie.cookie || cookie.directCookie || '';
      chapterUrl = cookie.chapterUrl || '';
      images = cookie.images || [];
      title = cookie.title || '';
    }

    cookieStr = (cookieStr || '').trim();
    if (!cookieStr && (!images || images.length === 0)) {
      return { error: 'ไม่มี Cookie หรือข้อมูลสำหรับบันทึก' };
    }

    let existingSession = null;
    try {
      const existingRaw = PropertiesService.getScriptProperties().getProperty(THUNDERSCANS_PROP_KEY);
      if (existingRaw) existingSession = JSON.parse(existingRaw);
    } catch (e) {}

    const existingCookie = existingSession && typeof existingSession.cookie === 'string' ? existingSession.cookie.trim() : '';
    const existingHasWp = existingCookie.indexOf('wordpress_logged_in') !== -1;
    const incomingHasWp = cookieStr.indexOf('wordpress_logged_in') !== -1;
    const preservedExisting = Boolean(!cookieStr || (!incomingHasWp && existingHasWp));
    const effectiveCookie = preservedExisting ? existingCookie : cookieStr;

    const sessionData = {
      cookie: effectiveCookie,
      isGoogleLoggedIn: Boolean(effectiveCookie.indexOf('wordpress_logged_in') !== -1),
      updatedAt: new Date().toISOString(),
      lastChapterUrl: chapterUrl || (existingSession && existingSession.lastChapterUrl) || ''
    };

    if (preservedExisting && existingSession) {
      if (typeof existingSession.coinBalance === 'number') sessionData.coinBalance = existingSession.coinBalance;
      if (typeof existingSession.cookieValid === 'boolean') sessionData.cookieValid = existingSession.cookieValid;
      if (existingSession.username) sessionData.username = existingSession.username;
      if (existingSession.walletSync) sessionData.walletSync = existingSession.walletSync;
    }

    if (images && images.length > 0) {
      sessionData.cachedImages = images;
      sessionData.cachedTitle = title;
    }

    PropertiesService.getScriptProperties().setProperty(THUNDERSCANS_PROP_KEY, JSON.stringify(sessionData));

    return {
      success: true,
      message: 'บันทึก Cookie Session ของ ThunderScans เรียบร้อยแล้ว',
      cookiePreview: effectiveCookie.length > 30 ? effectiveCookie.substring(0, 30) + '...' : effectiveCookie,
      updatedAt: sessionData.updatedAt,
      isGoogleLoggedIn: sessionData.isGoogleLoggedIn,
      imagesCount: images ? images.length : 0
    };
  } catch (err) {
    console.error('saveThunderscansSession error:', err);
    return { error: err.toString() };
  }
}

function clearThunderscansSession() {
  PropertiesService.getScriptProperties().deleteProperty(THUNDERSCANS_PROP_KEY);
  return { success: true, message: 'ลบ Cookie Session ของ ThunderScans เรียบร้อยแล้ว' };
}

// Aliases for compatibility
function getThunderScansSessionData() {
  try {
    const raw = PropertiesService.getScriptProperties().getProperty(THUNDERSCANS_PROP_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (e) {
    console.error('getThunderScansSessionData error:', e);
    return null;
  }
}

function getThunderScansAuthStatus() {
  return getThunderscansSession();
}

function saveThunderScansAuth(payload) {
  return saveThunderscansSession(payload);
}

function clearThunderScansAuth() {
  return clearThunderscansSession();
}

function testThunderScansChapter(chapterUrl, overrideCookie) {
  return testThunderscansChapter(chapterUrl, overrideCookie);
}

function testThunderscansChapter(chapterUrl, overrideCookie) {
  try {
    const targetUrl = (chapterUrl || '').trim() ||
      'https://en-thunderscans.com/the-clans-failure-is-a-former-continental-champion-chapter-62/';

    let cookie = overrideCookie;
    if (!cookie) {
      const session = getThunderscansSession();
      if (session && session.cookie) {
        cookie = session.cookie;
      }
    }

    const headers = {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
      'Referer': 'https://en-thunderscans.com/'
    };
    if (cookie) {
      headers['Cookie'] = cookie;
    }

    let html = '';
    try {
      const resp = UrlFetchApp.fetch(targetUrl, {
        method: 'get',
        muteHttpExceptions: true,
        headers: headers
      });
      html = resp.getContentText();
    } catch (fetchErr) {
      console.warn('testThunderscansChapter UrlFetchApp error:', fetchErr);
      return {
        status: 'error',
        error: 'Fetch failed: ' + fetchErr.toString()
      };
    }

    // Extract title from <title> or h1.entry-title or h1
    let title = '';
    const h1Match = html.match(/<h1[^>]*class=["'][^"']*(?:entry-title|lock-title)[^"']*["'][^>]*>([\s\S]*?)<\/h1>/i) ||
                    html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
    if (h1Match) {
      title = h1Match[1].replace(/<[^>]+>/g, '').trim();
    }
    if (!title) {
      const titleMatch = html.match(/<title>([\s\S]*?)<\/title>/i);
      if (titleMatch) {
        title = titleMatch[1].trim();
        title = title.replace(/\s*[-–]\s*Thunderscans.*$/i, '').trim();
      }
    }
    if (title) {
      title = title.replace(/&#8211;/g, '-').replace(/&#8217;/g, "'").replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"');
    }

    // Extract post_id
    let postId = null;
    const postIdMatch = html.match(/class=["'][^"']*post-(\d+)[^"']*["']/i) ||
                        html.match(/data-id=["'](\d+)["']/i) ||
                        html.match(/["']?post_id["']?\s*:\s*(\d+)/i);
    if (postIdMatch) {
      postId = parseInt(postIdMatch[1], 10);
    }

    // Check lock indicators (e.g. "This chapter is locked" or countdown timer or buy button)
    const hasLockIndicator = /chapter\s+is\s+locked|lock-status|buy\s+chapter|countdown|coin-amount/i.test(html);

    // Extract ts_reader.run({...}) JSON payload
    let tsReader = null;
    const tsMatch = html.match(/ts_reader\.run\s*\(\s*(\{[\s\S]*?\})\s*\)\s*;/);
    if (tsMatch) {
      try {
        tsReader = JSON.parse(tsMatch[1]);
      } catch (e) {
        console.warn('Failed to parse ts_reader JSON:', e);
      }
    }

    if (tsReader && tsReader.post_id) {
      postId = tsReader.post_id;
    }

    const prevUrl = tsReader ? (tsReader.prevUrl || null) : null;
    const nextUrl = tsReader ? (tsReader.nextUrl || null) : null;

    let images = [];
    if (tsReader && Array.isArray(tsReader.sources) && tsReader.sources.length > 0) {
      images = (tsReader.sources[0] && Array.isArray(tsReader.sources[0].images)) ? tsReader.sources[0].images : [];
    }

    // Fallback: Check if images were cached in session
    if (images.length === 0) {
      const sessionData = getThunderScansSessionData();
      if (sessionData && sessionData.cachedImages && sessionData.cachedImages.length > 0) {
        images = sessionData.cachedImages;
        if (sessionData.cachedTitle) title = sessionData.cachedTitle;
      }
    }

    const isLocked = Boolean(hasLockIndicator || !tsReader || images.length === 0);

    if (isLocked) {
      return {
        status: 'success',
        isLocked: true,
        message: 'Chapter is coin-locked. Cookie with purchased chapter or valid login required.',
        data: {
          title: title,
          totalImages: 0,
          images: [],
          allImages: [],
          imagesCount: 0,
          isLocked: true,
          message: 'Chapter is coin-locked. Cookie with purchased chapter or valid login required.',
          post_id: postId,
          nextUrl: nextUrl,
          prevUrl: prevUrl,
          chapterUrl: targetUrl,
          success: true
        }
      };
    }

    // Pre-fetch sample images as base64 Data URLs for safe preview (bypassing CDN CORS and hotlink blocks)
    const rawSampleUrls = images.slice(0, 6);
    let sampleDataUrls = [];
    if (rawSampleUrls.length > 0) {
      try {
        const sampleRequests = rawSampleUrls.map(function(u) {
          return {
            url: u,
            method: 'get',
            muteHttpExceptions: true,
            headers: {
              'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
              'Referer': 'https://en-thunderscans.com/'
            }
          };
        });
        const sampleResponses = UrlFetchApp.fetchAll(sampleRequests);
        sampleDataUrls = sampleResponses.map(function(resp, idx) {
          if (resp.getResponseCode() === 200) {
            const blob = resp.getBlob();
            let mime = blob.getContentType() || (rawSampleUrls[idx].indexOf('.webp') !== -1 ? 'image/webp' : 'image/jpeg');
            return 'data:' + mime + ';base64,' + Utilities.base64Encode(blob.getBytes());
          }
          return rawSampleUrls[idx];
        });
      } catch (sampleErr) {
        console.warn('Error pre-fetching sample dataUrls:', sampleErr);
        sampleDataUrls = rawSampleUrls;
      }
    }

    return {
      status: 'success',
      isLocked: false,
      data: {
        title: title,
        totalImages: images.length,
        imagesCount: images.length,
        images: images,
        allImages: images,
        sampleImages: sampleDataUrls.length > 0 ? sampleDataUrls : rawSampleUrls,
        sampleDataUrls: sampleDataUrls,
        rawSampleImages: rawSampleUrls,
        isLocked: false,
        post_id: postId,
        nextUrl: nextUrl,
        prevUrl: prevUrl,
        chapterUrl: targetUrl,
        success: true
      }
    };
  } catch (err) {
    console.error('testThunderscansChapter error:', err);
    return { error: err.toString() };
  }
}

function proxyThunderScansImage(payload) {
  try {
    let imageUrl = '';
    let imageUrls = null;

    if (typeof payload === 'string') {
      imageUrl = payload.trim();
    } else if (payload && typeof payload === 'object') {
      if (Array.isArray(payload.imageUrls)) {
        imageUrls = payload.imageUrls;
      } else {
        imageUrl = (payload.imageUrl || payload.url || '').trim();
      }
    }

    // Batch mode with UrlFetchApp.fetchAll
    if (imageUrls && Array.isArray(imageUrls) && imageUrls.length > 0) {
      const requests = imageUrls.map(function(u) {
        return {
          url: u,
          method: 'get',
          muteHttpExceptions: true,
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
            'Referer': 'https://en-thunderscans.com/'
          }
        };
      });

      const responses = UrlFetchApp.fetchAll(requests);
      const items = responses.map(function(resp, idx) {
        const u = imageUrls[idx];
        if (resp.getResponseCode() === 200) {
          const blob = resp.getBlob();
          let mime = blob.getContentType() || (u.indexOf('.webp') !== -1 ? 'image/webp' : 'image/jpeg');
          return {
            imageUrl: u,
            dataUrl: 'data:' + mime + ';base64,' + Utilities.base64Encode(blob.getBytes()),
            success: true
          };
        }
        return {
          imageUrl: u,
          error: 'HTTP ' + resp.getResponseCode(),
          success: false
        };
      });

      return {
        success: true,
        items: items
      };
    }

    // Single mode
    if (!imageUrl) {
      return { error: 'No imageUrl provided' };
    }

    if (imageUrl.startsWith('data:')) {
      return {
        success: true,
        dataUrl: imageUrl
      };
    }

    const resp = UrlFetchApp.fetch(imageUrl, {
      method: 'get',
      muteHttpExceptions: true,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
        'Referer': 'https://en-thunderscans.com/'
      }
    });

    if (resp.getResponseCode() !== 200) {
      return { error: 'Failed to fetch image: HTTP ' + resp.getResponseCode() };
    }

    const blob = resp.getBlob();
    let contentType = blob.getContentType() || (imageUrl.indexOf('.webp') !== -1 ? 'image/webp' : 'image/jpeg');
    const base64 = Utilities.base64Encode(blob.getBytes());
    const dataUrl = 'data:' + contentType + ';base64,' + base64;

    return {
      success: true,
      dataUrl: dataUrl,
      contentType: contentType,
      size: blob.getBytes().length
    };
  } catch (err) {
    console.error('proxyThunderScansImage error:', err);
    return { error: err.toString() };
  }
}

// ==========================================
// ASURASCANS.COM CONNECTOR (Astro SSR)
// ==========================================

const ASURASCANS_USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

function getAsuraScansHtmlHeaders_() {
  return {
    'User-Agent': ASURASCANS_USER_AGENT,
    'Referer': 'https://asurascans.com/',
    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
    'Accept-Language': 'en-US,en;q=0.9'
  };
}

function getAsuraScansImageHeaders_() {
  return {
    'User-Agent': ASURASCANS_USER_AGENT,
    'Referer': 'https://asurascans.com/',
    'Accept': 'image/webp,image/apng,image/*,*/*;q=0.8'
  };
}

function isAllowedAsuraScansUrl_(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  const m = trimmed.match(/^https:\/\/([^\/?#\\]+)(?:[\/?#]|$)/i);
  if (!m) return false;
  const authority = m[1];
  if (authority.indexOf('@') !== -1) return false;
  const host = authority.split(':')[0].toLowerCase();
  return host === 'asurascans.com' || host.endsWith('.asurascans.com');
}

function fetchAsuraScansHtmlWithAllowlist_(startUrl) {
  let currentUrl = String(startUrl || '').trim();
  const headers = getAsuraScansHtmlHeaders_();
  for (let hop = 0; hop < 4; hop++) {
    if (!isAllowedAsuraScansUrl_(currentUrl)) {
      return { ok: false, error: 'Blocked URL outside asurascans.com allowlist' };
    }
    const resp = UrlFetchApp.fetch(currentUrl, {
      method: 'get',
      muteHttpExceptions: true,
      followRedirects: false,
      headers: headers
    });
    const code = resp.getResponseCode();
    if (code >= 300 && code < 400) {
      const respHeaders = resp.getHeaders ? (resp.getHeaders() || {}) : {};
      const location = String(respHeaders.Location || respHeaders.location || '').trim();
      if (!location) {
        return { ok: false, error: 'Blocked redirect without Location (HTTP ' + code + ')' };
      }
      let nextUrl = '';
      if (/^https?:\/\//i.test(location)) {
        nextUrl = location;
      } else if (location.startsWith('/')) {
        const originMatch = currentUrl.match(/^(https:\/\/[^\/?#\\]+)/i);
        nextUrl = (originMatch ? originMatch[1] : 'https://asurascans.com') + location;
      }
      if (!nextUrl || !isAllowedAsuraScansUrl_(nextUrl)) {
        return { ok: false, error: 'Blocked redirect outside asurascans.com allowlist (HTTP ' + code + ')' };
      }
      currentUrl = nextUrl;
      continue;
    }
    return { ok: true, response: resp, code: code, finalUrl: currentUrl };
  }
  return { ok: false, error: 'Too many redirects fetching Asura Scans page' };
}

function unescapeHtmlEntities_(str) {
  if (typeof str !== 'string') return '';
  return str
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;/gi, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

function decodeAstroPropsValue_(val) {
  if (val === null || val === undefined) return val;
  if (Array.isArray(val)) {
    if (val.length === 1 && val[0] === 0) return null;
    if (val.length === 2 && val[0] === 0) return decodeAstroPropsValue_(val[1]);
    if (val.length === 2 && val[0] === 1 && Array.isArray(val[1])) {
      return val[1].map(decodeAstroPropsValue_);
    }
    return val.map(decodeAstroPropsValue_);
  }
  if (typeof val === 'object') {
    const out = {};
    const keys = Object.keys(val);
    for (let i = 0; i < keys.length; i++) {
      out[keys[i]] = decodeAstroPropsValue_(val[keys[i]]);
    }
    return out;
  }
  return val;
}

function extractAstroIslandProps_(html, componentKeyword) {
  if (!html || typeof html !== 'string' || !componentKeyword) return null;
  const kwLower = String(componentKeyword).toLowerCase();
  const islandRegex = /<astro-island\b([^>]*)>/gi;
  let match;
  while ((match = islandRegex.exec(html)) !== null) {
    const attrs = match[1] || '';
    const compMatch = attrs.match(/\bcomponent-url=(?:"([^"]*)"|'([^']*)')/i);
    if (!compMatch) continue;
    const compUrl = compMatch[1] !== undefined ? compMatch[1] : (compMatch[2] || '');
    if (compUrl.toLowerCase().indexOf(kwLower) === -1) continue;

    const propsMatch = attrs.match(/\bprops=(?:"([^"]*)"|'([^']*)')/i);
    if (!propsMatch) return {};
    const rawProps = propsMatch[1] !== undefined ? propsMatch[1] : (propsMatch[2] || '');
    try {
      const parsed = JSON.parse(unescapeHtmlEntities_(rawProps));
      return decodeAstroPropsValue_(parsed);
    } catch (e) {
      return null;
    }
  }
  return null;
}

function extractAsuraScansSlugFromUrl_(url) {
  if (!url || typeof url !== 'string') return '';
  const trimmed = url.trim();
  const m = trimmed.match(/asurascans\.com\/comics\/([^\/?#]+)/i) ||
            (trimmed.startsWith('/comics/') ? trimmed.match(/^\/comics\/([^\/?#]+)/i) : null);
  return m ? m[1] : '';
}

function normalizeAsuraScansChapterUrl_(publicSlug, chNumber, rawUrl) {
  if (rawUrl && typeof rawUrl === 'string') {
    const trimmed = rawUrl.trim();
    if (/^https?:\/\//i.test(trimmed)) return trimmed;
    if (trimmed.startsWith('/')) return 'https://asurascans.com' + trimmed;
  }
  if (publicSlug && chNumber !== null && chNumber !== undefined && chNumber !== '') {
    return 'https://asurascans.com/comics/' + publicSlug + '/chapter/' + chNumber;
  }
  return '';
}

function parseAsuraScansSeriesHtml_(html, url) {
  const cleanUrl = String(url || '').trim();
  const listProps = extractAstroIslandProps_(html, 'ChapterListReact') ||
                    extractAstroIslandProps_(html, 'ChapterList') || {};
  const descProps = extractAstroIslandProps_(html, 'DescriptionModal') || {};

  const publicSlug = String(
    extractAsuraScansSlugFromUrl_(listProps.publicUrl) ||
    extractAsuraScansSlugFromUrl_(descProps.publicUrl) ||
    listProps.publicSlug || descProps.publicSlug ||
    extractAsuraScansSlugFromUrl_(cleanUrl) ||
    listProps.seriesSlug || listProps.series_slug || listProps.slug ||
    descProps.seriesSlug || descProps.slug || ''
  ).trim();

  let seriesName = String(
    listProps.seriesName || listProps.seriesTitle || listProps.title ||
    descProps.seriesName || descProps.seriesTitle || descProps.title || descProps.name || ''
  ).trim();
  if (!seriesName && html) {
    const h1m = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
    if (h1m) seriesName = unescapeHtmlEntities_(h1m[1].replace(/<[^>]+>/g, '').trim());
  }
  if (!seriesName && html) {
    const tm = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    if (tm) seriesName = unescapeHtmlEntities_(tm[1].replace(/\s*[-|–]\s*Asura\s*Scans.*$/i, '').trim());
  }

  let coverUrl = String(
    listProps.coverUrl || listProps.cover ||
    descProps.coverUrl || descProps.cover || descProps.image || ''
  ).trim();
  if (!coverUrl && html) {
    const ogm = html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i) ||
                html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i);
    if (ogm) coverUrl = unescapeHtmlEntities_(ogm[1].trim());
  }

  const rawChapters = Array.isArray(listProps.chapters) ? listProps.chapters : [];
  const chapters = rawChapters.map(function(ch) {
    const rawNum = ch.number !== undefined ? ch.number :
      (ch.chapter_number !== undefined ? ch.chapter_number : ch.chapterNumber);
    const parsedNum = parseFloat(rawNum);
    const number = !isNaN(parsedNum) ? parsedNum : rawNum;
    const isPremium = Boolean(
      ch.isPremium || ch.is_premium || ch.isLocked || ch.is_locked ||
      ch.earlyAccess || ch.early_access || ch.premium
    );
    const pageCount = Number(ch.pageCount !== undefined ? ch.pageCount : (ch.page_count || 0)) || 0;
    const timeAgo = String(ch.timeAgo || ch.time_ago || ch.publishedAt || ch.published_at || ch.date || '').trim();
    const chUrl = normalizeAsuraScansChapterUrl_(publicSlug, number, ch.url);
    return {
      number: number,
      title: String(ch.title || ch.name || ('Chapter ' + number)).trim(),
      url: chUrl,
      isPremium: isPremium,
      isLocked: isPremium,
      pageCount: pageCount,
      timeAgo: timeAgo,
      unlockTime: ch.unlockTime || ch.unlock_time || ch.unlockAt || ch.unlock_at || null
    };
  });

  chapters.sort(function(a, b) {
    const na = parseFloat(a.number);
    const nb = parseFloat(b.number);
    if (isNaN(na) && isNaN(nb)) return 0;
    if (isNaN(na)) return 1;
    if (isNaN(nb)) return -1;
    return nb - na;
  });

  const latestChapter = chapters.length > 0 ? chapters[0] : null;
  let latestFreeChapter = null;
  for (let i = 0; i < chapters.length; i++) {
    if (!chapters[i].isPremium && !chapters[i].isLocked) {
      latestFreeChapter = chapters[i];
      break;
    }
  }

  return {
    ok: true,
    mode: 'series',
    url: cleanUrl,
    seriesSlug: publicSlug,
    seriesName: seriesName,
    title: seriesName,
    coverUrl: coverUrl,
    totalChapters: chapters.length,
    latestChapter: latestChapter,
    latestFreeChapter: latestFreeChapter,
    chapters: chapters
  };
}

function parseAsuraScansChapterHtml_(html, url) {
  const cleanUrl = String(url || '').trim();
  const readerProps = extractAstroIslandProps_(html, 'ChapterReader') || {};

  const seriesSlug = String(
    extractAsuraScansSlugFromUrl_(readerProps.publicUrl) ||
    readerProps.publicSlug ||
    extractAsuraScansSlugFromUrl_(cleanUrl) ||
    readerProps.seriesSlug || readerProps.series_slug || ''
  ).trim();

  let seriesName = String(
    readerProps.seriesName || readerProps.series_name || readerProps.seriesTitle || ''
  ).trim();

  let chapterNumber = readerProps.chapterNumber !== undefined ? readerProps.chapterNumber :
    (readerProps.chapter_number !== undefined ? readerProps.chapter_number : readerProps.number);
  if (chapterNumber === undefined || chapterNumber === null || chapterNumber === '') {
    const cm = cleanUrl.match(/\/chapter\/([\d.]+)/i);
    if (cm) chapterNumber = parseFloat(cm[1]);
  } else {
    const parsed = parseFloat(chapterNumber);
    if (!isNaN(parsed)) chapterNumber = parsed;
  }

  const chapterTitle = String(
    readerProps.chapterTitle || readerProps.chapter_title || readerProps.title || ''
  ).trim();

  if (!seriesName && html) {
    const tm = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    if (tm) {
      seriesName = unescapeHtmlEntities_(
        tm[1].replace(/\s*[-|–]\s*(?:Chapter\s*[\d.]+.*|Asura\s*Scans.*)$/i, '').trim()
      );
    }
  }

  let images = [];
  if (Array.isArray(readerProps.pages) && readerProps.pages.length > 0) {
    images = readerProps.pages.map(function(p) {
      if (typeof p === 'string') return p.trim();
      return p && typeof p === 'object' ? String(p.url || p.src || p.image || p.imageUrl || '').trim() : '';
    }).filter(Boolean);
  } else if (Array.isArray(readerProps.images) && readerProps.images.length > 0) {
    images = readerProps.images.map(function(p) {
      if (typeof p === 'string') return p.trim();
      return p && typeof p === 'object' ? String(p.url || p.src || p.image || '').trim() : '';
    }).filter(Boolean);
  }

  if (images.length === 0 && html) {
    const fallbackImgs = [];
    const imgRegex = /<img\b([^>]*)>/gi;
    let im;
    while ((im = imgRegex.exec(html)) !== null) {
      const attrs = im[1] || '';
      const idxMatch = attrs.match(/\bdata-page-index=(?:"(\d+)"|'(\d+)'|(\d+))/i);
      if (!idxMatch) continue;
      const pageIdx = parseInt(idxMatch[1] || idxMatch[2] || idxMatch[3], 10);
      const srcMatch = attrs.match(/\b(?:src|data-src)=(?:"([^"]+)"|'([^']+)')/i);
      if (!srcMatch) continue;
      const imgSrc = unescapeHtmlEntities_((srcMatch[1] || srcMatch[2] || '').trim());
      if (imgSrc) fallbackImgs.push({ idx: pageIdx, url: imgSrc });
    }
    fallbackImgs.sort(function(a, b) { return a.idx - b.idx; });
    images = fallbackImgs.map(function(item) { return item.url; });
  }

  const isPremium = Boolean(
    readerProps.isPremium || readerProps.is_premium ||
    readerProps.earlyAccess || readerProps.early_access
  );
  let isLocked;
  if (readerProps.isLocked !== undefined) {
    isLocked = Boolean(readerProps.isLocked);
  } else if (readerProps.is_locked !== undefined) {
    isLocked = Boolean(readerProps.is_locked);
  } else if (readerProps.locked !== undefined) {
    isLocked = Boolean(readerProps.locked);
  } else {
    isLocked = Boolean((isPremium && images.length === 0) ||
      (images.length === 0 && /chapter\s+is\s+locked|early\s+access|unlock\s+in/i.test(html || '')));
  }

  const unlockTime = readerProps.unlockTime || readerProps.unlock_time ||
                     readerProps.unlockAt || readerProps.unlock_at || null;

  const normalizeNavChapter = function(nav) {
    if (nav === null || nav === undefined || nav === '') return null;
    if (typeof nav === 'string') {
      if (/^https?:\/\//i.test(nav)) return nav;
      if (nav.startsWith('/')) return 'https://asurascans.com' + nav;
      return normalizeAsuraScansChapterUrl_(seriesSlug, nav, '');
    }
    if (typeof nav === 'number') {
      return normalizeAsuraScansChapterUrl_(seriesSlug, nav, '');
    }
    if (typeof nav === 'object') {
      const n = nav.number !== undefined ? nav.number : (nav.chapter_number !== undefined ? nav.chapter_number : nav.chapterNumber);
      const u = normalizeAsuraScansChapterUrl_(seriesSlug, n, nav.url);
      return Object.assign({}, nav, { number: n, url: u });
    }
    return nav;
  };

  const prevChapter = normalizeNavChapter(
    readerProps.prevChapter !== undefined ? readerProps.prevChapter :
      (readerProps.prev_chapter !== undefined ? readerProps.prev_chapter : readerProps.previousChapter)
  );
  const nextChapter = normalizeNavChapter(
    readerProps.nextChapter !== undefined ? readerProps.nextChapter : readerProps.next_chapter
  );

  const rawChapters = Array.isArray(readerProps.chapterList)
    ? readerProps.chapterList
    : (Array.isArray(readerProps.chapters) ? readerProps.chapters : []);
  const chapters = rawChapters.map(function(ch) {
    const rawNum = ch.number !== undefined ? ch.number : (ch.chapter_number !== undefined ? ch.chapter_number : ch.chapterNumber);
    const parsedNum = parseFloat(rawNum);
    const number = !isNaN(parsedNum) ? parsedNum : rawNum;
    const chPremium = Boolean(ch.isPremium || ch.is_premium || ch.isLocked || ch.is_locked);
    return {
      number: number,
      title: String(ch.title || ch.name || ('Chapter ' + number)).trim(),
      url: normalizeAsuraScansChapterUrl_(seriesSlug, number, ch.url),
      isPremium: chPremium,
      isLocked: chPremium
    };
  });

  const title = (seriesName && chapterNumber !== undefined && chapterNumber !== null && chapterNumber !== '')
    ? (seriesName + ' - Chapter ' + chapterNumber)
    : (chapterTitle || seriesName || '');

  return {
    ok: true,
    mode: 'chapter',
    url: cleanUrl,
    seriesSlug: seriesSlug,
    seriesName: seriesName,
    chapterNumber: chapterNumber !== undefined ? chapterNumber : null,
    chapterTitle: chapterTitle,
    title: title,
    isLocked: isLocked,
    isPremium: isPremium,
    unlockTime: unlockTime,
    images: images,
    imageCount: images.length,
    prevChapter: prevChapter,
    nextChapter: nextChapter,
    chapters: chapters
  };
}

function testAsuraScansChapter(payload) {
  try {
    const targetUrl = typeof payload === 'string'
      ? payload.trim()
      : String((payload && (payload.url || payload.chapterUrl || payload.seriesUrl)) || '').trim();
    if (!targetUrl) {
      return { ok: false, error: 'Missing url parameter' };
    }
    if (!isAllowedAsuraScansUrl_(targetUrl)) {
      return { ok: false, error: 'URL must be on asurascans.com' };
    }

    const fetchRes = fetchAsuraScansHtmlWithAllowlist_(targetUrl);
    if (!fetchRes.ok) {
      return { ok: false, error: fetchRes.error };
    }
    const resp = fetchRes.response;
    const code = fetchRes.code;
    if (code !== 200) {
      return { ok: false, error: 'HTTP ' + code + ' fetching Asura Scans page' };
    }

    const html = resp.getContentText('UTF-8') || resp.getContentText();
    const isChapterUrl = /\/chapter\/[\d.]+/i.test(targetUrl);
    if (isChapterUrl || extractAstroIslandProps_(html, 'ChapterReader')) {
      return parseAsuraScansChapterHtml_(html, targetUrl);
    }
    return parseAsuraScansSeriesHtml_(html, targetUrl);
  } catch (err) {
    return { ok: false, error: err.toString() };
  }
}

function proxyAsuraScansImage(payload) {
  try {
    let imageUrl = '';
    let imageUrls = null;

    if (typeof payload === 'string') {
      imageUrl = payload.trim();
    } else if (payload && typeof payload === 'object') {
      if (Array.isArray(payload.imageUrls)) {
        imageUrls = payload.imageUrls;
      } else {
        imageUrl = String(payload.imageUrl || payload.url || '').trim();
      }
    }

    if (imageUrls && Array.isArray(imageUrls) && imageUrls.length > 0) {
      const items = imageUrls.map(function(u) {
        const cleanU = String(u || '').trim();
        if (!isAllowedAsuraScansUrl_(cleanU)) {
          return { imageUrl: cleanU, error: 'Disallowed host (SSRF guard)', success: false };
        }
        return null;
      });
      const validIndices = [];
      const requests = [];
      for (let i = 0; i < imageUrls.length; i++) {
        if (items[i] !== null) continue;
        validIndices.push(i);
        requests.push({
          url: String(imageUrls[i]).trim(),
          method: 'get',
          muteHttpExceptions: true,
          followRedirects: false,
          headers: getAsuraScansImageHeaders_()
        });
      }
      if (requests.length > 0) {
        const responses = UrlFetchApp.fetchAll(requests);
        for (let j = 0; j < responses.length; j++) {
          const origIdx = validIndices[j];
          const u = String(imageUrls[origIdx]).trim();
          const resp = responses[j];
          const code = resp.getResponseCode();
          if (code >= 300 && code < 400) {
            items[origIdx] = {
              imageUrl: u,
              error: 'Blocked redirect (HTTP ' + code + ')',
              success: false
            };
          } else if (code === 200) {
            const blob = resp.getBlob();
            const mime = blob.getContentType() || (u.indexOf('.webp') !== -1 ? 'image/webp' : 'image/jpeg');
            items[origIdx] = {
              imageUrl: u,
              dataUrl: 'data:' + mime + ';base64,' + Utilities.base64Encode(blob.getBytes()),
              contentType: mime,
              success: true
            };
          } else {
            items[origIdx] = {
              imageUrl: u,
              error: 'HTTP ' + code,
              success: false
            };
          }
        }
      }
      return { ok: true, success: true, items: items };
    }

    if (!imageUrl) {
      return { ok: false, error: 'No imageUrl provided' };
    }
    if (imageUrl.indexOf('data:') === 0) {
      return { ok: true, success: true, dataUrl: imageUrl };
    }
    if (!isAllowedAsuraScansUrl_(imageUrl)) {
      return { ok: false, error: 'Disallowed host: only asurascans.com is permitted' };
    }

    const resp = UrlFetchApp.fetch(imageUrl, {
      method: 'get',
      muteHttpExceptions: true,
      followRedirects: false,
      headers: getAsuraScansImageHeaders_()
    });
    const code = resp.getResponseCode();
    if (code >= 300 && code < 400) {
      return { ok: false, error: 'Blocked redirect (HTTP ' + code + ')' };
    }
    if (code !== 200) {
      return { ok: false, error: 'Failed to fetch image: HTTP ' + code };
    }

    const blob = resp.getBlob();
    const contentType = blob.getContentType() || (imageUrl.indexOf('.webp') !== -1 ? 'image/webp' : 'image/jpeg');
    const bytes = blob.getBytes();
    const dataUrl = 'data:' + contentType + ';base64,' + Utilities.base64Encode(bytes);

    return {
      ok: true,
      success: true,
      dataUrl: dataUrl,
      contentType: contentType,
      size: bytes.length
    };
  } catch (err) {
    return { ok: false, error: err.toString() };
  }
}

function scrapeAsuraScansTitleUrl_(url) {
  try {
    const cleanUrl = String(url || '').trim();
    if (!isAllowedAsuraScansUrl_(cleanUrl)) {
      return { success: false, error: 'URL must be on asurascans.com' };
    }
    const slug = extractAsuraScansSlugFromUrl_(cleanUrl);
    const seriesUrl = slug ? ('https://asurascans.com/comics/' + slug) : cleanUrl;

    const fetchRes = fetchAsuraScansHtmlWithAllowlist_(seriesUrl);
    if (!fetchRes.ok) {
      return { success: false, error: fetchRes.error };
    }
    const resp = fetchRes.response;
    const code = fetchRes.code;
    if (code !== 200) {
      return { success: false, error: 'HTTP Code: ' + code };
    }

    const html = resp.getContentText('UTF-8') || resp.getContentText();
    const parsed = parseAsuraScansSeriesHtml_(html, seriesUrl);
    const latestFree = parsed.latestFreeChapter;
    if (!latestFree) {
      return {
        success: false,
        error: parsed.totalChapters > 0
          ? 'No free chapters found on Asura Scans'
          : 'No chapters found on Asura Scans'
      };
    }

    const latestNum = parseFloat(latestFree.number) || 0;
    return {
      success: true,
      rawText: 'Chapter ' + latestNum,
      chapterCount: latestNum,
      url: seriesUrl,
      latestChapterUrl: latestFree.url,
      timestamp: new Date().toISOString()
    };
  } catch (err) {
    return { success: false, error: err.toString() };
  }
}




// ==========================================

// COMIX.TO CONNECTOR (ไม่ต้องล็อกอิน + รองรับเลือกค่ายแปล Group Scanner)

// ==========================================



const COMIX_ZJ_HEX = "8e7100ce9b1ee4bf7a26896e927e96a40c90dd2d3ea96c37ba06c01567ef0151929b05adde0e7ddc9867386f4938db60e961a1e5e7d7faf23ddceac0006db85517fe42dbe62d46d4fe9c18d62ba24d023f74d392eaa53fceca95e3f198f3e1138250d5c32ada5b1bd0bea9f59f04d623e71f19c2089ddf0a7f7605344a1d60c9a577ca1ff84cd25c19f009df61fed2e846a891ec46c660e53c729eda5ad7df9f929b5fa11523b3199f3763eab5b88a94ee61d176837e009127a84640d628ca82054ddcc29f909c30523e9561d7c085745b5798c2101f85202ca3015f975ccb6041880c42bcaff87f8c90999422eef02c28035113a40ed3b4a2f9e375f1bc00d40fb26ef6c1fd6b2819d34ffaed89d4480fd88782d5e3d3d1510c9d812304e9cbd663f1fc5fae597efa35f10de824f81de1cab4601e56c03c39c8d2d6caedeb5259095e7077a72e00dd9f20bcf31826eccc03b978947b6c6cfc6b2287b9b3672e4d17a15e7e300b12829f1723f1d1f23600f65f85adad2262ecac026c1eff9385e40080a4e6054251f8f8c211b959632912bc0b3118f348da9b9c94b8979685b36b0086fabf29aab82c990c51d93ea2d027f656a92474dee87265a1d84315b84a2637882666855978628ee6f7bd7ffdb7bb3ae563bfcff53009d7164e654a1af09856f87996869250742adeaecda1d74158be8914297ed3e6e1881a4d3100c46af1801eaf88e108fc914e2adc40e4193852ca2336969ac49189677993a1074a5315c430a75de60ef88b5af6a1ad5320af7f6f53c331fe7a73c4cb8d3a2263bae5a8376aa76e3b2aebe7390b9c632de142d1054da3a14c0d948d2f8af53e2a2be13eedbb10bbcb5291642d9e97095ed54ff028e79b65d1671fbb018298bd1fac4cd71ef9162d8d58605187128f752c1af340bf207b7541a2a08460d114d2f138b71af14ec62a2f4f391ca6b63bba2024498913610fa5d47b327eb348b1671bb0cb1b6fc638f7022534d1cba54db7ca29f8cabdb1e69675fd5ce4cf9c48f3d41aab2b2047d6359159f2517fb1093ffa7622b7f8e2511d6c0531fcf5c0455274e6f927acbc18de8930d8ab2e7208632a507509bdf8a23e83e6a26113b388a84e6e30a14ae1016e69d3b2064738d7f9fc8773af0c9eb83e04ad58fd87ff4a214529244a2f0fe80ad3c2acb4d75f307c4e072df187e0171e82140924c0e4cedd91dde6426dbb210998ccb03a852e88ddf5c11b5fd3540638b29d08618db16dc1c56c5418afa271348a89da7244f8ab0004462d77e39eebf48f76ce799f0ff038af335c1ae45730449e3bc2f9b6b466fa394f967f267657c2a6541241644bc753e69db534f1bf7576fcfcdb910ae6002484291612553cb2a0f3e0fabe6bba4a034bfb6c9a8292122d506c5ce972c18a914fb78afb99a10db38d89950c518be6d67333779c7921abefd4a454c8e32a8ed04cc43b9f60da1f004ba29c2aeaf1f96a21accbbda90ac9c1df47ea0cb0d343e7f1838ba41783eeadaa45547eb9a2b27a1c9dce";



let _comixZjCache = null;

function getComixZjBytes() {

  if (_comixZjCache) return _comixZjCache;

  const bytes = new Uint8Array(COMIX_ZJ_HEX.length / 2);

  for (let i = 0; i < bytes.length; i++) {

    bytes[i] = parseInt(COMIX_ZJ_HEX.substr(i * 2, 2), 16);

  }

  _comixZjCache = bytes;

  return bytes;

}



const COMIX_SHA256_K = [

  1116352408,1899447441,3049323471,3921009573,961987163,1508970993,2453635748,2870763221,

  3624381080,310598401,607225278,1426881987,1925078388,2162078206,2614888103,3248222580,

  3835390401,4022224774,264347078,604807628,770255983,1249150122,1555081692,1996064986,

  2554220882,2821834349,2952996808,3210313671,3336571891,3584528711,113926993,338241895,

  666307205,773529912,1294757372,1396182291,1695183700,1986661051,2177026350,2456956037,

  2730485921,2820302411,3259730800,3345764771,3516065817,3600352804,4094571909,275423344,

  430227734,506948616,659060556,883997877,958139571,1322822218,1537002063,1747873779,

  1955562222,2024104815,2227730452,2361852424,2428436474,2756734187,3204031479,3329325298

];



function comixRotr(L, l) {

  return (L >>> l) | (L << (32 - l));

}



function comixSha256Transform(L, H, I) {

  const P = new Int32Array(64);

  for (let z = 0; z < 16; z++) {

    const q = I + 4 * z;

    P[z] = (H[q] << 24) | (H[q + 1] << 16) | (H[q + 2] << 8) | H[q + 3];

  }

  for (let Z = 16; Z < 64; Z++) {

    const s = P[Z - 15];

    const T = comixRotr(s, 7) ^ comixRotr(s, 18) ^ (s >>> 3);

    const F = P[Z - 2];

    const y = comixRotr(F, 17) ^ comixRotr(F, 19) ^ (F >>> 10);

    P[Z] = (P[Z - 16] + T + P[Z - 7] + y) | 0;

  }

  let M = L[0], R = L[1], A = L[2], N = L[3], x = L[4], t = L[5], w = L[6], G = L[7];

  for (let W = 0; W < 64; W++) {

    const O = (G + (comixRotr(x, 6) ^ comixRotr(x, 11) ^ comixRotr(x, 25)) + ((x & t) ^ (~x & w)) + COMIX_SHA256_K[W] + P[W]) | 0;

    const D = ((comixRotr(M, 2) ^ comixRotr(M, 13) ^ comixRotr(M, 22)) + ((M & R) ^ (M & A) ^ (R & A))) | 0;

    G = w; w = t; t = x; x = (N + O) | 0; N = A; A = R; R = M; M = (O + D) | 0;

  }

  L[0] = (L[0] + M) | 0; L[1] = (L[1] + R) | 0; L[2] = (L[2] + A) | 0; L[3] = (L[3] + N) | 0;

  L[4] = (L[4] + x) | 0; L[5] = (L[5] + t) | 0; L[6] = (L[6] + w) | 0; L[7] = (L[7] + G) | 0;

}



function comixSha256Continue(stateWords, msgBytes, prevLen) {

  const P = new Int32Array(stateWords);

  const M = prevLen + msgBytes.length;

  let R = msgBytes.length + 1;

  while (R % 64 !== 56) R++;

  const A = new Uint8Array(R + 8);

  for (let i = 0; i < msgBytes.length; i++) A[i] = msgBytes[i];

  A[msgBytes.length] = 128;

  const n = 8 * M;

  const N = Math.floor(n / 4294967296);

  const x = n >>> 0;

  const t = A.length - 8;

  A[t] = (N >>> 24) & 255; A[t + 1] = (N >>> 16) & 255; A[t + 2] = (N >>> 8) & 255; A[t + 3] = N & 255;

  A[t + 4] = (x >>> 24) & 255; A[t + 5] = (x >>> 16) & 255; A[t + 6] = (x >>> 8) & 255; A[t + 7] = x & 255;

  for (let G = 0; G < A.length; G += 64) comixSha256Transform(P, A, G);

  const w = new Uint8Array(32);

  for (let z = 0; z < 8; z++) {

    w[4 * z] = (P[z] >>> 24) & 255;

    w[4 * z + 1] = (P[z] >>> 16) & 255;

    w[4 * z + 2] = (P[z] >>> 8) & 255;

    w[4 * z + 3] = P[z] & 255;

  }

  return w;

}



function comixReadStateWords(zj, offset) {

  const f = new Int32Array(8);

  for (let H = 0; H < 8; H++) {

    const I = offset + 4 * H;

    f[H] = (zj[I] << 24) | (zj[I + 1] << 16) | (zj[I + 2] << 8) | zj[I + 3];

  }

  return f;

}



function comixSignRequest(canonicalPath) {

  const zj = getComixZjBytes();

  const msgBytes = [];

  for (let i = 0; i < canonicalPath.length; i++) msgBytes.push(canonicalPath.charCodeAt(i) & 255);

  const innerHash = comixSha256Continue(comixReadStateWords(zj, 0), msgBytes, 64);

  const outerHash = comixSha256Continue(comixReadStateWords(zj, 32), innerHash, 64);

  const B64_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

  let out = "";

  for (let H = 0; H < outerHash.length; H += 3) {

    const I = outerHash[H], P = outerHash[H + 1], M = outerHash[H + 2];

    out += B64_CHARS[I >> 2] + B64_CHARS[((3 & I) << 4) | (P >> 4)];

    if (H + 1 < outerHash.length) out += B64_CHARS[((15 & P) << 2) | (M >> 6)];

    if (H + 2 < outerHash.length) out += B64_CHARS[63 & M];

  }

  return "27e." + out.slice(0, 16);

}



function comixDecryptResponse(eStr) {

  const zj = getComixZjBytes();

  const B64_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

  const lut = [];

  for (let i = 0; i < 256; i++) lut.push(-1);

  for (let i = 0; i < 64; i++) lut[B64_CHARS.charCodeAt(i)] = i;

  lut[43] = 62; lut[47] = 63;



  const rawBytes = [];

  let buf = 0, bits = 0;

  for (let i = 0; i < eStr.length; i++) {

    const v = lut[eStr.charCodeAt(i)];

    if (v === undefined || v < 0) continue;

    buf = (buf << 6) | v;

    bits += 6;

    if (bits >= 8) {

      bits -= 8;

      rawBytes.push((buf >> bits) & 255);

    }

  }

  const offset = ((rawBytes[0] << 8) | rawBytes[1]) % 1024;

  const payload = [];

  for (let i = 0; i < rawBytes.length - 2; i++) {

    payload.push(rawBytes[i + 2] ^ zj[64 + ((offset + i) % 1024)]);

  }

  const jsonStr = Utilities.newBlob(payload).getDataAsString('UTF-8');

  return JSON.parse(jsonStr);

}



function callComixApiFromGas(path, params) {

  const p = Object.assign({}, params || {});

  if ((path.indexOf('/manga/') === 0 && path.indexOf('/chapters') !== -1) || path.indexOf('/chapters/') === 0) {

    p.v = '0';

    p.w = '0';

  }

  const keys = Object.keys(p).filter(function(k) { return k !== '_'; }).sort();

  const qsParts = keys.map(function(k) { return k + '=' + String(p[k]); });

  const qs = qsParts.join('&');

  const canonical = qs ? (path + '?' + qs) : path;

  p._ = comixSignRequest(canonical);

  const fullQs = Object.keys(p).map(function(k) {

    return encodeURIComponent(k) + '=' + encodeURIComponent(String(p[k]));

  }).join('&');

  const url = 'https://comix.to/api/v1' + path + '?' + fullQs;

  const resp = UrlFetchApp.fetch(url, {

    method: 'get',

    muteHttpExceptions: true,

    headers: {

      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',

      'Accept': 'application/json',

      'X-Requested-With': 'XMLHttpRequest',

      'X-Rt': '0',

      'Referer': 'https://comix.to/'

    }

  });

  if (resp.getResponseCode() !== 200) {

    throw new Error('Comix API HTTP ' + resp.getResponseCode() + ': ' + resp.getContentText());

  }

  const headers = resp.getHeaders();

  const xEnc = headers['x-enc'] || headers['X-Enc'] || '';

  const body = JSON.parse(resp.getContentText('UTF-8'));

  if (String(xEnc) === '2' && body && typeof body.e === 'string') {

    const dec = comixDecryptResponse(body.e);

    if (dec && dec.status === 'ok' && dec.result !== undefined) return dec.result;

    return dec;

  }

  if (body && body.status === 'ok' && body.result !== undefined) return body.result;

  return body;

}



function parseComixInitialData(url) {

  const resp = UrlFetchApp.fetch(url, {

    method: 'get',

    muteHttpExceptions: true,

    followRedirects: true,

    headers: {

      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',

      'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'

    }

  });

  if (resp.getResponseCode() !== 200) {

    throw new Error('HTTP ' + resp.getResponseCode());

  }

  const html = resp.getContentText('UTF-8');

  const m = html.match(/<script[^>]*id="initial-data"[^>]*>([\s\S]*?)<\/script>/i);

  if (!m) {

    throw new Error('ไม่พบข้อมูล initial-data ในหน้าเว็บ Comix.to');

  }

  return JSON.parse(m[1]);

}



function extractComixHidFromUrl(url) {

  if (!url) return '';

  const m = String(url).match(/comix\.to\/title\/([a-z0-9]+)(?:-|\/|\?|$)/i);

  return m ? m[1] : '';

}



function getComixGroups(url) {

  try {

    if (!url || String(url).indexOf('comix.to') === -1) {

      return { error: 'กรุณาระบุลิงก์จาก https://comix.to/title/...' };

    }

    const hid = extractComixHidFromUrl(url);

    const initData = parseComixInitialData(url);

    const queries = (initData && initData.queries) ? initData.queries : {};

    let detail = null;

    let groups = [];



    Object.keys(queries).forEach(function(k) {

      if (k.indexOf('"manga","detail"') !== -1) {

        detail = queries[k];

      } else if (k.indexOf('"manga","groups"') !== -1 && Array.isArray(queries[k])) {

        groups = queries[k];

      }

    });



    if (groups.length === 0 && hid) {

      try {

        const apiGroups = callComixApiFromGas('/manga/' + hid + '/groups');

        if (Array.isArray(apiGroups)) groups = apiGroups;

        else if (apiGroups && Array.isArray(apiGroups.items)) groups = apiGroups.items;

      } catch (ge) {}

    }



    return {

      success: true,

      hid: hid || (detail ? detail.hid : ''),

      title: detail ? detail.title : '',

      latestChapter: detail ? detail.latestChapter : 0,

      groups: groups

    };

  } catch (err) {

    return { error: err.toString() };

  }

}



function scrapeComixTitleUrl(url, scanGroup) {

  try {

    const info = getComixGroups(url);

    if (info.error) {

      return { success: false, error: info.error };

    }

    const hid = info.hid;

    const groups = info.groups || [];

    let targetGroupStr = String(scanGroup || '').trim();
    if (!targetGroupStr && url && url.indexOf('group_id=') !== -1) {
      const qm = url.match(/[?&]group_id=(\d+)/);
      if (qm) targetGroupStr = qm[1];
    }



    if (targetGroupStr && hid) {

      const matchedGroup = groups.find(function(g) {

        return String(g.name || '').trim().toLowerCase() === targetGroupStr.toLowerCase() ||

               String(g.slug || '').trim().toLowerCase() === targetGroupStr.toLowerCase() ||

               String(g.id) === targetGroupStr;

      });

      if (matchedGroup) {

        try {

          const chapsRes = callComixApiFromGas('/manga/' + hid + '/chapters', {

            page: 1,

            limit: 5,

            group_id: matchedGroup.id

          });

          const items = (chapsRes && Array.isArray(chapsRes.items)) ? chapsRes.items : [];

          if (items.length > 0) {

            const latestNum = parseFloat(items[0].number) || 0;

            return {

              success: true,

              rawText: 'Chapter ' + latestNum + ' (' + matchedGroup.name + ')',

              chapterCount: latestNum,

              url: url,

              scanGroup: matchedGroup.name,

              timestamp: new Date().toISOString()

            };

          }

        } catch (apiErr) {

          console.warn('Comix API request notice (using initial-data fallback): ' + apiErr);

        }

        const fallbackNum = parseFloat(info.latestChapter) || 0;
        if (fallbackNum > 0) {
          return {
            success: true,
            rawText: 'Chapter ' + fallbackNum + ' (' + matchedGroup.name + ')',
            chapterCount: fallbackNum,
            url: url,
            scanGroup: matchedGroup.name,
            timestamp: new Date().toISOString()
          };
        }

      }

    }



    const overallLatest = parseFloat(info.latestChapter) || 0;

    return {

      success: true,

      rawText: 'Chapter ' + overallLatest + (targetGroupStr ? ' (All Groups)' : ''),

      chapterCount: overallLatest,

      url: url,

      timestamp: new Date().toISOString()

    };

  } catch (err) {

    return {

      success: false,

      error: 'ดึงข้อมูล Comix.to ไม่สำเร็จ: ' + err.toString()

    };

  }

}



function testComixChapter(payload) {

  try {

    const targetUrl = payload ? String(payload.chapterUrl || payload.url || '').trim() : '';

    const scanGroup = payload ? String(payload.scanGroup || payload.scangroup || '').trim() : '';

    if (!targetUrl) {

      return { error: 'กรุณาระบุ URL ของตอน หรือ URL เรื่องจาก Comix.to' };

    }



    let chapterId = '';

    let hid = extractComixHidFromUrl(targetUrl);

    const chapMatch = targetUrl.match(/\/title\/[^\/]+\/(\d+)-chapter-([\d.]+)/i) || targetUrl.match(/chapters\/(\d+)/i);

    if (chapMatch) {

      chapterId = chapMatch[1];

    }



    let mangaTitle = '';

    let groupName = scanGroup;

    let chapterNumber = '';

    let actualChapterUrl = targetUrl;



    // หากส่ง URL หน้าเรื่องมา ให้ดึงตอนล่าสุดของค่ายที่เลือก (หรือตอนล่าสุดรวม)

    if (!chapterId && hid) {

      const gInfo = getComixGroups(targetUrl);

      if (gInfo && gInfo.title) mangaTitle = gInfo.title;

      const groups = (gInfo && gInfo.groups) ? gInfo.groups : [];

      let params = { page: 1, limit: 5 };

      if (scanGroup) {

        const gMatch = groups.find(function(g) {

          return String(g.name || '').trim().toLowerCase() === scanGroup.toLowerCase() ||

                 String(g.slug || '').trim().toLowerCase() === scanGroup.toLowerCase() ||

                 String(g.id) === scanGroup;

        });

        if (gMatch) {

          params.group_id = gMatch.id;

          groupName = gMatch.name;

        }

      }

      const chapsRes = callComixApiFromGas('/manga/' + hid + '/chapters', params);

      const items = (chapsRes && Array.isArray(chapsRes.items)) ? chapsRes.items : [];

      if (items.length === 0) {

        return { error: 'ไม่พบตอนสำหรับค่าย ' + (scanGroup || 'ทั้งหมด') + ' ในเรื่องนี้' };

      }

      chapterId = String(items[0].id);

      chapterNumber = String(items[0].number);

      if (items[0].group && items[0].group.name) groupName = items[0].group.name;

      if (items[0].url) actualChapterUrl = 'https://comix.to' + items[0].url;

    }



    if (!chapterId) {

      return { error: 'ไม่สามารถระบุ Chapter ID จากลิงก์ที่ให้มาได้' };

    }



    const chapDetail = callComixApiFromGas('/chapters/' + chapterId);

    const pagesItems = (chapDetail && chapDetail.pages && Array.isArray(chapDetail.pages.items))

      ? chapDetail.pages.items

      : [];

    const images = pagesItems.map(function(p) { return p.url; }).filter(Boolean);



    if (!chapterNumber && chapDetail && chapDetail.number !== undefined) {

      chapterNumber = String(chapDetail.number);

    }

    if (chapDetail && chapDetail.group && chapDetail.group.name) {

      groupName = chapDetail.group.name;

    }

    if (!mangaTitle && hid) {

      try {

        const gInfo2 = getComixGroups('https://comix.to/title/' + hid);

        if (gInfo2 && gInfo2.title) mangaTitle = gInfo2.title;

      } catch (e) {}

    }



    // Match Thai manga name in system

    let thaiTitle = '';

    let matchedMangaId = '';

    try {

      const mList = getMangaList();

      const matched = mList.find(function(m) {

        const origUrl = String(m.originalurl || '').toLowerCase();

        return (hid && origUrl.indexOf(hid.toLowerCase()) !== -1) ||

               (mangaTitle && String(m.originalname || '').toLowerCase() === mangaTitle.toLowerCase());

      });

      if (matched) {

        thaiTitle = matched.manganame;

        matchedMangaId = String(matched.mangaid);

      }

    } catch (e) {}



    // Pre-proxy 6 sample images for preview

    const rawSampleUrls = images.slice(0, 6);

    let sampleDataUrls = rawSampleUrls;

    if (rawSampleUrls.length > 0) {

      try {

        const sampleReqs = rawSampleUrls.map(function(u) {

          return {

            url: u,

            method: 'get',

            muteHttpExceptions: true,

            headers: {

              'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36'

            }

          };

        });

        const sampleResps = UrlFetchApp.fetchAll(sampleReqs);

        sampleDataUrls = sampleResps.map(function(r, idx) {

          if (r.getResponseCode() === 200) {

            const b = r.getBlob();

            const mime = b.getContentType() || 'image/webp';

            return 'data:' + mime + ';base64,' + Utilities.base64Encode(b.getBytes());

          }

          return rawSampleUrls[idx];

        });

      } catch (pe) {}

    }



    const displayTitle = (mangaTitle ? mangaTitle + ' ' : '') + 'Chapter ' + chapterNumber + (groupName ? ' [' + groupName + ']' : '');



    return {

      status: 'success',

      data: {

        success: true,

        title: displayTitle,

        mangaName: thaiTitle || mangaTitle || 'Comix Manga',

        thaiTitle: thaiTitle,

        mangaId: matchedMangaId,

        chapterNumber: chapterNumber,

        chapterId: chapterId,

        scanGroup: groupName,

        chapterUrl: actualChapterUrl,

        imagesCount: images.length,

        allImages: images,

        sampleImages: sampleDataUrls,

        rawSampleImages: rawSampleUrls,

        isLocked: false

      }

    };

  } catch (err) {

    console.error('testComixChapter error:', err);

    return { error: err.toString() };

  }

}



function proxyComixImage(payload) {

  try {

    let imageUrl = '';

    if (typeof payload === 'string') {

      imageUrl = payload.trim();

    } else if (payload && typeof payload === 'object') {

      imageUrl = String(payload.imageUrl || payload.url || '').trim();

    }

    if (!imageUrl) return { error: 'No imageUrl provided' };

    if (imageUrl.indexOf('data:') === 0) return { success: true, dataUrl: imageUrl };



    // สำคัญ: CDN ของ Comix.to ใช้ referrerPolicy="no-referrer" (ห้ามส่ง Referer header มิฉะนั้นจะได้ 403)

    const resp = UrlFetchApp.fetch(imageUrl, {

      method: 'get',

      muteHttpExceptions: true,

      headers: {

        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36'

      }

    });

    if (resp.getResponseCode() !== 200) {

      return { error: 'Failed to fetch Comix image: HTTP ' + resp.getResponseCode() };

    }

    const blob = resp.getBlob();

    const contentType = blob.getContentType() || 'image/webp';

    const base64 = Utilities.base64Encode(blob.getBytes());

    return {

      success: true,

      dataUrl: 'data:' + contentType + ';base64,' + base64,

      contentType: contentType,

      size: blob.getBytes().length

    };

  } catch (err) {

    return { error: err.toString() };

  }

}


/**
 * ค้นหามังงะสดแบบ Real-time จาก Comix.to API v1
 */
function searchComixOnline(payload) {
  try {
    const keyword = payload ? String(payload.keyword || payload.query || '').trim() : '';
    const limit = payload && payload.limit ? Number(payload.limit) : 20;
    if (!keyword) {
      return { success: true, items: [] };
    }

    const apiRes = callComixApiFromGas('/manga', { keyword: keyword, limit: limit });
    const rawItems = (apiRes && Array.isArray(apiRes.items)) ? apiRes.items : (Array.isArray(apiRes) ? apiRes : []);

    const items = rawItems.map(function(item) {
      const hid = item.hid || '';
      let url = item.url || '';
      if (url && !url.startsWith('http')) {
        url = 'https://comix.to' + (url.startsWith('/') ? '' : '/') + url;
      } else if (!url && hid) {
        url = 'https://comix.to/title/' + hid;
      }

      let coverUrl = '';
      if (item.poster) {
        if (typeof item.poster === 'string') {
          coverUrl = item.poster;
        } else if (item.poster.medium) {
          coverUrl = item.poster.medium;
        } else if (item.poster.large) {
          coverUrl = item.poster.large;
        }
      }
      if (coverUrl && !coverUrl.startsWith('http')) {
        coverUrl = 'https://comix.to' + (coverUrl.startsWith('/') ? '' : '/') + coverUrl;
      }

      let origin = 'Manga';
      const lang = String(item.originalLanguage || '').toLowerCase();
      if (lang === 'ko' || lang === 'kr') origin = 'KR (Manhwa)';
      else if (lang === 'ja' || lang === 'jp') origin = 'JP (Manga)';
      else if (lang === 'zh' || lang === 'cn') origin = 'CN (Manhua)';

      return {
        id: hid || String(item.id || ''),
        title: item.title || '',
        alt_titles: Array.isArray(item.altTitles) ? item.altTitles : [],
        url: url,
        cover: coverUrl,
        chapter_count: item.latestChapter !== undefined ? Number(item.latestChapter) : undefined,
        status: item.status || 'Releasing',
        origin: origin,
        score: item.ratedAvg || item.ratedScore || 0,
        genres: Array.isArray(item.genres) ? item.genres.map(function(g) { return typeof g === 'string' ? g : (g.name || ''); }) : []
      };
    });

    return {
      success: true,
      items: items
    };
  } catch (err) {
    console.error('searchComixOnline error:', err);
    return {
      success: false,
      error: 'เกิดข้อผิดพลาดในการค้นหา Comix: ' + err.toString(),
      items: []
    };
  }
}



// ==========================================
// PAYOUT CLAIMS (ระบบตัดยอดขอเบิกเงินและอนุมัติการจ่าย)
// ==========================================

function getPayoutClaims() {
  try {
    const data = readSheetData(PAYOUT_CLAIMS_SHEET_NAME);
    const normalizeClaimDate = (val) => {
      if (val === undefined || val === null || val === '') return val;
      if (typeof val === 'string') {
        const trimmed = val.trim();
        if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
      }
      const d = val instanceof Date ? val : new Date(val);
      if (isNaN(d.getTime())) return val;
      return Utilities.formatDate(d, 'GMT+7', 'yyyy-MM-dd');
    };
    return data.map((row) => {
      if (!row || typeof row !== 'object') return row;
      return Object.assign({}, row, {
        startdate: normalizeClaimDate(row.startdate),
        enddate: normalizeClaimDate(row.enddate)
      });
    }).reverse();
  } catch (err) {
    console.error('getPayoutClaims error:', err);
    return [];
  }
}

function submitPayoutClaim(payload) {
  if (!payload || !payload.staffName) {
    return { error: 'กรุณาระบุชื่อพนักงานที่ขอเบิก' };
  }
  try {
    const sheet = getSheet(PAYOUT_CLAIMS_SHEET_NAME);
    const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map(h => h.toString().toLowerCase().trim());
    
    const id = 'CLM-' + new Date().getTime();
    const now = new Date();
    const queueIdsStr = typeof payload.queueItemIds === 'object' ? JSON.stringify(payload.queueItemIds) : String(payload.queueItemIds || '');

    const newRow = headers.map(header => {
      if (header === 'claimid') return id;
      if (header === 'createdat') return now;
      if (header === 'staffname') return payload.staffName || '';
      if (header === 'role') return payload.role || 'All';
      if (header === 'daterange') return payload.dateRange || '';
      if (header === 'startdate') return payload.startDate || '';
      if (header === 'enddate') return payload.endDate || '';
      if (header === 'totalchapters') return Number(payload.totalChapters) || 0;
      if (header === 'totalamount') return Number(payload.totalAmount) || 0;
      if (header === 'status') return 'Pending';
      if (header === 'approvedat') return '';
      if (header === 'paidat') return '';
      if (header === 'note') return payload.note || '';
      if (header === 'queueitemids') return queueIdsStr;
      return '';
    });

    sheet.appendRow(newRow);

    try {
      const msg = `💰 <b>มีคำขอเบิกเงินใหม่! (Payout Claim)</b>\n\n` +
                  `👤 ผู้ขอเบิก: <b>${payload.staffName}</b> (${payload.role || 'พนักงาน'})\n` +
                  `📅 ช่วงเวลา: ${payload.dateRange || '-'}\n` +
                  `📚 จำนวนตอน: <b>${payload.totalChapters}</b> ตอน\n` +
                  `💵 ยอดเงิน: <b>฿${Number(payload.totalAmount).toLocaleString()}</b> บาท\n` +
                  (payload.note ? `📝 โน้ต: ${payload.note}\n` : '') +
                  `\nกรุณาเข้าสู่ระบบ MangaHub เพื่อตรวจสอบและอนุมัติการจ่าย`;
      sendTelegramNotification(msg);
    } catch (e) {
      console.warn('Telegram payout notification error:', e);
    }

    return { success: true, claimId: id, claims: getPayoutClaims() };
  } catch (err) {
    console.error('submitPayoutClaim error:', err);
    return { error: err.toString() };
  } finally {
  }
}

function updatePayoutClaimStatus(claimId, status, note) {
  if (!claimId || !status) return { error: 'ข้อมูลไม่ครบถ้วน' };
  try {
    const sheet = getSheet(PAYOUT_CLAIMS_SHEET_NAME);
    const data = sheet.getDataRange().getValues();
    if (data.length <= 1) return { error: 'ไม่พบข้อมูลใบขอเบิก' };
    
    const headers = data[0].map(h => h.toString().toLowerCase().trim());
    const idCol = headers.indexOf('claimid');
    const statusCol = headers.indexOf('status');
    const approvedAtCol = headers.indexOf('approvedat');
    const paidAtCol = headers.indexOf('paidat');
    const noteCol = headers.indexOf('note');

    if (idCol === -1 || statusCol === -1) return { error: 'ตารางไม่ถูกต้อง' };

    let foundRow = -1;
    let staffName = '';
    let totalAmount = 0;
    for (let i = 1; i < data.length; i++) {
      if (String(data[i][idCol]).trim() === String(claimId).trim()) {
        foundRow = i + 1;
        staffName = data[i][headers.indexOf('staffname')] || '';
        totalAmount = data[i][headers.indexOf('totalamount')] || 0;
        break;
      }
    }

    if (foundRow === -1) return { error: 'ไม่พบใบขอเบิก Claim ID นี้' };

    const now = new Date();
    sheet.getRange(foundRow, statusCol + 1).setValue(status);
    
    if (status === 'Approved' && approvedAtCol !== -1) {
      sheet.getRange(foundRow, approvedAtCol + 1).setValue(now);
    } else if (status === 'Paid') {
      if (approvedAtCol !== -1 && !sheet.getRange(foundRow, approvedAtCol + 1).getValue()) {
        sheet.getRange(foundRow, approvedAtCol + 1).setValue(now);
      }
      if (paidAtCol !== -1) {
        sheet.getRange(foundRow, paidAtCol + 1).setValue(now);
      }
      try {
        syncPaidClaimsToBudget({ claimIds: [claimId] });
      } catch (errSync) {
        console.warn('Auto sync paid claim to budget error:', errSync);
      }
    }

    if (note && noteCol !== -1) {
      sheet.getRange(foundRow, noteCol + 1).setValue(note);
    }

    try {
      const statusEmoji = status === 'Paid' ? '✅ จ่ายเงินแล้ว (Paid)' : status === 'Approved' ? '👍 อนุมัติแล้ว (Approved)' : '❌ ปฏิเสธ (Rejected)';
      const msg = `📋 <b>อัปเดตสถานะใบขอเบิกเงิน!</b>\n\n` +
                  `🔖 Claim ID: <code>${claimId}</code>\n` +
                  `👤 ผู้รับเงิน: <b>${staffName}</b>\n` +
                  `💵 ยอดเงิน: <b>฿${Number(totalAmount).toLocaleString()}</b> บาท\n` +
                  `📊 สถานะใหม่: <b>${statusEmoji}</b>\n` +
                  (note ? `📝 หมายเหตุ: ${note}` : '');
      sendTelegramNotification(msg);
    } catch (e) {
      console.warn('Telegram status notification error:', e);
    }

    return { success: true, claims: getPayoutClaims() };
  } catch (err) {
    console.error('updatePayoutClaimStatus error:', err);
    return { error: err.toString() };
  } finally {
  }
}

function updatePayoutClaim(claimId, updateData) {
  if (!claimId || !updateData) return { error: 'ข้อมูลไม่ครบถ้วน' };
  try {
    const sheet = getSheet(PAYOUT_CLAIMS_SHEET_NAME);
    const data = sheet.getDataRange().getValues();
    if (data.length <= 1) return { error: 'ไม่พบข้อมูลใบขอเบิก' };
    
    const headers = data[0].map(h => h.toString().toLowerCase().trim());
    const idCol = headers.indexOf('claimid');
    if (idCol === -1) return { error: 'ตารางไม่ถูกต้อง' };

    let foundRow = -1;
    for (let i = 1; i < data.length; i++) {
      if (String(data[i][idCol]).trim() === String(claimId).trim()) {
        foundRow = i + 1;
        break;
      }
    }

    if (foundRow === -1) return { error: 'ไม่พบใบขอเบิก Claim ID นี้' };

    const updateCell = (header, val) => {
      const col = headers.indexOf(header.toLowerCase()) + 1;
      if (col > 0 && val !== undefined) {
        sheet.getRange(foundRow, col).setValue(val);
      }
    };

    if (updateData.totalAmount !== undefined) updateCell('totalamount', Number(updateData.totalAmount) || 0);
    if (updateData.totalChapters !== undefined) updateCell('totalchapters', Number(updateData.totalChapters) || 0);
    if (updateData.note !== undefined) updateCell('note', String(updateData.note));
    if (updateData.status !== undefined) updateCell('status', String(updateData.status));
    if (updateData.dateRange !== undefined) updateCell('daterange', String(updateData.dateRange));
    if (updateData.startDate !== undefined) updateCell('startdate', String(updateData.startDate));
    if (updateData.endDate !== undefined) updateCell('enddate', String(updateData.endDate));

    return { success: true, claimId, claims: getPayoutClaims() };
  } catch (err) {
    console.error('updatePayoutClaim error:', err);
    return { error: err.toString() };
  } finally {
  }
}


// =============================================================================
// READREALM 6-HOUR GROWTH TRACKER & PIPELINE AUTOMATION
// =============================================================================

function triggerGitHubReadRealmTrackerPipeline(triggerSource) {
  try {
    const token = getGitHubToken();
    if (!token) {
      console.warn('triggerGitHubReadRealmTrackerPipeline: GITHUB_TOKEN not available');
      return { success: false, error: 'GITHUB_TOKEN not available' };
    }

    const url = 'https://api.github.com/repos/' + GITHUB_REPO_OWNER + '/' + GITHUB_REPO_NAME + '/actions/workflows/' + READREALM_WORKFLOW_FILE + '/dispatches';
    const payload = {
      ref: 'main',
      inputs: {
        platform: 'all'
      }
    };

    const options = {
      method: 'post',
      contentType: 'application/json',
      payload: JSON.stringify(payload),
      headers: {
        'Authorization': 'Bearer ' + token,
        'Accept': 'application/vnd.github.v3+json',
        'User-Agent': 'MangaHub-GAS-ReadRealmTracker'
      },
      muteHttpExceptions: true
    };

    let resp = UrlFetchApp.fetch(url, options);
    let code = resp.getResponseCode();
    if (code === 422) {
      options.payload = JSON.stringify({ ref: 'main' });
      resp = UrlFetchApp.fetch(url, options);
      code = resp.getResponseCode();
    }
    const now = new Date().toISOString();

    const resultStatus = {
      lastTriggeredAt: now,
      triggerSource: (typeof triggerSource === 'string' && triggerSource) ? triggerSource : 'gas_6h_time_trigger',
      statusCode: code,
      success: code === 204 || code === 200,
      response: resp.getContentText()
    };

    try {
      PropertiesService.getScriptProperties().setProperty('READREALM_LAST_PIPELINE_TRIGGER', JSON.stringify(resultStatus));
    } catch (e) {}

    console.log('triggerGitHubReadRealmTrackerPipeline status:', code, resultStatus);
    return resultStatus;
  } catch (err) {
    console.error('triggerGitHubReadRealmTrackerPipeline error:', err);
    return { success: false, error: err.toString() };
  }
}

function backfillWorkQueueChapterTitles(limit) {
  const maxBatch = Math.min(Math.max(Number(limit) || 80, 1), 200);
  const sheet = getSheet(QUEUE_SHEET_NAME);
  ensureSheetHeaders(sheet, QUEUE_SHEET_NAME);
  const data = sheet.getDataRange().getValues();
  if (data.length <= 1) return { updated: 0, remaining: 0, errors: 0 };

  const headers = data[0].map(h => h.toString().toLowerCase().trim());
  const titleCol = headers.indexOf('chaptertitle') + 1;
  const linkCol = headers.indexOf('worklink') + 1;
  if (titleCol <= 0 || linkCol <= 0) {
    return { error: 'Missing chaptertitle or worklink column' };
  }

  let updated = 0;
  let errors = 0;
  let remaining = 0;
  const samples = [];
  const folderNameCache = {};

  // Scan from newest row (bottom) to oldest so recent 10-chapter windows fill first
  for (let i = data.length - 1; i >= 1; i--) {
    const existingTitle = String(data[i][titleCol - 1] || '').trim();
    if (existingTitle) continue;

    const workLink = String(data[i][linkCol - 1] || '');
    const rawLineMatch = workLink.match(/\[อัป\s*Raw\][^\n]*?folders\/([a-zA-Z0-9_-]{10,})/i);
    const anyMatch = rawLineMatch || workLink.match(/drive\.google\.com\/drive\/folders\/([a-zA-Z0-9_-]{10,})/i);
    if (!anyMatch) continue;

    if (updated + errors >= maxBatch) {
      remaining++;
      continue;
    }

    const folderId = anyMatch[1];
    try {
      let folderName = folderNameCache[folderId];
      if (!folderName) {
        folderName = String(DriveApp.getFolderById(folderId).getName() || '').trim();
        folderNameCache[folderId] = folderName;
      }
      if (folderName) {
        sheet.getRange(i + 1, titleCol).setValue(folderName);
        updated++;
        if (samples.length < 5) samples.push(folderName);
      } else {
        errors++;
      }
    } catch (e) {
      errors++;
    }
  }

  invalidateCache('workQueue');
  return { updated, remaining, errors, samples };
}

function createKuaikanWallet6HourTrigger() {
  deleteKuaikanWallet6HourTrigger();
  const trigger = ScriptApp.newTrigger('checkKuaikanWalletStatus')
    .timeBased()
    .everyHours(6)
    .create();
  return '✓ สร้าง Trigger ซิงก์ยอดเหรียญและ VIP KuaiKan ทุกๆ 6 ชั่วโมงเรียบร้อยแล้ว (TriggerID: ' + trigger.getUniqueId() + ')';
}

function deleteKuaikanWallet6HourTrigger() {
  const triggers = ScriptApp.getProjectTriggers();
  let deleted = 0;
  triggers.forEach(t => {
    if (t.getHandlerFunction() === 'checkKuaikanWalletStatus') {
      ScriptApp.deleteTrigger(t);
      deleted++;
    }
  });
  return '✓ ลบ Trigger ซิงก์ยอดเหรียญ/VIP KuaiKan แล้ว ' + deleted + ' รายการ';
}

function createReadRealm6HourTrigger() {
  deleteReadRealm6HourTrigger();
  const trigger = ScriptApp.newTrigger('triggerGitHubReadRealmTrackerPipeline')
    .timeBased()
    .everyHours(6)
    .create();
  return '✓ สร้าง Trigger สั่งรัน ReadRealm Tracker บน GitHub Actions ทุกๆ 6 ชั่วโมงเรียบร้อยแล้ว (TriggerID: ' + trigger.getUniqueId() + ')';
}

function deleteReadRealm6HourTrigger() {
  const triggers = ScriptApp.getProjectTriggers();
  let deleted = 0;
  triggers.forEach(t => {
    if (t.getHandlerFunction() === 'triggerGitHubReadRealmTrackerPipeline') {
      ScriptApp.deleteTrigger(t);
      deleted++;
    }
  });
  return '✓ ลบ Trigger เก่าเรียบร้อยแล้ว (' + deleted + ' รายการ)';
}

function getReadRealmTrackerStatus() {
  let lastTrigger = null;
  let is6HourTriggerActive = false;
  let summary = null;

  try {
    const rawTrigger = PropertiesService.getScriptProperties().getProperty('READREALM_LAST_PIPELINE_TRIGGER');
    if (rawTrigger) lastTrigger = JSON.parse(rawTrigger);
  } catch (e) {}

  try {
    const triggers = ScriptApp.getProjectTriggers();
    is6HourTriggerActive = triggers.some(t => t.getHandlerFunction() === 'triggerGitHubReadRealmTrackerPipeline');
  } catch (e) {}

  try {
    const sStr = PropertiesService.getScriptProperties().getProperty('READREALM_GROWTH_LATEST_SUMMARY');
    if (sStr) summary = JSON.parse(sStr);
  } catch (e) {}

  return {
    success: true,
    is6HourTriggerActive: is6HourTriggerActive,
    lastPipelineTrigger: lastTrigger,
    latestSummary: summary
  };
}

// ========================================================
// MANGA OCR WORKFLOW (6-HOUR AUTOMATION + AUTO .MTP EXPORT)
// ========================================================

function triggerMangaOcrWorkflow(params) {
  params = params || {};
  try {
    const token = getGitHubToken();
    if (!token) {
      console.warn('triggerMangaOcrWorkflow: GITHUB_TOKEN not available');
      return { success: false, error: 'GITHUB_TOKEN not available' };
    }

    const workLinkStr = String(params.workLink || params.worklink || '').trim();
    let folderId = String(params.folderId || params.folder_id || '').trim();
    if (!folderId && workLinkStr) {
      const match = workLinkStr.match(/folders\/([a-zA-Z0-9_-]+)/);
      if (match) {
        folderId = match[1];
      } else {
        const idMatch = workLinkStr.match(/[?&]id=([a-zA-Z0-9_-]+)/);
        if (idMatch) folderId = idMatch[1];
      }
    }
    if (!folderId) {
      return { success: false, error: 'ไม่พบ Google Drive Folder ID สำหรับรัน OCR' };
    }

    let mangaName = String(params.mangaName || params.manga_name || '');
    const chapterNum = String(params.chapterNum || params.chapter_num || params.chapter || '');

    // Injects Google OAuth Access Token with Drive permissions for GitHub Actions runner
    let googleAccessToken = '';
    try {
      googleAccessToken = ScriptApp.getOAuthToken() || '';
    } catch (e) {
      console.warn('Could not retrieve ScriptApp OAuth token:', e);
    }

    let docUrl = String(params.docUrl || params.doc_url || '');
    let sourceUrl = String(params.sourceUrl || params.source_url || params.rawUrl || params.raw_url || '');
    let mangaId = String(params.mangaId || params.manga_id || '');
    let readingDirection = String(params.readingDirection || params.reading_direction || '');
    let matchedManga = null;

    if (!docUrl && workLinkStr) {
      const docMatch = workLinkStr.match(/https?:\/\/docs\.google\.com\/document\/d\/[a-zA-Z0-9_-]+[^\s\n]*/);
      if (docMatch) docUrl = docMatch[0].trim();
    }

    // Auto-resolve docUrl, sourceUrl, mangaName, and mangaId from MangaList if needed
    if (!docUrl || !sourceUrl || !mangaId || !readingDirection || !params.lang || !mangaName) {
      try {
        const mangaList = getMangaList();
        const mClean = mangaName.toLowerCase().replace(/[^\w\u0e00-\u0e7f]+/g, '');
        matchedManga = mangaList.find(m => {
          if (mangaId && String(m.mangaid) === mangaId) return true;
          if (mangaName && m.manganame === mangaName) return true;
          const targetClean = (m.manganame || '').toLowerCase().replace(/[^\w\u0e00-\u0e7f]+/g, '');
          return Boolean(mClean && targetClean && (targetClean.includes(mClean) || mClean.includes(targetClean)));
        }) || null;
        if (matchedManga) {
          if (!mangaName && matchedManga.manganame) {
            mangaName = String(matchedManga.manganame);
          }
          if (!docUrl && matchedManga.translationdocurl) {
            docUrl = String(matchedManga.translationdocurl);
          }
          if (!sourceUrl) {
            sourceUrl = String(matchedManga.rawurl || matchedManga.sourceurl || matchedManga.url || matchedManga.originalurl || '');
          }
          if (!mangaId && matchedManga.mangaid) {
            mangaId = String(matchedManga.mangaid);
          }
        }
      } catch (e) {
        console.warn('Could not resolve manga metadata for OCR:', e);
      }
    }

    const lang = String(params.lang || resolveOcrLanguage(params, matchedManga) || 'ch');

    // Auto-detect reading direction: comix.to / comix -> rtl, else default ltr
    const checkStr = (sourceUrl + ' ' + workLinkStr + ' ' + String(params.note || '')).toLowerCase();
    if (checkStr.includes('comix.to') || checkStr.includes('comix')) {
      readingDirection = 'rtl';
    } else if (!readingDirection || readingDirection === 'auto') {
      readingDirection = 'ltr';
    }

    const url = 'https://api.github.com/repos/' + GITHUB_REPO_OWNER + '/' + GITHUB_REPO_NAME + '/actions/workflows/' + MANGA_OCR_WORKFLOW_FILE + '/dispatches';
    const payload = {
      ref: 'main',
      inputs: {
        folder_id: String(folderId || ''),
        manga_name: String(mangaName || ''),
        chapter_num: String(chapterNum || ''),
        queue_id: String(params.queueId || params.queue_id || ''),
        doc_url: String(docUrl || ''),
        lang: String(lang || 'ch'),
        source_url: String(sourceUrl || ''),
        manga_id: String(mangaId || ''),
        reading_direction: String(readingDirection || 'auto'),
        google_access_token: String(googleAccessToken || '')
      }
    };

    const options = {
      method: 'post',
      contentType: 'application/json',
      payload: JSON.stringify(payload),
      headers: {
        'Authorization': 'Bearer ' + token,
        'Accept': 'application/vnd.github.v3+json',
        'User-Agent': 'MangaHub-GAS-AutoTracker'
      },
      muteHttpExceptions: true
    };

    const resp = UrlFetchApp.fetch(url, options);
    const code = resp.getResponseCode();
    const isOk = code >= 200 && code < 300;
    const now = new Date().toISOString();
    const respText = resp.getContentText();

    const resultStatus = {
      lastTriggeredAt: now,
      statusCode: code,
      success: isOk,
      folderId: folderId,
      response: respText,
      error: isOk ? undefined : ('GitHub API ' + code + (respText ? ': ' + respText : ''))
    };

    try {
      PropertiesService.getScriptProperties().setProperty('MANGA_OCR_LAST_PIPELINE_TRIGGER', JSON.stringify(resultStatus));
    } catch (e) {}

    if (isOk && (params.queueId || params.queue_id)) {
      try {
        const targetQid = String(params.queueId || params.queue_id).trim();
        const sheet = getSheet(QUEUE_SHEET_NAME);
        const qData = sheet.getDataRange().getValues();
        const qHeaders = qData[0].map(h => h.toString().toLowerCase().trim());
        const ocrCol = qHeaders.indexOf('ocrstatus') + 1;
        const ocrTimeCol = qHeaders.indexOf('ocrtime') + 1;
        const ocrNameCol = qHeaders.indexOf('ocrname') + 1;
        for (let r = 1; r < qData.length; r++) {
          if (String(qData[r][0]).trim() === targetQid) {
            if (ocrCol > 0) sheet.getRange(r + 1, ocrCol).setValue('กำลังทำ');
            if (ocrTimeCol > 0) sheet.getRange(r + 1, ocrTimeCol).setValue(new Date());
            if (ocrNameCol > 0) sheet.getRange(r + 1, ocrNameCol).setValue('GitHub Actions (Auto OCR)');
            invalidateCache('workQueue');
            break;
          }
        }
      } catch (e) {}
    }

    console.log('triggerMangaOcrWorkflow status:', code, resultStatus);
    return resultStatus;
  } catch (err) {
    console.error('triggerMangaOcrWorkflow error:', err);
    return { success: false, error: err.toString() };
  }
}

function resolveQueueDocUrl(item, manga) {
  let docUrl = manga && manga.translationdocurl ? String(manga.translationdocurl).trim() : '';
  if (!docUrl && item && item.worklink) {
    const m = String(item.worklink).match(/https?:\/\/docs\.google\.com\/document\/d\/[a-zA-Z0-9_-]+[^\s\n]*/);
    if (m) docUrl = m[0].trim();
  }
  return docUrl;
}

function triggerExportPsdWorkflow(params) {
  params = params || {};
  try {
    const token = getGitHubToken();
    if (!token) {
      console.warn('triggerExportPsdWorkflow: GITHUB_TOKEN not available');
      return { success: false, error: 'GITHUB_TOKEN not available' };
    }

    let folderId = params.folderId || params.folder_id || '';
    if (!folderId && params.workLink) {
      const match = String(params.workLink).match(/folders\/([a-zA-Z0-9_-]+)/);
      if (match) folderId = match[1];
      else {
        const idMatch = String(params.workLink).match(/id=([a-zA-Z0-9_-]+)/);
        if (idMatch) folderId = idMatch[1];
        else folderId = String(params.workLink).trim();
      }
    }

    let mangaName = params.mangaName || params.manga_name || '';
    let chapterNum = params.chapterNum || params.chapter_num || params.chapter || '';
    let docUrl = params.docUrl || params.doc_url || '';
    let mangaId = params.mangaId || params.manga_id || '';

    if ((!docUrl || !mangaName) && mangaId) {
      const m = getMangaById(mangaId);
      if (!docUrl && m && m.translationdocurl) docUrl = m.translationdocurl;
      if (!mangaName && m && m.manganame) mangaName = m.manganame;
    }

    if (!docUrl && params.workLink) {
      const docMatch = String(params.workLink).match(/https?:\/\/docs\.google\.com\/document\/d\/[a-zA-Z0-9_-]+[^\s\n]*/);
      if (docMatch) docUrl = docMatch[0].trim();
    }

    if (!docUrl && mangaName) {
      try {
        const mangaList = getMangaList();
        const mClean = String(mangaName).toLowerCase().replace(/[^\w\u0e00-\u0e7f]+/g, '');
        const matched = mangaList.find(m => {
          if (m.manganame === mangaName) return true;
          const targetClean = (m.manganame || '').toLowerCase().replace(/[^\w\u0e00-\u0e7f]+/g, '');
          return Boolean(mClean && targetClean && (targetClean.includes(mClean) || mClean.includes(targetClean)));
        });
        if (matched && matched.translationdocurl) {
          docUrl = matched.translationdocurl;
        }
      } catch (e) {}
    }

    let googleAccessToken = '';
    try {
      googleAccessToken = ScriptApp.getOAuthToken() || '';
    } catch (e) {
      console.warn('ScriptApp.getOAuthToken() failed:', e);
    }

    const url = 'https://api.github.com/repos/' + GITHUB_REPO_OWNER + '/' + GITHUB_REPO_NAME + '/actions/workflows/' + EXPORT_PSD_WORKFLOW_FILE + '/dispatches';
    const payload = {
      ref: 'main',
      inputs: {
        folder_id: String(folderId || ''),
        subfolder_name: String(params.subfolder_name || params.subfolder || 'PSD'),
        manga_name: String(mangaName || ''),
        chapter_num: String(chapterNum || ''),
        queue_id: String(params.queueId || params.queue_id || ''),
        doc_url: String(docUrl || ''),
        tab_id: String(params.tabId || params.tab_id || (docUrl.match(/[?&]tab=(t\.[a-zA-Z0-9_-]+)/) ? docUrl.match(/[?&]tab=(t\.[a-zA-Z0-9_-]+)/)[1] : '')),
        font_family: String(params.font || 'TF LANNA Bold'),
        google_access_token: googleAccessToken,
        full_run: 'true'
      }
    };

    const options = {
      method: 'post',
      contentType: 'application/json',
      payload: JSON.stringify(payload),
      headers: {
        'Authorization': 'Bearer ' + token,
        'Accept': 'application/vnd.github.v3+json',
        'User-Agent': 'MangaHub-GAS-AutoTracker'
      },
      muteHttpExceptions: true
    };

    const resp = UrlFetchApp.fetch(url, options);
    const code = resp.getResponseCode();
    const isOk = code >= 200 && code < 300;
    const now = new Date().toISOString();

    const resultStatus = {
      lastTriggeredAt: now,
      statusCode: code,
      success: isOk,
      folderId: folderId,
      mangaName: mangaName,
      chapter: chapterNum,
      response: resp.getContentText()
    };

    try {
      PropertiesService.getScriptProperties().setProperty('EXPORT_PSD_LAST_PIPELINE_TRIGGER', JSON.stringify(resultStatus));
    } catch (e) {}

    if (isOk && (params.queueId || params.queue_id)) {
      try {
        const targetQid = String(params.queueId || params.queue_id).trim();
        const sheet = getSheet(QUEUE_SHEET_NAME);
        const qData = sheet.getDataRange().getValues();
        const qHeaders = qData[0].map(h => h.toString().toLowerCase().trim());
        const psdCol = qHeaders.indexOf('psdstatus') + 1;
        const psdTimeCol = qHeaders.indexOf('psdtime') + 1;
        const psdNameCol = qHeaders.indexOf('psdname') + 1;
        for (let r = 1; r < qData.length; r++) {
          if (String(qData[r][0]).trim() === targetQid) {
            if (psdCol > 0) sheet.getRange(r + 1, psdCol).setValue('กำลังทำ');
            if (psdTimeCol > 0) sheet.getRange(r + 1, psdTimeCol).setValue(new Date());
            if (psdNameCol > 0) sheet.getRange(r + 1, psdNameCol).setValue('GitHub Actions (Auto PSD)');
            invalidateCache('workQueue');
            break;
          }
        }
      } catch (e) {}
    }

    console.log('triggerExportPsdWorkflow dispatch status:', code);
    return resultStatus;
  } catch (err) {
    console.error('triggerExportPsdWorkflow error:', err);
    return { success: false, error: err.toString() };
  }
}

function runExportPsdBatchJob(payload) {
  payload = payload || {};
  try {
    const maxBatch = Number(payload.maxBatch || 2);
    const respectActiveLock = Boolean(payload.respectActiveLock);
    const forceRun = Boolean(payload.force);
    const triggerSource = String(payload.triggerSource || 'manual_or_batch');
    const nowMs = Date.now();
    const STALE_TIMEOUT_MS = 90 * 60 * 1000; // 90 นาที: หากค้าง 'กำลังทำ' เกิน 90 นาที ให้รีเซ็ตและรันใหม่ได้
    const ACTIVE_COOLDOWN_MS = 60 * 60 * 1000; // 60 นาที: หากมีงานกำลังรันอยู่ไม่เกิน 60 นาที ให้รอก่อนในโหมด Scheduled

    const queueList = getWorkQueue(true);
    const mangaList = getMangaList();
    const mangaMap = {};
    mangaList.forEach(m => { mangaMap[String(m.mangaid)] = m; });

    // ตรวจสอบว่ามีคิวงานที่กำลัง Export PSD ค้างอยู่และยังไม่หมดเวลาหรือไม่
    let activeRunningCount = 0;
    queueList.forEach(item => {
      const psdSt = String(item.psdstatus || '').trim().toLowerCase();
      if (psdSt === 'กำลังทำ' || psdSt.includes('กำลัง')) {
        const tMs = item.psdtime ? new Date(item.psdtime).getTime() : 0;
        const ageMs = (tMs && !isNaN(tMs)) ? (nowMs - tMs) : Infinity;
        if (ageMs < ACTIVE_COOLDOWN_MS) {
          activeRunningCount++;
        }
      }
    });

    if (respectActiveLock && activeRunningCount > 0 && !forceRun) {
      console.log('runExportPsdBatchJob: มีงานกำลัง Export PSD อยู่ในขณะนี้ (' + activeRunningCount + ' ตอน) ข้ามการยิงซ้ำเพื่อรอให้คิวปัจจุบันเสร็จสิ้น');
      return {
        success: true,
        skippedBecauseActive: true,
        activeRunningCount: activeRunningCount,
        checkedAt: new Date().toISOString(),
        totalEligible: 0,
        triggeredCount: 0,
        triggeredList: []
      };
    }

    const eligible = queueList.filter(item => {
      const trDone = String(item.translatestatus || '').trim() === 'เสร็จแล้ว';
      const tsDone = String(item.typesetstatus || '').trim() === 'เสร็จแล้ว';
      const pubDone = String(item.publishstatus || '').trim() === 'เสร็จแล้ว';
      const postDone = String(item.poststatus || '').trim() === 'เสร็จแล้ว';
      const ocrDoing = String(item.ocrstatus || '').trim() === 'กำลังทำ';

      const psdSt = String(item.psdstatus || '').trim().toLowerCase();
      const isPsdDoneOrSkip = psdSt === 'เสร็จแล้ว' || psdSt === 'skip' || psdSt === 'ข้าม';

      let isPsdActivelyRunning = false;
      if (psdSt === 'กำลังทำ' || psdSt.includes('กำลัง')) {
        const tMs = item.psdtime ? new Date(item.psdtime).getTime() : 0;
        const ageMs = (tMs && !isNaN(tMs)) ? (nowMs - tMs) : Infinity;
        if (ageMs < STALE_TIMEOUT_MS && !forceRun) {
          isPsdActivelyRunning = true;
        } else {
          console.log('runExportPsdBatchJob: พบคิวงานค้างสถานะกำลังทำเกินกำหนด (QueueID: ' + item.queueid + ') เตรียมรันใหม่');
        }
      }

      const manga = mangaMap[String(item.mangaid)];
      const trName = String(item.translatorname || (manga && manga.lockedtranslator) || '').toLowerCase();
      const isPratchaya = trName.includes('pratchaya');

      const workLink = String(item.worklink || '');
      const hasFolder = Boolean(workLink.match(/folders\/([a-zA-Z0-9_-]+)/) || workLink.match(/id=([a-zA-Z0-9_-]+)/));
      const docUrl = resolveQueueDocUrl(item, manga);
      const hasDoc = Boolean(docUrl);

      return trDone && !tsDone && !pubDone && !postDone && !ocrDoing && !isPsdDoneOrSkip && !isPsdActivelyRunning && !isPratchaya && hasFolder && hasDoc;
    });

    console.log('runExportPsdBatchJob (' + triggerSource + '): พบ ' + eligible.length + ' ตอนที่แปลเสร็จแล้วและพร้อม Export PSD');

    let triggeredCount = 0;
    const triggeredList = [];
    const syncedFromDriveList = [];

    // ประมวลผลจากตอนใหม่สุดไปหาเก่าสุด (เหมือนระบบ Auto OCR)
    const reversed = [...eligible].reverse();

    for (let i = 0; i < reversed.length; i++) {
      if (triggeredCount >= maxBatch) break;
      const item = reversed[i];
      const workLink = String(item.worklink || '');
      const m = workLink.match(/folders\/([a-zA-Z0-9_-]+)/) || workLink.match(/id=([a-zA-Z0-9_-]+)/);
      if (!m) continue;
      const folderId = m[1];
      const manga = mangaMap[String(item.mangaid)];
      const mangaTitle = manga ? (manga.manganame || manga.originalname || '') : '';
      const docUrl = resolveQueueDocUrl(item, manga);
      if (!docUrl) continue;

      // ตรวจสอบใน Google Drive ก่อนว่ามีโฟลเดอร์ย่อย PSD และไฟล์ .psd อยู่แล้วหรือไม่
      let hasPsdInDrive = false;
      let psdSubfolderUrl = '';
      try {
        const parentFolder = DriveApp.getFolderById(folderId);
        const subFolders = parentFolder.getFoldersByName('PSD');
        if (subFolders.hasNext()) {
          const psdFolder = subFolders.next();
          const psdFiles = psdFolder.getFiles();
          while (psdFiles.hasNext()) {
            const pf = psdFiles.next();
            const fn = pf.getName().toLowerCase();
            if (fn.endsWith('.mtp') || fn.endsWith('.psd')) {
              hasPsdInDrive = true;
              psdSubfolderUrl = 'https://drive.google.com/drive/folders/' + psdFolder.getId();
              break;
            }
          }
        }
      } catch (driveErr) {
        console.warn('runExportPsdBatchJob: ไม่สามารถตรวจสอบโฟลเดอร์ PSD ใน Drive ' + folderId + ':', driveErr);
      }

      if (hasPsdInDrive && !forceRun) {
        console.log('โฟลเดอร์ ' + folderId + ' มีไฟล์ .psd ในโฟลเดอร์ย่อย PSD เรียบร้อยแล้ว (ซิงค์สถานะเป็นเสร็จแล้ว)');
        completeExportPsd({
          folderId: folderId,
          queueId: item.queueid,
          psdFolderUrl: psdSubfolderUrl,
          skipChain: true,
          silentTelegram: true
        });
        syncedFromDriveList.push({
          queueId: item.queueid,
          mangaTitle: mangaTitle,
          chapter: item.chapter,
          folderId: folderId
        });
        continue;
      }

      const cleanChapter = String(item.chapter || '').trim();
      console.log('🚀 สั่งรัน Export PSD ไปยัง GitHub Actions:', mangaTitle, 'ตอนที่', cleanChapter, 'Folder:', folderId);

      const res = triggerExportPsdWorkflow({
        queueId: item.queueid,
        folderId: folderId,
        workLink: workLink,
        mangaName: mangaTitle,
        chapterNum: cleanChapter,
        mangaId: item.mangaid,
        docUrl: docUrl,
        font: 'TF LANNA Bold'
      });

      if (res && res.success) {
        triggeredCount++;
        triggeredList.push({
          queueId: item.queueid,
          mangaTitle: mangaTitle,
          chapter: item.chapter,
          folderId: folderId,
          triggeredAt: new Date().toISOString()
        });
        if (triggeredCount < maxBatch) {
          Utilities.sleep(2000);
        }
      }
    }

    const summary = {
      success: true,
      triggerSource: triggerSource,
      checkedAt: new Date().toISOString(),
      totalEligible: eligible.length,
      triggeredCount: triggeredCount,
      triggeredList: triggeredList,
      syncedFromDriveCount: syncedFromDriveList.length,
      syncedFromDriveList: syncedFromDriveList
    };

    try {
      PropertiesService.getScriptProperties().setProperty('EXPORT_PSD_LAST_BATCH_SUMMARY', JSON.stringify(summary));
    } catch (e) {}

    return summary;
  } catch (err) {
    console.error('runExportPsdBatchJob error:', err);
    return { success: false, error: err.toString() };
  } finally {
  }
}

function completeExportPsd(payload) {
  payload = payload || {};
  try {
    const sheet = getSheet(QUEUE_SHEET_NAME);
    const data = sheet.getDataRange().getValues();
    if (data.length <= 1) return { error: 'No queue data' };

    const headers = data[0].map(h => h.toString().toLowerCase().trim());
    const queueIdCol = headers.indexOf('queueid');
    const psdStatusCol = headers.indexOf('psdstatus') + 1;
    const psdTimeCol = headers.indexOf('psdtime') + 1;
    const psdNameCol = headers.indexOf('psdname') + 1;

    const targetQueueId = String(payload.queueId || payload.queue_id || '').trim();
    const targetFolderId = String(payload.folderId || payload.folder_id || '').trim();

    let updatedRow = null;

    for (let r = 1; r < data.length; r++) {
      const qid = String(data[r][queueIdCol]).trim();
      const workLink = String(data[r][headers.indexOf('worklink')] || '');

      let matched = false;
      if (targetQueueId && qid === targetQueueId) {
        matched = true;
      } else if (targetFolderId && workLink.includes(targetFolderId)) {
        matched = true;
      }

      if (matched) {
        const rowNum = r + 1;
        const workLinkCol = headers.indexOf('worklink') + 1;
        let psdFolderUrl = String(payload.psdFolderUrl || payload.psd_folder_url || '').trim();
        const psdFolderId = String(payload.psdFolderId || payload.psd_folder_id || '').trim();
        if (!psdFolderUrl && psdFolderId) {
          psdFolderUrl = 'https://drive.google.com/drive/folders/' + psdFolderId;
        }

        // Verify in Google Drive that the PSD subfolder actually has .psd files before marking เสร็จแล้ว
        const rowFolderMatch = workLink.match(/folders\/([a-zA-Z0-9_-]+)/) || workLink.match(/id=([a-zA-Z0-9_-]+)/);
        const baseFolderId = targetFolderId || (rowFolderMatch ? rowFolderMatch[1] : '');
        let verifiedPsdCount = Number(payload.psdCount || 0);
        if (baseFolderId) {
          try {
            const parentFolder = DriveApp.getFolderById(baseFolderId);
            const subFolders = parentFolder.getFoldersByName('PSD');
            if (subFolders.hasNext()) {
              const psdSub = subFolders.next();
              psdFolderUrl = 'https://drive.google.com/drive/folders/' + psdSub.getId();
              let actualCount = 0;
              const fIter = psdSub.getFiles();
              while (fIter.hasNext()) {
                const fn = fIter.next().getName().toLowerCase();
                if (fn.endsWith('.mtp') || fn.endsWith('.psd')) {
                  actualCount++;
                }
              }
              verifiedPsdCount = actualCount;
            }
          } catch (e) {}
        }

        if (verifiedPsdCount <= 0) {
          console.warn('completeExportPsd: พบจำนวนไฟล์ .psd = 0 ในโฟลเดอร์ ' + baseFolderId + ' ยกเลิกการตั้งสถานะเป็น เสร็จแล้ว');
          if (psdStatusCol > 0) sheet.getRange(rowNum, psdStatusCol).setValue('รอเริ่ม');
          return { success: false, error: 'No .psd files found in Drive PSD subfolder', queueId: qid };
        }

        if (psdStatusCol > 0) sheet.getRange(rowNum, psdStatusCol).setValue('เสร็จแล้ว');
        if (psdTimeCol > 0) sheet.getRange(rowNum, psdTimeCol).setValue(new Date());
        if (psdNameCol > 0) sheet.getRange(rowNum, psdNameCol).setValue('GitHub Actions (Auto PSD)');

        if (workLinkCol > 0 && psdFolderUrl) {
          const currentLink = String(data[r][headers.indexOf('worklink')] || '').trim();
          const cleanedLines = currentLink.split('\n').filter(line => !line.trim().startsWith('[Export PSD]'));
          cleanedLines.push('[Export PSD] ' + psdFolderUrl);
          sheet.getRange(rowNum, workLinkCol).setValue(cleanedLines.filter(Boolean).join('\n'));
        }

        updatedRow = {
          queueId: qid,
          mangaId: data[r][headers.indexOf('mangaid')],
          chapter: data[r][headers.indexOf('chapter')],
          psdstatus: 'เสร็จแล้ว'
        };

        if (!payload.silentTelegram) {
          try {
            const mangaName = getMangaNameById(updatedRow.mangaId);
            sendTelegramNotification(`🎨 <b>Export PSD เสร็จแล้ว!</b>\nเรื่อง: <b>${mangaName}</b>\nตอนที่: ${updatedRow.chapter}\nไฟล์ PSD ถูกจัดเก็บในโฟลเดอร์ย่อย <b>PSD</b> บน Google Drive เรียบร้อยแล้ว`);
          } catch (te) {}
        }

        break;
      }
    }

    if (updatedRow) {
      invalidateCache('workQueue');
      // Auto-Chaining: เมื่อ Export PSD ตอนนี้เสร็จสมบูรณ์ สั่งรันตอนถัดไปที่แปลเสร็จและรอคิวอยู่ทันที
      if (!payload.skipChain) {
        try {
        } catch (e) {}
        try {
          triggerNextPendingExportPsd();
        } catch (chainErr) {
          console.warn('Auto-chain triggerNextPendingExportPsd error:', chainErr);
        }
      }
      return { success: true, updated: updatedRow };
    }
    return { success: false, message: 'Queue item not found' };
  } catch (err) {
    console.error('completeExportPsd error:', err);
    return { success: false, error: err.toString() };
  } finally {
  }
}

/**
 * สั่งรัน Export PSD คิวถัดไปที่แปลเสร็จแล้วอัตโนมัติ (Auto-Chain Export PSD Queue)
 */
function triggerNextPendingExportPsd() {
  console.log('--- Executing triggerNextPendingExportPsd (Auto-Chain Export PSD) ---');
  return runExportPsdBatchJob({
    maxBatch: 1,
    respectActiveLock: false,
    triggerSource: 'auto_chain_next_pending'
  });
}

/**
 * สแกน Google Drive สำหรับตอนที่แปลเสร็จแล้วและมีโฟลเดอร์ย่อย PSD พร้อมไฟล์ .psd อยู่แล้ว
 * เพื่อซิงค์สถานะ psdstatus เป็น 'เสร็จแล้ว' อัตโนมัติ
 */
function syncPsdStatusFromDrive() {
  try {
    const sheet = getSheet(QUEUE_SHEET_NAME);
    const data = sheet.getDataRange().getValues();
    if (data.length <= 1) return { success: true, updatedCount: 0, updated: [] };

    const headers = data[0].map(h => h.toString().toLowerCase().trim());
    const psdStatusCol = headers.indexOf('psdstatus') + 1;
    const psdTimeCol = headers.indexOf('psdtime') + 1;
    const psdNameCol = headers.indexOf('psdname') + 1;
    const workLinkCol = headers.indexOf('worklink') + 1;
    const trIdx = headers.indexOf('translatestatus');
    const psdIdx = headers.indexOf('psdstatus');
    const tsIdx = headers.indexOf('typesetstatus');
    const postIdx = headers.indexOf('poststatus');
    const mangaIdx = headers.indexOf('mangaid');
    const chapIdx = headers.indexOf('chapter');
    const mangaList = getMangaList();
    const mangaMap = {};
    mangaList.forEach(m => { mangaMap[String(m.mangaid)] = m; });
    const now = new Date();
    const updated = [];
    const validPsdList = [];
    const emptyResetList = [];

    for (let i = 1; i < data.length; i++) {
      const tr = trIdx !== -1 ? String(data[i][trIdx] || '').trim() : '';
      const psd = psdIdx !== -1 ? String(data[i][psdIdx] || '').trim().toLowerCase() : '';
      const ts = tsIdx !== -1 ? String(data[i][tsIdx] || '').trim() : '';
      const post = postIdx !== -1 ? String(data[i][postIdx] || '').trim() : '';
      const workLink = workLinkCol > 0 ? String(data[i][workLinkCol - 1] || '') : '';

      const isWaitingPsd = tr === 'เสร็จแล้ว' && psd !== 'เสร็จแล้ว' && psd !== 'skip' && ts !== 'เสร็จแล้ว' && post !== 'เสร็จแล้ว';
      const isMarkedDoneOrHasLink = psd === 'เสร็จแล้ว' || workLink.includes('[Export PSD]');

      if (isWaitingPsd || isMarkedDoneOrHasLink) {
        const match = workLink.match(/folders\/([a-zA-Z0-9_-]+)/) || workLink.match(/id=([a-zA-Z0-9_-]+)/);
        if (!match) continue;
        const folderId = match[1];

        let psdFileCount = 0;
        let psdFolderUrl = '';
        try {
          const parentFolder = DriveApp.getFolderById(folderId);
          const subFolders = parentFolder.getFoldersByName('PSD');
          if (subFolders.hasNext()) {
            const psdFolder = subFolders.next();
            psdFolderUrl = 'https://drive.google.com/drive/folders/' + psdFolder.getId();
            const files = psdFolder.getFiles();
            while (files.hasNext()) {
              const f = files.next();
              const fn = f.getName().toLowerCase();
              if (fn.endsWith('.mtp') || fn.endsWith('.psd')) {
                psdFileCount++;
              }
            }
          }
        } catch (e) {
          continue;
        }

        const rowNum = i + 1;
        const qid = data[i][0];
        const chap = chapIdx !== -1 ? data[i][chapIdx] : '';
        const mid = mangaIdx !== -1 ? data[i][mangaIdx] : '';

        if (psdFileCount > 0) {
          // มีไฟล์ .psd จริงในโฟลเดอร์ PSD
          if (psd !== 'เสร็จแล้ว' && psdStatusCol > 0) {
            sheet.getRange(rowNum, psdStatusCol).setValue('เสร็จแล้ว');
            if (psdTimeCol > 0) sheet.getRange(rowNum, psdTimeCol).setValue(now);
            if (psdNameCol > 0) sheet.getRange(rowNum, psdNameCol).setValue('GitHub Actions (Auto PSD)');
          }
          if (workLinkCol > 0 && psdFolderUrl && !workLink.includes('[Export PSD]')) {
            const updatedLink = workLink.trim() ? (workLink.trim() + '\n[Export PSD] ' + psdFolderUrl) : ('[Export PSD] ' + psdFolderUrl);
            sheet.getRange(rowNum, workLinkCol).setValue(updatedLink);
          }
          const mObj = mangaMap[String(mid)];
          const resolvedDoc = resolveQueueDocUrl({ worklink: workLink }, mObj);
          const info = {
            queueId: qid,
            mangaId: mid,
            mangaName: mObj ? (mObj.manganame || '') : '',
            chapter: chap,
            folderId: folderId,
            docUrl: resolvedDoc,
            psdFolderUrl: psdFolderUrl,
            psdFileCount: psdFileCount
          };
          validPsdList.push(info);
          if (psd !== 'เสร็จแล้ว' || !workLink.includes('[Export PSD]')) {
            updated.push(info);
          }
        } else if (isMarkedDoneOrHasLink) {
          // โฟลเดอร์ PSD ว่างเปล่า (0 ไฟล์ .psd) แต่ถูกตั้งว่า เสร็จแล้ว หรือมีลิงก์โฟลเดอร์เปล่าค้างอยู่ -> รีเซ็ตกลับเป็น รอเริ่ม และเอาลิงก์โฟลเดอร์เปล่าออก
          if (psdStatusCol > 0 && psd === 'เสร็จแล้ว') {
            sheet.getRange(rowNum, psdStatusCol).setValue('รอเริ่ม');
          }
          if (workLinkCol > 0 && workLink.includes('[Export PSD]')) {
            const cleanedLines = workLink.split('\n').filter(line => !line.trim().startsWith('[Export PSD]'));
            sheet.getRange(rowNum, workLinkCol).setValue(cleanedLines.filter(Boolean).join('\n'));
          }
          const resetInfo = {
            queueId: qid,
            mangaId: mid,
            chapter: chap,
            folderId: folderId,
            psdFileCount: 0,
            typesetstatus: ts,
            poststatus: post,
            resetToPending: true
          };
          emptyResetList.push(resetInfo);
          updated.push(resetInfo);
        }
      }
    }

    if (updated.length > 0) {
      invalidateCache('workQueue');
    }
    let oauthToken = '';
    try { oauthToken = ScriptApp.getOAuthToken(); } catch (e) {}
    return {
      success: true,
      updatedCount: updated.length,
      validCount: validPsdList.length,
      emptyResetCount: emptyResetList.length,
      validPsdList: validPsdList,
      emptyResetList: emptyResetList,
      updated: updated,
      oauthToken: oauthToken
    };
  } catch (err) {
    console.error('syncPsdStatusFromDrive error:', err);
    return { success: false, error: err.toString() };
  } finally {
  }
}

/**
 * ฟังก์ชัน Time-Driven Scheduler สำหรับตรวจสอบคิวงานที่แปลเสร็จแล้วและรอ Export PSD
 * สั่งรัน GitHub Actions export_psd.yml อัตโนมัติทีละคิวเพื่อไม่ให้ชนกัน
 */
function scheduledExportPsdJob() {
  console.log('--- Executing scheduledExportPsdJob (GAS Time-Driven Auto Export PSD Trigger) ---');
  return runExportPsdBatchJob({
    maxBatch: 1,
    respectActiveLock: true,
    triggerSource: 'gas_scheduled_psd_trigger'
  });
}

function createExportPsdScheduledTrigger(hours) {
  const h = parseInt(hours) || 1;
  deleteExportPsdScheduledTrigger();
  const trigger = ScriptApp.newTrigger('scheduledExportPsdJob')
    .timeBased()
    .everyHours(h)
    .create();
  return '✓ สร้าง Trigger สั่งรัน Auto Export PSD (สำหรับงานที่แปลเสร็จแล้ว) ไปยัง GitHub Actions ทุกๆ ' + h + ' ชั่วโมงเรียบร้อยแล้ว (TriggerID: ' + trigger.getUniqueId() + ')';
}

function deleteExportPsdScheduledTrigger() {
  const triggers = ScriptApp.getProjectTriggers();
  let deleted = 0;
  triggers.forEach(t => {
    if (t.getHandlerFunction() === 'scheduledExportPsdJob' || t.getHandlerFunction() === 'runExportPsdBatchJob') {
      ScriptApp.deleteTrigger(t);
      deleted++;
    }
  });
  return '✓ ลบ Trigger Auto Export PSD เก่าเรียบร้อยแล้ว (' + deleted + ' รายการ)';
}

function resolveOcrLanguage(item, manga) {
  const tsType = String((item && (item.typesettype || item.typesetratetype)) || '').toLowerCase();
  const scGroup = String((manga && manga.scangroup) || '').toLowerCase();
  const mName = String((manga && (manga.manganame || manga.originalname)) || '').toLowerCase();

  if (tsType.includes('อังกฤษ') || tsType.includes('en') || tsType.includes('eng') || scGroup.includes('kero')) {
    return 'en';
  }
  if (tsType.includes('ญี่ปุ่น') || tsType.includes('jp') || tsType.includes('japan')) {
    return 'japan';
  }
  if (tsType.includes('เกาหลี') || tsType.includes('kr') || tsType.includes('korean')) {
    return 'korean';
  }
  return 'ch';
}

function scheduledMangaOcr6HourJob() {
  console.log('--- Executing scheduledMangaOcr6HourJob (GAS Scheduled Step 2 OCR & Step 5 Export PSD Trigger -> GitHub Actions) ---');
  try {
    syncOcrStatusFromDrive();
  } catch (syncErr) {
    console.warn('syncOcrStatusFromDrive pre-check warning:', syncErr);
  }

  let psdScheduleResult = null;
  try {
    const queue = getWorkQueue(true);
    const mangaList = getMangaList();

    // 1. ค้นหาคิวงานที่สเต็ป 1 (อัป raw) เสร็จแล้ว และสเต็ป 3 (QC ดึงคำ) กำลังรอเริ่ม
    const pendingItems = queue.filter(q => {
      const upDone = String(q.uploadstatus || '').trim() === 'เสร็จแล้ว';
      const exWaiting = String(q.extractstatus || '').trim() === 'รอเริ่ม';
      const hasLink = q.worklink && String(q.worklink).includes('drive.google.com/drive/folders/');
      const manga = mangaList.find(m => String(m.mangaid) === String(q.mangaid));
      const isPratchaya = String(q.translatorname || (manga && manga.lockedtranslator) || '').toLowerCase().includes('pratchaya');
      const isOcrSkip = String(q.ocrstatus || '').toLowerCase() === 'skip';
      const isOcrDone = String(q.ocrstatus || '').trim() === 'เสร็จแล้ว';
      return upDone && exWaiting && hasLink && !isPratchaya && !isOcrSkip && !isOcrDone;
    });

    console.log('พบ ' + pendingItems.length + ' ตอนที่ผ่านสเต็ป 1 (อัป raw) และรอรันสเต็ป 2 (ดึงคำออโต้)');

    let triggeredCount = 0;
    const triggeredList = [];

    // ประมวลผลจากตอนใหม่สุดไปหาเก่าสุด ครั้งละไม่เกิน 3 ตอน เพื่อไม่ให้รันซ้อนกันเกินลิมิต
    const reversed = [...pendingItems].reverse();
    for (let i = 0; i < reversed.length && triggeredCount < 3; i++) {
      const item = reversed[i];
      const match = String(item.worklink).match(/folders\/([a-zA-Z0-9_-]+)/);
      if (!match) continue;
      const folderId = match[1];

      // ตรวจสอบใน Google Drive ว่าโฟลเดอร์นี้มีไฟล์ .mtp หรือยัง
      let hasMtp = false;
      let mtpFileId = '';
      try {
        const folder = DriveApp.getFolderById(folderId);
        const files = folder.getFiles();
        while (files.hasNext()) {
          const f = files.next();
          const fn = f.getName().toLowerCase();
          if (fn.endsWith('.mtp')) {
            hasMtp = true;
            mtpFileId = f.getId();
            break;
          }
        }
      } catch (err) {
        console.warn('ไม่สามารถเข้าถึงโฟลเดอร์ Drive ' + folderId + ':', err);
      }

      if (hasMtp) {
        console.log('โฟลเดอร์ ' + folderId + ' มีไฟล์ .mtp เรียบร้อยแล้ว (อัปเดต ocrstatus เป็นเสร็จแล้ว)');
        completeMangaOcr({
          folderId: folderId,
          queueId: item.queueid,
          mtpFileId: mtpFileId
        });
        continue;
      }

      const manga = mangaList.find(m => String(m.mangaid) === String(item.mangaid));
      const mangaTitle = manga ? (manga.manganame || manga.originalname || '') : '';
      const cleanChapter = String(item.chapter || '').replace(/[^\d.]/g, '');
      const rawUrl = manga ? (manga.rawurl || manga.sourceurl || '') : '';
      const isComix = rawUrl.toLowerCase().includes('comix.to') || String(item.worklink || '').toLowerCase().includes('comix.to');

      console.log('🚀 สั่งรันสเต็ป 2 (ดึงคำออโต้) ไปยัง GitHub Actions:', mangaTitle, 'ตอนที่', cleanChapter, 'Folder:', folderId);
      const res = triggerMangaOcrWorkflow({
        queueId: item.queueid,
        folderId: folderId,
        mangaName: mangaTitle,
        chapterNum: cleanChapter,
        lang: resolveOcrLanguage(item, manga),
        sourceUrl: rawUrl,
        mangaId: item.mangaid,
        readingDirection: isComix ? 'rtl' : 'ltr'
      });

      if (res && res.success) {
        triggeredCount++;
        triggeredList.push({
          queueId: item.queueid,
          mangaTitle: mangaTitle,
          chapter: cleanChapter,
          folderId: folderId,
          triggeredAt: new Date().toISOString()
        });
        // ทำเครื่องหมาย "กำลังทำ" ใน Sheet ทันที
        try {
          const sheet = getSheet(QUEUE_SHEET_NAME);
          const qData = sheet.getDataRange().getValues();
          const qHeaders = qData[0].map(h => h.toString().toLowerCase().trim());
          const ocrCol = qHeaders.indexOf('ocrstatus') + 1;
          const ocrTimeCol = qHeaders.indexOf('ocrtime') + 1;
          const ocrNameCol = qHeaders.indexOf('ocrname') + 1;
          for (let r = 1; r < qData.length; r++) {
            if (String(qData[r][0]).trim() === String(item.queueid).trim()) {
              if (ocrCol > 0) sheet.getRange(r + 1, ocrCol).setValue('กำลังทำ');
              if (ocrTimeCol > 0) sheet.getRange(r + 1, ocrTimeCol).setValue(new Date());
              if (ocrNameCol > 0) sheet.getRange(r + 1, ocrNameCol).setValue('GitHub Actions (Auto OCR)');
              break;
            }
          }
        } catch (mErr) {
          console.warn('Could not mark ocrstatus=กำลังทำ in scheduled job:', mErr);
        }
        Utilities.sleep(2000);
      }
    }


    // 2. ตรวจสอบและสั่งรันคิวงานที่แปลเสร็จแล้วและรอ Export PSD ต่อเนื่องในรอบเดียวกัน
    try {
      psdScheduleResult = scheduledExportPsdJob();
    } catch (psdErr) {
      console.warn('scheduledExportPsdJob inside scheduledMangaOcr6HourJob warning:', psdErr);
    }

    const summaryResult = {
      triggeredAt: new Date().toISOString(),
      totalEligible: pendingItems.length,
      triggeredCount: triggeredCount,
      triggeredList: triggeredList,
      psdScheduleResult: psdScheduleResult
    };

    try {
      PropertiesService.getScriptProperties().setProperty('MANGA_OCR_SCHEDULED_BATCH_LATEST', JSON.stringify(summaryResult));
    } catch (e) {}

    console.log('scheduledMangaOcr6HourJob summary:', summaryResult);
    return summaryResult;
  } catch (err) {
    console.error('scheduledMangaOcr6HourJob error:', err);
    return { error: err.toString() };
  } finally {
  }
}

function createMangaOcrScheduledTrigger(hours) {
  const h = parseInt(hours) || 6;
  deleteMangaOcr6HourTrigger();
  const trigger = ScriptApp.newTrigger('scheduledMangaOcr6HourJob')
    .timeBased()
    .everyHours(h)
    .create();
  let psdTriggerMsg = '';
  try {
    psdTriggerMsg = ' | ' + createExportPsdScheduledTrigger(1);
  } catch (e) {
    console.warn('createExportPsdScheduledTrigger warning:', e);
  }
  return '✓ สร้าง Trigger สั่งรัน Manga OCR (ทุก ' + h + ' ชม.) และ Auto Export PSD (ทุก 1 ชม.) ไปยัง GitHub Actions เรียบร้อยแล้ว (OCR TriggerID: ' + trigger.getUniqueId() + ')' + psdTriggerMsg;
}

function createMangaOcr6HourTrigger() {
  return createMangaOcrScheduledTrigger(6);
}

function deleteMangaOcr6HourTrigger() {
  const triggers = ScriptApp.getProjectTriggers();
  let deleted = 0;
  triggers.forEach(t => {
    if (t.getHandlerFunction() === 'scheduledMangaOcr6HourJob' || t.getHandlerFunction() === 'triggerMangaOcrWorkflow') {
      ScriptApp.deleteTrigger(t);
      deleted++;
    }
  });
  return '✓ ลบ Trigger เก่าเรียบร้อยแล้ว (' + deleted + ' รายการ)';
}

function getMangaOcrStatus() {
  let lastTrigger = null;
  let lastBatch = null;
  let lastPsdTrigger = null;
  let lastPsdBatch = null;
  let is6HourTriggerActive = false;
  let isPsdTriggerActive = false;

  try {
    const rawTrigger = PropertiesService.getScriptProperties().getProperty('MANGA_OCR_LAST_PIPELINE_TRIGGER');
    if (rawTrigger) lastTrigger = JSON.parse(rawTrigger);
  } catch (e) {}

  try {
    const rawBatch = PropertiesService.getScriptProperties().getProperty('MANGA_OCR_SCHEDULED_BATCH_LATEST');
    if (rawBatch) lastBatch = JSON.parse(rawBatch);
  } catch (e) {}

  try {
    const rawPsdTrigger = PropertiesService.getScriptProperties().getProperty('EXPORT_PSD_LAST_PIPELINE_TRIGGER');
    if (rawPsdTrigger) lastPsdTrigger = JSON.parse(rawPsdTrigger);
  } catch (e) {}

  try {
    const rawPsdBatch = PropertiesService.getScriptProperties().getProperty('EXPORT_PSD_LAST_BATCH_SUMMARY');
    if (rawPsdBatch) lastPsdBatch = JSON.parse(rawPsdBatch);
  } catch (e) {}

  try {
    const triggers = ScriptApp.getProjectTriggers();
    is6HourTriggerActive = triggers.some(t => t.getHandlerFunction() === 'scheduledMangaOcr6HourJob');
    isPsdTriggerActive = triggers.some(t => t.getHandlerFunction() === 'scheduledExportPsdJob' || t.getHandlerFunction() === 'scheduledMangaOcr6HourJob');
  } catch (e) {}

  let pendingCount = 0;
  let skippedCount = 0;
  let doneCount = 0;
  let totalTasks = 0;

  let pendingPsd = 0;
  let skippedPsd = 0;
  let donePsd = 0;

  try {
    const sheet = getSheet(QUEUE_SHEET_NAME);
    const data = sheet.getDataRange().getValues();
    if (data.length > 1) {
      totalTasks = data.length - 1;
      const headers = data[0].map(h => h.toString().toLowerCase().trim());
      const upIdx = headers.indexOf('uploadstatus');
      const exIdx = headers.indexOf('extractstatus');
      const ocrIdx = headers.indexOf('ocrstatus');
      const extNameIdx = headers.indexOf('extractorname');
      const trIdx = headers.indexOf('translatestatus');
      const trNameIdx = headers.indexOf('translatorname');
      const psdIdx = headers.indexOf('psdstatus');
      const tsIdx = headers.indexOf('typesetstatus');
      const pubIdx = headers.indexOf('publishstatus');
      const postIdx = headers.indexOf('poststatus');

      for (let i = 1; i < data.length; i++) {
        const up = String(data[i][upIdx] || '').trim();
        const ex = String(data[i][exIdx] || '').trim();
        const ocr = String(data[i][ocrIdx] || '').trim().toLowerCase();
        const ext = String(data[i][extNameIdx] || '').toLowerCase();
        const tr = trIdx !== -1 ? String(data[i][trIdx] || '').trim() : '';
        const trName = trNameIdx !== -1 ? String(data[i][trNameIdx] || '').toLowerCase() : '';
        const psd = psdIdx !== -1 ? String(data[i][psdIdx] || '').trim().toLowerCase() : '';
        const ts = tsIdx !== -1 ? String(data[i][tsIdx] || '').trim() : '';
        const pub = pubIdx !== -1 ? String(data[i][pubIdx] || '').trim() : '';
        const post = postIdx !== -1 ? String(data[i][postIdx] || '').trim() : '';

        const isKikDone = (ext.includes('kikuk') || ext.includes('kik')) && ex === 'เสร็จแล้ว';

        if (ocr === 'skip' || isKikDone) {
          skippedCount++;
        } else if (ocr === 'เสร็จแล้ว') {
          doneCount++;
        } else if (up === 'เสร็จแล้ว' && ex === 'รอเริ่ม') {
          pendingCount++;
        }

        const isPrat = trName.includes('pratchaya');
        if (psd === 'skip' || isPrat) {
          skippedPsd++;
        } else if (psd === 'เสร็จแล้ว' || ts === 'เสร็จแล้ว' || pub === 'เสร็จแล้ว' || post === 'เสร็จแล้ว') {
          donePsd++;
        } else if (tr === 'เสร็จแล้ว' && ts !== 'เสร็จแล้ว' && pub !== 'เสร็จแล้ว' && post !== 'เสร็จแล้ว') {
          pendingPsd++;
        }
      }
    }
  } catch (e) {}

  return {
    success: true,
    is6HourTriggerActive: is6HourTriggerActive,
    isPsdTriggerActive: isPsdTriggerActive,
    lastPipelineTrigger: lastTrigger,
    lastBatchSummary: lastBatch,
    lastPsdTrigger: lastPsdTrigger,
    lastPsdBatchSummary: lastPsdBatch,
    stats: {
      totalTasks: totalTasks,
      pendingOcr: pendingCount,
      skippedOcr: skippedCount,
      doneOcr: doneCount,
      pendingPsd: pendingPsd,
      skippedPsd: skippedPsd,
      donePsd: donePsd
    }
  };
}

function saveReadRealmGrowthData(payload) {
  if (!payload) return { error: 'No payload provided' };
  try {
    const comics = payload.comics || [];
    const recordedAt = payload.pipeline_recorded_at || new Date().toISOString();
    const dateRef = payload.date_reference || recordedAt.substring(0, 10);

    const summary = {
      pipeline_recorded_at: recordedAt,
      date_reference: dateRef,
      total_comics: payload.total_comics || comics.length,
      total_sales_portfolio: payload.total_sales_portfolio || 0,
      total_views_portfolio: payload.total_views_portfolio || 0,
      lionking_sales: payload.lionking_sales || 0,
      lionking_views: payload.lionking_views || 0,
      adieu_sales: payload.adieu_sales || 0,
      adieu_views: payload.adieu_views || 0,
      top_sales_comic: payload.top_sales_comic || '',
      top_growth_comic_7d: payload.top_growth_comic_7d || '',
      top_growth_comic_30d: payload.top_growth_comic_30d || '',
      has_7d_baseline: payload.has_7d_baseline || false,
      has_30d_baseline: payload.has_30d_baseline || false,
      updated_at: new Date().toISOString()
    };
    PropertiesService.getScriptProperties().setProperty('READREALM_GROWTH_LATEST_SUMMARY', JSON.stringify(summary));

    // -------------------------------------------------------------
    // STRATEGY 1: Overwrite Current Snapshot (Max 237 rows - Zero Bloat)
    // -------------------------------------------------------------
    if (comics.length > 0) {
      const sheet = getSheet(READREALM_GROWTH_SHEET_NAME);
      sheet.clearContents();
      const headers = [
        'RecordedAt', 'Date', 'ComicID', 'Subject', 'Account',
        'TotalSales', 'TotalViews', 'ChaptersCount', 'LastChapterUpdate', 'DaysInactive',
        'SalesDelta7d', 'SalesGrowthPct7d', 'ViewsDelta7d', 'ViewsGrowthPct7d',
        'SalesDelta30d', 'SalesGrowthPct30d', 'ViewsDelta30d', 'ViewsGrowthPct30d',
        'MonthlySales'
      ];
      sheet.appendRow(headers);
      sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold').setBackground('#3b82f6').setFontColor('#ffffff');

      const rows = comics.map(c => [
        recordedAt,
        dateRef,
        c.comic_id || '',
        c.subject || '',
        c.account || '',
        c.total_sales || 0,
        c.total_views || 0,
        c.chapters_count || 0,
        c.last_chapter_updated_at || '',
        c.days_inactive != null ? c.days_inactive : 0,
        (c.growth_7d && c.growth_7d.sales_delta) || 0,
        (c.growth_7d && c.growth_7d.sales_growth_pct) || 0,
        (c.growth_7d && c.growth_7d.views_delta) || 0,
        (c.growth_7d && c.growth_7d.views_growth_pct) || 0,
        (c.growth_30d && c.growth_30d.sales_delta) || 0,
        (c.growth_30d && c.growth_30d.sales_growth_pct) || 0,
        (c.growth_30d && c.growth_30d.views_delta) || 0,
        (c.growth_30d && c.growth_30d.views_growth_pct) || 0,
        JSON.stringify(c.monthly_sales || {})
      ]);

      if (rows.length > 0) {
        sheet.getRange(2, 1, rows.length, headers.length).setValues(rows);
      }
    }

    // -------------------------------------------------------------
    // STRATEGY 3: Append 1 Summary Row to Portfolio Timeline Sheet
    // (~1,460 rows/year - Lightweight & Perfect for Long-term Charts)
    // -------------------------------------------------------------
    let timeStr = '';
    try {
      const dObj = new Date(recordedAt);
      timeStr = Utilities.formatDate(dObj, 'Asia/Bangkok', 'HH:mm');
    } catch (e) {
      timeStr = '';
    }

    const timelineSheet = getSheet(READREALM_TIMELINE_SHEET_NAME);
    const lastRow = timelineSheet.getLastRow();

    const summaryRow = [
      recordedAt,
      dateRef,
      timeStr,
      payload.total_sales_portfolio || 0,
      payload.total_views_portfolio || 0,
      payload.total_comics || comics.length,
      payload.lionking_sales || 0,
      payload.lionking_views || 0,
      payload.adieu_sales || 0,
      payload.adieu_views || 0,
      payload.top_sales_comic || '',
      payload.top_growth_comic_7d || '',
      payload.top_growth_comic_30d || '',
      '6H Auto Snapshot'
    ];

    let shouldUpdateLast = false;
    if (lastRow > 1) {
      const lastRecorded = timelineSheet.getRange(lastRow, 1).getValue().toString();
      if (lastRecorded) {
        const diffMs = Math.abs(new Date(recordedAt).getTime() - new Date(lastRecorded).getTime());
        // If re-triggered within 45 minutes, update last row instead of adding duplicate
        if (diffMs < 45 * 60 * 1000) {
          shouldUpdateLast = true;
        }
      }
    }

    if (shouldUpdateLast) {
      timelineSheet.getRange(lastRow, 1, 1, summaryRow.length).setValues([summaryRow]);
    } else {
      timelineSheet.appendRow(summaryRow);
    }

    return {
      success: true,
      saved_count: comics.length,
      timeline_row: shouldUpdateLast ? lastRow : lastRow + 1,
      summary: summary
    };
  } catch (err) {
    return { error: 'Save ReadRealm Growth Data Failed: ' + err.toString() };
  } finally {
  }
}

function getReadRealmGrowthData() {
  try {
    let summary = null;
    try {
      const sStr = PropertiesService.getScriptProperties().getProperty('READREALM_GROWTH_LATEST_SUMMARY');
      if (sStr) summary = JSON.parse(sStr);
    } catch (e) {}

    const sheet = getSheet(READREALM_GROWTH_SHEET_NAME);
    const data = sheet.getDataRange().getValues();
    if (data.length <= 1) {
      return { success: true, summary: summary, comics: [], timeline: [] };
    }

    const headers = data[0].map(h => h.toString().toLowerCase().trim());
    const comics = [];
    for (let i = 1; i < data.length; i++) {
      const row = data[i];
      comics.push({
        recorded_at: row[headers.indexOf('recordedat')],
        date: row[headers.indexOf('date')],
        comic_id: row[headers.indexOf('comicid')],
        subject: row[headers.indexOf('subject')],
        account: row[headers.indexOf('account')],
        total_sales: row[headers.indexOf('totalsales')],
        total_views: row[headers.indexOf('totalviews')],
        chapters_count: row[headers.indexOf('chapterscount')],
        last_chapter_updated_at: headers.indexOf('lastchapterupdate') !== -1 ? row[headers.indexOf('lastchapterupdate')] : '',
        days_inactive: headers.indexOf('daysinactive') !== -1 ? row[headers.indexOf('daysinactive')] : 0,
        is_inactive_30d: (headers.indexOf('daysinactive') !== -1 ? row[headers.indexOf('daysinactive')] : 0) > 30,
        growth_7d: {
          sales_delta: row[headers.indexOf('salesdelta7d')],
          sales_growth_pct: row[headers.indexOf('salesgrowthpct7d')],
          views_delta: row[headers.indexOf('viewsdelta7d')],
          views_growth_pct: row[headers.indexOf('viewsgrowthpct7d')]
        },
        growth_30d: {
          sales_delta: row[headers.indexOf('salesdelta30d')],
          sales_growth_pct: row[headers.indexOf('salesgrowthpct30d')],
          views_delta: row[headers.indexOf('viewsdelta30d')],
          views_growth_pct: row[headers.indexOf('viewsgrowthpct30d')]
        },
        monthly_sales: (headers.indexOf('monthlysales') !== -1 && row[headers.indexOf('monthlysales')]) ? (function() {
          try { return JSON.parse(row[headers.indexOf('monthlysales')]); } catch(e) { return {}; }
        })() : {}
      });
    }

    // Read recent Portfolio Timeline Summary entries
    let timeline = [];
    try {
      const tSheet = getSheet(READREALM_TIMELINE_SHEET_NAME);
      const tData = tSheet.getDataRange().getValues();
      if (tData.length > 1) {
        const tHeaders = tData[0].map(h => h.toString().toLowerCase().trim());
        const startIdx = Math.max(1, tData.length - 60); // latest 60 records (~15 days)
        for (let i = startIdx; i < tData.length; i++) {
          const r = tData[i];
          timeline.push({
            recorded_at: r[tHeaders.indexOf('recordedat')],
            date: r[tHeaders.indexOf('date')],
            time: r[tHeaders.indexOf('time')],
            total_sales: r[tHeaders.indexOf('totalsalesportfolio')],
            total_views: r[tHeaders.indexOf('totalviewsportfolio')],
            total_comics: r[tHeaders.indexOf('totalcomics')],
            lionking_sales: r[tHeaders.indexOf('lionkingsales')],
            lionking_views: r[tHeaders.indexOf('lionkingviews')],
            adieu_sales: r[tHeaders.indexOf('adieusales')],
            adieu_views: r[tHeaders.indexOf('adieuviews')],
            top_sales_comic: r[tHeaders.indexOf('topsalescomic')],
            top_growth_7d: r[tHeaders.indexOf('topgrowthcomic7d')],
            top_growth_30d: r[tHeaders.indexOf('topgrowthcomic30d')]
          });
        }
      }
    } catch (e) {}

    return {
      success: true,
      summary: summary,
      total_comics: comics.length,
      comics: comics,
      timeline: timeline
    };
  } catch (err) {
    return { error: 'Get ReadRealm Growth Data Failed: ' + err.toString() };
  }
}


// =========================================================================
// KAIREW GROWTH TRACKER FUNCTIONS
// =========================================================================

function saveKairewGrowthData(payload) {
  if (!payload) return { error: 'No payload provided' };
  try {
    const comics = payload.comics || [];
    const recordedAt = payload.pipeline_recorded_at || new Date().toISOString();
    const dateRef = payload.date_reference || recordedAt.substring(0, 10);

    const summary = {
      pipeline_recorded_at: recordedAt,
      date_reference: dateRef,
      total_comics: payload.total_comics || comics.length,
      total_sales_portfolio: payload.total_sales_portfolio || 0,
      total_views_portfolio: payload.total_views_portfolio || 0,
      top_sales_comic: payload.top_sales_comic || '',
      total_inactive_30d: payload.total_inactive_30d || 0,
      total_active_30d: payload.total_active_30d || 0,
      has_7d_baseline: payload.has_7d_baseline || false,
      has_30d_baseline: payload.has_30d_baseline || false,
      updated_at: new Date().toISOString()
    };
    PropertiesService.getScriptProperties().setProperty('KAIREW_GROWTH_LATEST_SUMMARY', JSON.stringify(summary));

    // STRATEGY 1: Overwrite Current Snapshot (Max 80 rows - Zero Bloat)
    if (comics.length > 0) {
      const sheet = getSheet(KAIREW_GROWTH_SHEET_NAME);
      sheet.clearContents();
      const headers = [
        'RecordedAt', 'Date', 'ComicID', 'Subject', 'Account',
        'TotalSales', 'TotalViews', 'ChaptersCount', 'LastChapterUpdate', 'DaysInactive',
        'SalesDelta7d', 'SalesGrowthPct7d', 'ViewsDelta7d', 'ViewsGrowthPct7d',
        'SalesDelta30d', 'SalesGrowthPct30d', 'ViewsDelta30d', 'ViewsGrowthPct30d',
        'MonthlySales'
      ];
      sheet.appendRow(headers);
      sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold').setBackground('#059669').setFontColor('#ffffff');

      const rows = comics.map(c => [
        recordedAt,
        dateRef,
        c.comic_id || '',
        c.subject || '',
        c.account || '',
        c.total_sales || 0,
        c.total_views || 0,
        c.chapters_count || 0,
        c.last_chapter_updated_at || '',
        c.days_inactive != null ? c.days_inactive : 0,
        (c.growth_7d && c.growth_7d.sales_delta) || 0,
        (c.growth_7d && c.growth_7d.sales_growth_pct) || 0,
        (c.growth_7d && c.growth_7d.views_delta) || 0,
        (c.growth_7d && c.growth_7d.views_growth_pct) || 0,
        (c.growth_30d && c.growth_30d.sales_delta) || 0,
        (c.growth_30d && c.growth_30d.sales_growth_pct) || 0,
        (c.growth_30d && c.growth_30d.views_delta) || 0,
        (c.growth_30d && c.growth_30d.views_growth_pct) || 0,
        JSON.stringify(c.monthly_sales || {})
      ]);

      if (rows.length > 0) {
        sheet.getRange(2, 1, rows.length, headers.length).setValues(rows);
      }
    }

    // STRATEGY 3: Append 1 Summary Row to Timeline Sheet
    let timeStr = '';
    try {
      const dObj = new Date(recordedAt);
      timeStr = Utilities.formatDate(dObj, 'Asia/Bangkok', 'HH:mm');
    } catch (e) {
      timeStr = '';
    }

    const timelineSheet = getSheet(KAIREW_TIMELINE_SHEET_NAME);
    const lastRow = timelineSheet.getLastRow();

    const summaryRow = [
      recordedAt,
      dateRef,
      timeStr,
      payload.total_sales_portfolio || 0,
      payload.total_views_portfolio || 0,
      payload.total_comics || comics.length,
      payload.top_sales_comic || '',
      payload.total_inactive_30d || 0,
      payload.total_active_30d || 0,
      '6H Auto Snapshot'
    ];

    let shouldUpdateLast = false;
    if (lastRow > 1) {
      const lastRecorded = timelineSheet.getRange(lastRow, 1).getValue().toString();
      if (lastRecorded) {
        const diffMs = Math.abs(new Date(recordedAt).getTime() - new Date(lastRecorded).getTime());
        if (diffMs < 45 * 60 * 1000) {
          shouldUpdateLast = true;
        }
      }
    }

    if (shouldUpdateLast) {
      timelineSheet.getRange(lastRow, 1, 1, summaryRow.length).setValues([summaryRow]);
    } else {
      timelineSheet.appendRow(summaryRow);
    }

    return {
      success: true,
      saved_count: comics.length,
      timeline_row: shouldUpdateLast ? lastRow : lastRow + 1,
      summary: summary
    };
  } catch (err) {
    return { error: 'Save Kairew Growth Data Failed: ' + err.toString() };
  } finally {
  }
}

function getKairewGrowthData() {
  try {
    let summary = null;
    try {
      const sStr = PropertiesService.getScriptProperties().getProperty('KAIREW_GROWTH_LATEST_SUMMARY');
      if (sStr) summary = JSON.parse(sStr);
    } catch (e) {}

    const sheet = getSheet(KAIREW_GROWTH_SHEET_NAME);
    const data = sheet.getDataRange().getValues();
    if (data.length <= 1) {
      return { success: true, summary: summary, comics: [], timeline: [] };
    }

    const headers = data[0].map(h => h.toString().toLowerCase().trim());
    const comics = [];
    for (let i = 1; i < data.length; i++) {
      const row = data[i];
      comics.push({
        recorded_at: row[headers.indexOf('recordedat')],
        date: row[headers.indexOf('date')],
        comic_id: row[headers.indexOf('comicid')],
        subject: row[headers.indexOf('subject')],
        platform: 'kairew',
        account: row[headers.indexOf('account')],
        total_sales: row[headers.indexOf('totalsales')],
        total_views: row[headers.indexOf('totalviews')],
        chapters_count: row[headers.indexOf('chapterscount')],
        last_chapter_updated_at: headers.indexOf('lastchapterupdate') !== -1 ? row[headers.indexOf('lastchapterupdate')] : '',
        days_inactive: headers.indexOf('daysinactive') !== -1 ? row[headers.indexOf('daysinactive')] : 0,
        is_inactive_30d: (headers.indexOf('daysinactive') !== -1 ? row[headers.indexOf('daysinactive')] : 0) > 30,
        growth_7d: {
          sales_delta: row[headers.indexOf('salesdelta7d')],
          sales_growth_pct: row[headers.indexOf('salesgrowthpct7d')],
          views_delta: row[headers.indexOf('viewsdelta7d')],
          views_growth_pct: row[headers.indexOf('viewsgrowthpct7d')]
        },
        growth_30d: {
          sales_delta: row[headers.indexOf('salesdelta30d')],
          sales_growth_pct: row[headers.indexOf('salesgrowthpct30d')],
          views_delta: row[headers.indexOf('viewsdelta30d')],
          views_growth_pct: row[headers.indexOf('viewsgrowthpct30d')]
        },
        monthly_sales: (headers.indexOf('monthlysales') !== -1 && row[headers.indexOf('monthlysales')]) ? (function() {
          try { return JSON.parse(row[headers.indexOf('monthlysales')]); } catch(e) { return {}; }
        })() : {}
      });
    }

    let timeline = [];
    try {
      const tSheet = getSheet(KAIREW_TIMELINE_SHEET_NAME);
      const tData = tSheet.getDataRange().getValues();
      if (tData.length > 1) {
        const tHeaders = tData[0].map(h => h.toString().toLowerCase().trim());
        const startIdx = Math.max(1, tData.length - 60);
        for (let i = startIdx; i < tData.length; i++) {
          const r = tData[i];
          timeline.push({
            recorded_at: r[tHeaders.indexOf('recordedat')],
            date: r[tHeaders.indexOf('date')],
            time: r[tHeaders.indexOf('time')],
            total_sales: r[tHeaders.indexOf('totalsalesportfolio')],
            total_views: r[tHeaders.indexOf('totalviewsportfolio')],
            total_comics: r[tHeaders.indexOf('totalcomics')],
            top_sales_comic: r[tHeaders.indexOf('topsalescomic')],
            total_inactive_30d: r[tHeaders.indexOf('inactivecount30d')],
            total_active_30d: r[tHeaders.indexOf('activecount30d')]
          });
        }
      }
    } catch (e) {}

    return {
      success: true,
      summary: summary,
      total_comics: comics.length,
      comics: comics,
      timeline: timeline
    };
  } catch (err) {
    return { error: 'Get Kairew Growth Data Failed: ' + err.toString() };
  }
}

// =========================================================================
// CHAPLY GROWTH TRACKER FUNCTIONS
// =========================================================================

function saveChaplyGrowthData(payload) {
  if (!payload) return { error: 'No payload provided' };
  try {
    const comics = payload.comics || [];
    const recordedAt = payload.pipeline_recorded_at || new Date().toISOString();
    const dateRef = payload.date_reference || recordedAt.substring(0, 10);

    const summary = {
      pipeline_recorded_at: recordedAt,
      date_reference: dateRef,
      total_comics: payload.total_comics || comics.length,
      total_sales_portfolio: payload.total_sales_portfolio || 0,
      total_views_portfolio: payload.total_views_portfolio || 0,
      top_sales_comic: payload.top_sales_comic || '',
      total_inactive_30d: payload.total_inactive_30d || 0,
      total_active_30d: payload.total_active_30d || 0,
      has_7d_baseline: payload.has_7d_baseline || false,
      has_30d_baseline: payload.has_30d_baseline || false,
      updated_at: new Date().toISOString()
    };
    PropertiesService.getScriptProperties().setProperty('CHAPLY_GROWTH_LATEST_SUMMARY', JSON.stringify(summary));

    // STRATEGY 1: Overwrite Current Snapshot (Max 68 rows - Zero Bloat)
    if (comics.length > 0) {
      const sheet = getSheet(CHAPLY_GROWTH_SHEET_NAME);
      sheet.clearContents();
      const headers = [
        'RecordedAt', 'Date', 'ComicID', 'Subject', 'Account',
        'TotalSales', 'TotalViews', 'ChaptersCount', 'LastChapterUpdate', 'DaysInactive',
        'SalesDelta7d', 'SalesGrowthPct7d', 'ViewsDelta7d', 'ViewsGrowthPct7d',
        'SalesDelta30d', 'SalesGrowthPct30d', 'ViewsDelta30d', 'ViewsGrowthPct30d'
      ];
      sheet.appendRow(headers);
      sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold').setBackground('#ea580c').setFontColor('#ffffff');

      const rows = comics.map(c => [
        recordedAt,
        dateRef,
        c.comic_id || '',
        c.subject || '',
        c.account || '',
        c.total_sales || 0,
        c.total_views || 0,
        c.chapters_count || 0,
        c.last_chapter_updated_at || '',
        c.days_inactive != null ? c.days_inactive : 0,
        (c.growth_7d && c.growth_7d.sales_delta) || 0,
        (c.growth_7d && c.growth_7d.sales_growth_pct) || 0,
        (c.growth_7d && c.growth_7d.views_delta) || 0,
        (c.growth_7d && c.growth_7d.views_growth_pct) || 0,
        (c.growth_30d && c.growth_30d.sales_delta) || 0,
        (c.growth_30d && c.growth_30d.sales_growth_pct) || 0,
        (c.growth_30d && c.growth_30d.views_delta) || 0,
        (c.growth_30d && c.growth_30d.views_growth_pct) || 0
      ]);

      if (rows.length > 0) {
        sheet.getRange(2, 1, rows.length, headers.length).setValues(rows);
      }
    }

    // STRATEGY 3: Append 1 Summary Row to Timeline Sheet
    let timeStr = '';
    try {
      const dObj = new Date(recordedAt);
      timeStr = Utilities.formatDate(dObj, 'Asia/Bangkok', 'HH:mm');
    } catch (e) {
      timeStr = '';
    }

    const timelineSheet = getSheet(CHAPLY_TIMELINE_SHEET_NAME);
    const lastRow = timelineSheet.getLastRow();

    const summaryRow = [
      recordedAt,
      dateRef,
      timeStr,
      payload.total_sales_portfolio || 0,
      payload.total_views_portfolio || 0,
      payload.total_comics || comics.length,
      payload.top_sales_comic || '',
      payload.total_inactive_30d || 0,
      payload.total_active_30d || 0,
      '6H Auto Snapshot'
    ];

    let shouldUpdateLast = false;
    if (lastRow > 1) {
      const lastRecorded = timelineSheet.getRange(lastRow, 1).getValue().toString();
      if (lastRecorded) {
        const diffMs = Math.abs(new Date(recordedAt).getTime() - new Date(lastRecorded).getTime());
        if (diffMs < 45 * 60 * 1000) {
          shouldUpdateLast = true;
        }
      }
    }

    if (shouldUpdateLast) {
      timelineSheet.getRange(lastRow, 1, 1, summaryRow.length).setValues([summaryRow]);
    } else {
      timelineSheet.appendRow(summaryRow);
    }

    return {
      success: true,
      saved_count: comics.length,
      timeline_row: shouldUpdateLast ? lastRow : lastRow + 1,
      summary: summary
    };
  } catch (err) {
    return { error: 'Save Chaply Growth Data Failed: ' + err.toString() };
  } finally {
  }
}

function getChaplyGrowthData() {
  try {
    let summary = null;
    try {
      const sStr = PropertiesService.getScriptProperties().getProperty('CHAPLY_GROWTH_LATEST_SUMMARY');
      if (sStr) summary = JSON.parse(sStr);
    } catch (e) {}

    const sheet = getSheet(CHAPLY_GROWTH_SHEET_NAME);
    const data = sheet.getDataRange().getValues();
    if (data.length <= 1) {
      return { success: true, summary: summary, comics: [], timeline: [] };
    }

    const headers = data[0].map(h => h.toString().toLowerCase().trim());
    const comics = [];
    for (let i = 1; i < data.length; i++) {
      const row = data[i];
      comics.push({
        recorded_at: row[headers.indexOf('recordedat')],
        date: row[headers.indexOf('date')],
        comic_id: row[headers.indexOf('comicid')],
        subject: row[headers.indexOf('subject')],
        platform: 'chaply',
        account: row[headers.indexOf('account')],
        total_sales: row[headers.indexOf('totalsales')],
        total_views: row[headers.indexOf('totalviews')],
        chapters_count: row[headers.indexOf('chapterscount')],
        last_chapter_updated_at: headers.indexOf('lastchapterupdate') !== -1 ? row[headers.indexOf('lastchapterupdate')] : '',
        days_inactive: headers.indexOf('daysinactive') !== -1 ? row[headers.indexOf('daysinactive')] : 0,
        is_inactive_30d: (headers.indexOf('daysinactive') !== -1 ? row[headers.indexOf('daysinactive')] : 0) > 30,
        growth_7d: {
          sales_delta: row[headers.indexOf('salesdelta7d')],
          sales_growth_pct: row[headers.indexOf('salesgrowthpct7d')],
          views_delta: row[headers.indexOf('viewsdelta7d')],
          views_growth_pct: row[headers.indexOf('viewsgrowthpct7d')]
        },
        growth_30d: {
          sales_delta: row[headers.indexOf('salesdelta30d')],
          sales_growth_pct: row[headers.indexOf('salesgrowthpct30d')],
          views_delta: row[headers.indexOf('viewsdelta30d')],
          views_growth_pct: row[headers.indexOf('viewsgrowthpct30d')]
        }
      });
    }

    let timeline = [];
    try {
      const tSheet = getSheet(CHAPLY_TIMELINE_SHEET_NAME);
      const tData = tSheet.getDataRange().getValues();
      if (tData.length > 1) {
        const tHeaders = tData[0].map(h => h.toString().toLowerCase().trim());
        const startIdx = Math.max(1, tData.length - 60);
        for (let i = startIdx; i < tData.length; i++) {
          const r = tData[i];
          timeline.push({
            recorded_at: r[tHeaders.indexOf('recordedat')],
            date: r[tHeaders.indexOf('date')],
            time: r[tHeaders.indexOf('time')],
            total_sales: r[tHeaders.indexOf('totalsalesportfolio')],
            total_views: r[tHeaders.indexOf('totalviewsportfolio')],
            total_comics: r[tHeaders.indexOf('totalcomics')],
            top_sales_comic: r[tHeaders.indexOf('topsalescomic')],
            total_inactive_30d: r[tHeaders.indexOf('inactivecount30d')],
            total_active_30d: r[tHeaders.indexOf('activecount30d')]
          });
        }
      }
    } catch (e) {}

    return {
      success: true,
      summary: summary,
      total_comics: comics.length,
      comics: comics,
      timeline: timeline
    };
  } catch (err) {
    return { error: 'Get Chaply Growth Data Failed: ' + err.toString() };
  }
}


// =============================================================================
// PROJECT IDEAS (MGEKO DISCOVERY) 6-HOUR AUTOMATION PIPELINE
// =============================================================================

function triggerGitHubProjectIdeasPipeline(triggerSource, maxChapters, pages) {
  try {
    const token = getGitHubToken();
    if (!token) {
      console.warn('triggerGitHubProjectIdeasPipeline: GITHUB_TOKEN not available');
      return { success: false, error: 'GITHUB_TOKEN not available' };
    }

    const url = 'https://api.github.com/repos/' + GITHUB_REPO_OWNER + '/' + GITHUB_REPO_NAME + '/actions/workflows/' + PROJECT_IDEAS_WORKFLOW_FILE + '/dispatches';
    const payload = {
      ref: 'main',
      inputs: {
        pages: '5',
        max_chapters: String(maxChapters || '100')
      }
    };

    const options = {
      method: 'post',
      contentType: 'application/json',
      payload: JSON.stringify(payload),
      headers: {
        'Authorization': 'Bearer ' + token,
        'Accept': 'application/vnd.github.v3+json',
        'User-Agent': 'MangaHub-GAS-ProjectIdeasCrawler'
      },
      muteHttpExceptions: true
    };

    const resp = UrlFetchApp.fetch(url, options);
    const code = resp.getResponseCode();
    const now = new Date().toISOString();

    const resultStatus = {
      lastTriggeredAt: now,
      triggerSource: (typeof triggerSource === 'string' && triggerSource) ? triggerSource : 'gas_6h_time_trigger',
      statusCode: code,
      success: code === 204 || code === 200,
      response: resp.getContentText()
    };

    try {
      PropertiesService.getScriptProperties().setProperty('PROJECT_IDEAS_LAST_PIPELINE_TRIGGER', JSON.stringify(resultStatus));
    } catch (e) {}

    console.log('triggerGitHubProjectIdeasPipeline status:', code, resultStatus);
    return resultStatus;
  } catch (err) {
    console.error('triggerGitHubProjectIdeasPipeline error:', err);
    return { success: false, error: err.toString() };
  }
}

function createProjectIdeas6HourTrigger() {
  deleteProjectIdeasTrigger();
  const trigger = ScriptApp.newTrigger('triggerGitHubProjectIdeasPipeline')
    .timeBased()
    .everyHours(6)
    .create();
  return '✓ สร้าง Trigger สั่งรัน Project Ideas Crawler บน GitHub Actions ทุกๆ 6 ชั่วโมงเรียบร้อยแล้ว (TriggerID: ' + trigger.getUniqueId() + ')';
}

function deleteProjectIdeasTrigger() {
  const triggers = ScriptApp.getProjectTriggers();
  let deleted = 0;
  triggers.forEach(t => {
    if (t.getHandlerFunction() === 'triggerGitHubProjectIdeasPipeline') {
      ScriptApp.deleteTrigger(t);
      deleted++;
    }
  });
  return '✓ ลบ Trigger เก่าเรียบร้อยแล้ว (' + deleted + ' รายการ)';
}

function triggerGitHubMgekoDigestPipeline(payload) {
  const token = getGitHubToken();
  if (!token) {
    throw new Error('GITHUB_TOKEN not available in Script Properties');
  }

  const hasVal = (v) => v !== undefined && v !== null && String(v).trim() !== '';
  const hours = hasVal(payload && payload.hours) ? String(payload.hours) : '24';
  const maxChapters = hasVal(payload && payload.max_chapters) ? String(payload.max_chapters) : '34';
  const includeNew = hasVal(payload && payload.include_new) ? String(payload.include_new) : 'false';

  const url = 'https://api.github.com/repos/' + GITHUB_REPO_OWNER + '/' + GITHUB_REPO_NAME + '/actions/workflows/' + MGEKO_DIGEST_WORKFLOW_FILE + '/dispatches';
  const body = {
    ref: 'main',
    inputs: {
      hours: hours,
      max_chapters: maxChapters,
      include_new: includeNew
    }
  };

  const options = {
    method: 'post',
    contentType: 'application/json',
    payload: JSON.stringify(body),
    headers: {
      'Authorization': 'Bearer ' + token,
      'Accept': 'application/vnd.github.v3+json',
      'User-Agent': 'MangaHub-GAS-MgekoDigest'
    },
    muteHttpExceptions: true
  };

  const resp = UrlFetchApp.fetch(url, options);
  const code = resp.getResponseCode();
  if (code !== 204 && code !== 200) {
    const respText = String(resp.getContentText() || '').slice(0, 300);
    throw new Error('GitHub workflow_dispatch failed (HTTP ' + code + '): ' + respText);
  }

  return {
    dispatched: true,
    workflow: MGEKO_DIGEST_WORKFLOW_FILE,
    ref: 'main',
    inputs: {
      hours: hours,
      max_chapters: maxChapters,
      include_new: includeNew
    },
    statusCode: code
  };
}

function createMgekoDailyDigestTrigger() {
  const triggers = ScriptApp.getProjectTriggers();
  triggers.forEach(t => {
    if (t.getHandlerFunction() === 'triggerGitHubMgekoDigestPipeline') {
      ScriptApp.deleteTrigger(t);
    }
  });
  ScriptApp.newTrigger('triggerGitHubMgekoDigestPipeline')
    .timeBased()
    .everyDays(1)
    .atHour(0)
    .nearMinute(0)
    .inTimezone('Asia/Bangkok')
    .create();
  return {
    created: true,
    handler: 'triggerGitHubMgekoDigestPipeline',
    schedule: 'daily 00:00 Asia/Bangkok'
  };
}

/**
 * บันทึกข้อมูลไอเดียมังงะใหม่สด (Project Ideas) ทับลง Google Sheet 'ProjectIdeas'
 * กฎ: ล้างข้อมูลเก่าออกหมด (clearContents) แล้วเขียนเฉพาะรายการที่ดึงสดใหม่ของรอบล่าสุด
 */
function saveProjectIdeasData(payload) {
  if (!payload) return { error: 'No payload provided' };
  try {
    let allItems = [];
    if (Array.isArray(payload.items) && payload.items.length > 0) {
      allItems = payload.items;
    } else if (payload.sources) {
      const mItems = (payload.sources.mgeko && payload.sources.mgeko.items) || [];
      const cItems = (payload.sources.comix && payload.sources.comix.items) || [];
      allItems = mItems.concat(cItems);
    }

    const crawledAt = payload.crawled_at || new Date().toISOString();
    const sheet = getSheet(PROJECT_IDEAS_SHEET_NAME);

    // ล้างข้อมูลเก่าออกหมดเพื่อไม่ให้มีประวัติเก่าสะสม (Strict fresh overwrite)
    sheet.clearContents();

    const headers = [
      'Source', 'Title', 'ChapterCount', 'LatestChapter', 'ViewsOrFollows',
      'ViewsCount', 'Score', 'Status', 'Origin', 'Genres',
      'Url', 'CoverUrl', 'SummaryTH', 'SummaryEN', 'TimeUpdated', 'CrawledAt'
    ];
    sheet.appendRow(headers);
    sheet.getRange(1, 1, 1, headers.length)
      .setFontWeight('bold')
      .setBackground('#f59e0b')
      .setFontColor('#ffffff');
    sheet.setFrozenRows(1);

    if (allItems.length > 0) {
      allItems.sort(function(a, b) {
        return (Number(b.views_count) || 0) - (Number(a.views_count) || 0);
      });

      const rows = allItems.map(function(item) {
        const src = (item.source || (item.url && item.url.indexOf('comix.to') !== -1 ? 'Comix' : 'Mgeko')).toUpperCase();
        const genresStr = Array.isArray(item.genres) ? item.genres.join(', ') : (item.genres || '');
        return [
          src,
          String(item.title || ''),
          Number(item.chapter_count) || 0,
          String(item.latest_chapter_text || ''),
          String(item.views_text || item.bookmarks_text || '-'),
          Number(item.views_count) || 0,
          String(item.score || ''),
          String(item.status || ''),
          String(item.origin || ''),
          genresStr,
          String(item.url || ''),
          String(item.cover || ''),
          String(item.summary_th || ''),
          String(item.summary || ''),
          String(item.time_updated || ''),
          String(item.crawled_at || crawledAt)
        ];
      });

      if (rows.length > 0) {
        sheet.getRange(2, 1, rows.length, headers.length).setValues(rows);
      }
    }

    const summary = {
      crawled_at: crawledAt,
      total_items: allItems.length,
      mgeko_count: allItems.filter(function(i) {
        return (i.source || '').toLowerCase() === 'mgeko' || (i.url || '').indexOf('mgeko') !== -1;
      }).length,
      comix_count: allItems.filter(function(i) {
        return (i.source || '').toLowerCase() === 'comix' || (i.url || '').indexOf('comix.to') !== -1;
      }).length,
      updated_at: new Date().toISOString()
    };
    PropertiesService.getScriptProperties().setProperty('PROJECT_IDEAS_LATEST_SUMMARY', JSON.stringify(summary));

    return {
      success: true,
      count: allItems.length,
      summary: summary,
      message: 'เขียนข้อมูลทับลงชีท ' + PROJECT_IDEAS_SHEET_NAME + ' สำเร็จแล้ว (' + allItems.length + ' เรื่อง)'
    };
  } catch (err) {
    console.error('saveProjectIdeasData error:', err);
    return { error: err.toString() };
  } finally {
  }
}

function getProjectIdeasData() {
  const sheet = getSheet(PROJECT_IDEAS_SHEET_NAME);
  const lastRow = sheet.getLastRow();
  const lastCol = sheet.getLastColumn();
  if (lastRow <= 1 || lastCol < 1) {
    return { items: [], total: 0 };
  }
  const data = sheet.getRange(1, 1, lastRow, lastCol).getValues();
  const headers = data[0].map(function(h) { return String(h).trim().toLowerCase(); });
  const items = [];
  for (let i = 1; i < data.length; i++) {
    const row = data[i];
    const obj = {};
    headers.forEach(function(h, idx) {
      obj[h] = row[idx];
    });
    items.push(obj);
  }
  return { items: items, total: items.length };
}

function getProjectIdeasTriggerStatus() {
  let lastTrigger = null;
  let is6HourTriggerActive = false;

  try {
    const rawTrigger = PropertiesService.getScriptProperties().getProperty('PROJECT_IDEAS_LAST_PIPELINE_TRIGGER');
    if (rawTrigger) lastTrigger = JSON.parse(rawTrigger);
  } catch (e) {}

  try {
    const triggers = ScriptApp.getProjectTriggers();
    is6HourTriggerActive = triggers.some(t => t.getHandlerFunction() === 'triggerGitHubProjectIdeasPipeline');
  } catch (e) {}

  return {
    success: true,
    is6HourTriggerActive: is6HourTriggerActive,
    lastPipelineTrigger: lastTrigger
  };
}


/**
 * อัปเดตคิวงานทั้งหมดที่มีชื่อ kikkuk/kikuk ดึงคำเสร็จแล้ว ในช่องดึงคำออโต้ (OcrStatus) ให้เป็น 'skip'
 */
function batchSetKikkukDoneOcrToSkip() {
  try {
    const sheet = getSheet(QUEUE_SHEET_NAME);
    const data = sheet.getDataRange().getValues();
    if (data.length <= 1) return { count: 0, message: 'No data' };

    const headers = data[0].map(h => h.toString().toLowerCase().trim());
    let ocrStatusColIndex = headers.indexOf('ocrstatus');
    if (ocrStatusColIndex === -1) {
      sheet.getRange(1, headers.length + 1).setValue('OcrStatus');
      ocrStatusColIndex = headers.length;
    }
    const extractorColIndex = headers.indexOf('extractorname');
    const extractStatusColIndex = headers.indexOf('extractstatus');

    let updatedCount = 0;
    const ocrValues = [];

    for (let i = 1; i < data.length; i++) {
      const extractor = String(data[i][extractorColIndex] || '').toLowerCase().trim();
      const extractStatus = String(data[i][extractStatusColIndex] || '').trim();
      const currentOcrStatus = String(data[i][ocrStatusColIndex] || '').trim();

      const isKikkuk = extractor.includes('kikuk') || extractor.includes('kikkuk');
      const isExtractDone = extractStatus === 'เสร็จแล้ว';

      let newStatus = currentOcrStatus;
      if (isKikkuk && isExtractDone) {
        if (currentOcrStatus.toLowerCase() !== 'skip') {
          newStatus = 'skip';
          updatedCount++;
        }
      }
      ocrValues.push([newStatus]);
    }

    if (updatedCount > 0) {
      sheet.getRange(2, ocrStatusColIndex + 1, ocrValues.length, 1).setValues(ocrValues);
    }

    return { success: true, updatedCount: updatedCount, totalRows: data.length - 1 };
  } catch (err) {
    console.error('batchSetKikkukDoneOcrToSkip error:', err);
    return { error: err.toString() };
  } finally {
  }
}

/**
 * อัปเดตคิวงานทั้งหมดที่ขั้นตอน 3. QC ดึงคำ (ExtractStatus) ของ Kikkuk ยังไม่ได้เริ่มดำเนินการ ('รอเริ่ม' หรือว่าง) ให้เป็น 'skip'
 */
function batchSetKikkukPendingExtractToSkip() {
  try {
    const sheet = getSheet(QUEUE_SHEET_NAME);
    const data = sheet.getDataRange().getValues();
    if (data.length <= 1) return { count: 0, message: 'No data' };

    const headers = data[0].map(h => h.toString().toLowerCase().trim());
    const extractorColIndex = headers.indexOf('extractorname');
    const extractStatusColIndex = headers.indexOf('extractstatus');
    if (extractStatusColIndex === -1) return { error: 'ExtractStatus column not found' };

    let updatedCount = 0;
    const extractValues = [];

    for (let i = 1; i < data.length; i++) {
      const extractor = extractorColIndex !== -1 ? String(data[i][extractorColIndex] || '').toLowerCase().trim() : '';
      const currentExtractStatus = String(data[i][extractStatusColIndex] || '').trim();

      const isKikkuk = extractor === '' || extractor.includes('kikuk') || extractor.includes('kikkuk');
      const isNotStarted = currentExtractStatus === '' || currentExtractStatus === 'รอเริ่ม';

      let newStatus = currentExtractStatus;
      if (isKikkuk && isNotStarted) {
        newStatus = 'skip';
        updatedCount++;
      }
      extractValues.push([newStatus]);
    }

    if (updatedCount > 0) {
      sheet.getRange(2, extractStatusColIndex + 1, extractValues.length, 1).setValues(extractValues);
    }

    return { success: true, updatedCount: updatedCount, totalRows: data.length - 1 };
  } catch (err) {
    console.error('batchSetKikkukPendingExtractToSkip error:', err);
    return { error: err.toString() };
  } finally {
  }
}


/**
 * อัปเดตคิวงานทั้งหมดที่มีคนแปลชื่อ 'pratchaya' ไม่ต้องดึงคำออโต้ (OcrStatus='skip') และคิวซีดึงคำ (ExtractStatus='skip')
 */
function batchSetPratchayaOcrAndExtractToSkip() {
  try {
    const sheet = getSheet(QUEUE_SHEET_NAME);
    const data = sheet.getDataRange().getValues();
    if (data.length <= 1) return { count: 0, message: 'No data' };

    const headers = data[0].map(h => h.toString().toLowerCase().trim());
    let ocrStatusColIndex = headers.indexOf('ocrstatus');
    if (ocrStatusColIndex === -1) {
      sheet.getRange(1, headers.length + 1).setValue('OcrStatus');
      ocrStatusColIndex = headers.length;
    }
    const extractStatusColIndex = headers.indexOf('extractstatus');
    const translatorColIndex = headers.indexOf('translatorname');

    let updatedCount = 0;
    const ocrValues = [];
    const extractValues = [];

    for (let i = 1; i < data.length; i++) {
      const trans = String(data[i][translatorColIndex] || '').toLowerCase().trim();
      const currentOcrStatus = String(data[i][ocrStatusColIndex] || '').trim();
      const currentExtractStatus = String(data[i][extractStatusColIndex] || '').trim();

      const isPratchaya = trans.includes('pratchaya');

      let newOcr = currentOcrStatus;
      let newExtract = currentExtractStatus;

      if (isPratchaya) {
        if (currentOcrStatus.toLowerCase() !== 'skip') {
          newOcr = 'skip';
          updatedCount++;
        }
        if (currentExtractStatus.toLowerCase() !== 'skip' && currentExtractStatus.toLowerCase() !== 'skipped') {
          newExtract = 'skip';
          updatedCount++;
        }
      }

      ocrValues.push([newOcr]);
      extractValues.push([newExtract]);
    }

    if (updatedCount > 0) {
      sheet.getRange(2, ocrStatusColIndex + 1, ocrValues.length, 1).setValues(ocrValues);
      sheet.getRange(2, extractStatusColIndex + 1, extractValues.length, 1).setValues(extractValues);
    }

    return { success: true, updatedCount: updatedCount, totalRows: data.length - 1 };
  } catch (err) {
    console.error('batchSetPratchayaOcrAndExtractToSkip error:', err);
    return { error: err.toString() };
  } finally {
  }
}


/**
 * บันทึกสถานะดึงคำออโต้ (Step 2 OCR) เป็น 'เสร็จแล้ว' เมื่อ GitHub Actions รันเสร็จสิ้น
 */
function completeMangaOcr(payload) {
  payload = payload || {};
  try {
    const sheet = getSheet(QUEUE_SHEET_NAME);
    const data = sheet.getDataRange().getValues();
    if (data.length <= 1) return { error: 'No queue data' };

    const headers = data[0].map(h => h.toString().toLowerCase().trim());
    const ocrStatusCol = headers.indexOf('ocrstatus') + 1;
    const ocrTimeCol = headers.indexOf('ocrtime') + 1;
    const ocrNameCol = headers.indexOf('ocrname') + 1;
    const workLinkCol = headers.indexOf('worklink') + 1;
    const folderId = String(payload.folderId || payload.folder_id || '').trim();
    const queueId = String(payload.queueId || payload.queue_id || '').trim();
    const mtpFileId = String(payload.mtpFileId || payload.mtp_file_id || '').trim();
    const txtFileId = String(payload.txtFileId || payload.txt_file_id || '').trim();
    const promptFileId = String(payload.promptFileId || payload.prompt_file_id || '').trim();
    const now = new Date();

    let updatedRow = null;

    for (let i = 1; i < data.length; i++) {
      const rowId = String(data[i][0]).trim();
      const rowLink = String(data[i][workLinkCol - 1] || '');

      const isMatch = (queueId && rowId === queueId) ||
                      (folderId && rowLink.includes(folderId));

      if (isMatch) {
        const rowNum = i + 1;
        if (ocrStatusCol > 0) {
          sheet.getRange(rowNum, ocrStatusCol).setValue('เสร็จแล้ว');
        }
        if (ocrTimeCol > 0) {
          sheet.getRange(rowNum, ocrTimeCol).setValue(now);
        }
        if (ocrNameCol > 0) {
          sheet.getRange(rowNum, ocrNameCol).setValue('GitHub Actions (Auto OCR)');
        }

        // ไม่ต้องแนบลิงก์ [mtp], [ocr txt], [prompt] ลงใน worklink เนื่องจากไฟล์ถูกอัปโหลดไว้ในโฟลเดอร์ Google Drive ต้นทางเดียวกันกับ [อัป Raw] แล้ว

        updatedRow = {
          rowNum: rowNum,
          queueId: rowId,
          chapter: data[i][headers.indexOf('chapter')]
        };
        break;
      }
    }

    if (updatedRow) {
      console.log('completeMangaOcr: Marked queue ' + updatedRow.queueId + ' (Chapter ' + updatedRow.chapter + ') as OCR completed');
      
      // Auto-Chaining: สั่งรันตอนถัดไปในคิวต่อเนื่องทันที
      try {
        triggerNextPendingMangaOcr();
      } catch (chainErr) {
        console.warn('Auto-chain trigger next OCR error:', chainErr);
      }

      return { success: true, updated: updatedRow };
    } else {
      console.warn('completeMangaOcr: Could not find matching queue item for folderId=' + folderId + ', queueId=' + queueId);
      return { success: false, message: 'Queue item not found' };
    }
  } catch (err) {
    console.error('completeMangaOcr error:', err);
    return { error: err.toString() };
  } finally {
  }
}

/**
 * สั่งรันคิวลำดับถัดไปอัตโนมัติ (Auto-Chain Manga OCR Queue)
 * เมื่อตอนก่อนหน้าทำงานเสร็จสมบูรณ์ ให้ดึงตอนถัดไปที่รอคิวอยู่ส่งไปรันบน GitHub Actions ทันที 1 ตอน
 */
/**
 * ตั้งค่าเริ่มต้นให้คอลัมน์ ExtractorName (QC ดึงคำ) เป็น 'Kikkuk' สำหรับทุกแถวที่ยังว่างอยู่
 */
function batchSetDefaultKikkukExtractor() {
  try {
    const sheet = getSheet(QUEUE_SHEET_NAME);
    const data = sheet.getDataRange().getValues();
    if (data.length <= 1) return { success: true, updated: 0 };

    const headers = data[0].map(h => h.toString().toLowerCase().trim());
    const extractorCol = headers.indexOf('extractorname') + 1;
    if (extractorCol <= 0) {
      return { success: false, error: 'extractorname column not found' };
    }

    let updatedCount = 0;
    for (let i = 1; i < data.length; i++) {
      const currentVal = String(data[i][extractorCol - 1] || '').trim();
      if (!currentVal) {
        sheet.getRange(i + 1, extractorCol).setValue('Kikkuk');
        updatedCount++;
      }
    }

    console.log('batchSetDefaultKikkukExtractor: Updated ' + updatedCount + ' rows to Kikkuk');
    return { success: true, updatedCount: updatedCount };
  } catch (err) {
    console.error('batchSetDefaultKikkukExtractor error:', err);
    return { success: false, error: err.toString() };
  } finally {
  }
}

/**
 * ตั้งค่าเริ่มต้นให้คอลัมน์ TranslatorName (ขั้นตอนงานแปล) เป็น 'เร' สำหรับทุกแถวที่ยังว่างอยู่
 * ยกเว้นเรื่องที่ล็อคชื่อไว้ว่า 'pratchaya' ให้เซ็ตเป็น 'Pratchaya' (หรือชื่อตาม lockedtranslator)
 */

/**
 * ตั้งค่าเริ่มต้นให้คอลัมน์ TypesetterName (ขั้นตอนงานลงคำ) เป็น 'Tilly' (โดยดูชื่อจาก TeamMembers) สำหรับทุกแถวที่ยังว่างอยู่
 */
function batchSetDefaultTypesetterTilly() {
  try {
    const sheet = getSheet(QUEUE_SHEET_NAME);
    const data = sheet.getDataRange().getValues();
    if (data.length <= 1) return { success: true, updatedCount: 0 };

    const headers = data[0].map(h => h.toString().toLowerCase().trim());
    const typesetterCol = headers.indexOf('typesettername') + 1;
    if (typesetterCol <= 0) {
      return { success: false, error: 'typesettername column not found' };
    }

    const teamMembers = getTeamMembers();
    const tillyMember = (teamMembers || []).find(m => String(m.name || '').trim().toLowerCase() === 'tilly');
    const defaultTypesetter = tillyMember ? tillyMember.name : 'Tilly';

    let updatedCount = 0;
    const typesetValues = [];
    for (let i = 1; i < data.length; i++) {
      const currentVal = String(data[i][typesetterCol - 1] || '').trim();
      let newVal = currentVal;
      if (isDashOrEmptyTypesetter(currentVal)) {
        newVal = defaultTypesetter;
        updatedCount++;
      }
      typesetValues.push([newVal]);
    }

    if (updatedCount > 0) {
      sheet.getRange(2, typesetterCol, typesetValues.length, 1).setValues(typesetValues);
      invalidateCache(['workQueue']);
    }

    return { success: true, updatedCount: updatedCount, defaultTypesetter: defaultTypesetter };
  } catch (err) {
    return { success: false, error: err.toString() };
  } finally {
  }
}

function batchSetDefaultTranslatorRe() {
  try {
    const sheet = getSheet(QUEUE_SHEET_NAME);
    const data = sheet.getDataRange().getValues();
    if (data.length <= 1) return { success: true, updatedCount: 0 };

    const headers = data[0].map(h => h.toString().toLowerCase().trim());
    const translatorCol = headers.indexOf('translatorname') + 1;
    const mangaIdCol = headers.indexOf('mangaid') + 1;
    if (translatorCol <= 0) {
      return { success: false, error: 'translatorname column not found' };
    }

    const mangaList = getMangaList();
    const mangaMap = {};
    mangaList.forEach(m => {
      mangaMap[String(m.mangaid)] = m;
    });

    let updatedCount = 0;
    const transValues = [];
    for (let i = 1; i < data.length; i++) {
      const currentVal = String(data[i][translatorCol - 1] || '').trim();
      let newVal = currentVal;
      if (!currentVal) {
        const mid = mangaIdCol > 0 ? String(data[i][mangaIdCol - 1]) : '';
        const m = mangaMap[mid];
        const locked = m && m.lockedtranslator ? String(m.lockedtranslator).trim() : '';
        if (locked.toLowerCase().includes('pratchaya')) {
          newVal = m.lockedtranslator;
        } else if (locked) {
          newVal = m.lockedtranslator;
        } else {
          newVal = 'เร';
        }
        updatedCount++;
      }
      transValues.push([newVal]);
    }

    if (updatedCount > 0) {
      sheet.getRange(2, translatorCol, transValues.length, 1).setValues(transValues);
      invalidateCache(['workQueue']);
    }

    console.log('batchSetDefaultTranslatorRe: Updated ' + updatedCount + ' rows to default translator');
    return { success: true, updatedCount: updatedCount, totalRows: data.length - 1 };
  } catch (err) {
    console.error('batchSetDefaultTranslatorRe error:', err);
    return { success: false, error: err.toString() };
  } finally {
  }
}

/**
 * ตั้งค่า TypesetterName ที่ยังว่างอยู่ในคิวงานทั้งหมดเป็นผู้ลงคำหลักของเรื่อง (LockedTypesetter) หรือ 'Tilly'
 */
function batchSetDefaultTypesetterTilly() {
  try {
    const sheet = getSheet(QUEUE_SHEET_NAME);
    const data = sheet.getDataRange().getValues();
    if (data.length <= 1) return { success: true, updatedCount: 0 };

    const headers = data[0].map(h => h.toString().toLowerCase().trim());
    const tsCol = headers.indexOf('typesettername') + 1;
    const mangaIdCol = headers.indexOf('mangaid') + 1;
    if (tsCol <= 0) {
      return { success: false, error: 'typesettername column not found' };
    }

    const mangaMap = {};
    getMangaList().forEach(m => { mangaMap[String(m.mangaid)] = m; });

    let updatedCount = 0;
    const values = [];
    for (let i = 1; i < data.length; i++) {
      let val = String(data[i][tsCol - 1] || '').trim();
      if (!val) {
        const m = mangaIdCol > 0 ? mangaMap[String(data[i][mangaIdCol - 1])] : null;
        const locked = m && m.lockedtypesetter ? String(m.lockedtypesetter).trim() : '';
        val = locked || 'Tilly';
        updatedCount++;
      } else {
        val = data[i][tsCol - 1];
      }
      values.push([val]);
    }

    if (updatedCount > 0) {
      sheet.getRange(2, tsCol, values.length, 1).setValues(values);
      invalidateCache(['workQueue']);
    }
    console.log('batchSetDefaultTypesetterTilly: Updated ' + updatedCount + ' rows');
    return { success: true, updatedCount: updatedCount, totalRows: data.length - 1 };
  } catch (err) {
    console.error('batchSetDefaultTypesetterTilly error:', err);
    return { success: false, error: err.toString() };
  } finally {
  }
}

/**
 * ตั้งค่า PublisherName (ค่าเริ่มต้น Kikkuk) และ PosterName (ค่าเริ่มต้น ภูมิ) ที่ยังว่างอยู่ในคิวงาน
 * ใช้ผู้รับผิดชอบหลักของเรื่อง (LockedPublisher / LockedPoster) ถ้ามี
 * ข้ามแถวที่ขั้นตอนนั้น "เสร็จแล้ว" เพื่อไม่ให้กระทบยอดค่าใช้จ่ายย้อนหลัง
 */
function batchSetDefaultPublisherPoster() {
  try {
    const sheet = getSheet(QUEUE_SHEET_NAME);
    const data = sheet.getDataRange().getValues();
    if (data.length <= 1) return { success: true, publisherUpdated: 0, posterUpdated: 0 };

    const headers = data[0].map(h => h.toString().toLowerCase().trim());
    const pubCol = headers.indexOf('publishername') + 1;
    const pubStCol = headers.indexOf('publishstatus') + 1;
    const postCol = headers.indexOf('postername') + 1;
    const postStCol = headers.indexOf('poststatus') + 1;
    const mangaIdCol = headers.indexOf('mangaid') + 1;
    if (pubCol <= 0 || postCol <= 0) {
      return { success: false, error: 'publishername/postername column not found' };
    }

    const mangaMap = {};
    getMangaList().forEach(m => { mangaMap[String(m.mangaid)] = m; });

    let pubUpdated = 0, postUpdated = 0;
    const pubValues = [], postValues = [];
    for (let i = 1; i < data.length; i++) {
      const m = mangaIdCol > 0 ? mangaMap[String(data[i][mangaIdCol - 1])] : null;

      let pubVal = data[i][pubCol - 1];
      const pubDone = pubStCol > 0 && String(data[i][pubStCol - 1] || '').trim() === 'เสร็จแล้ว';
      if (!String(pubVal || '').trim() && !pubDone) {
        pubVal = (m && m.lockedpublisher ? String(m.lockedpublisher).trim() : '') || 'Kikkuk';
        pubUpdated++;
      }
      pubValues.push([pubVal]);

      let postVal = data[i][postCol - 1];
      const postDone = postStCol > 0 && String(data[i][postStCol - 1] || '').trim() === 'เสร็จแล้ว';
      if (!String(postVal || '').trim() && !postDone) {
        postVal = (m && m.lockedposter ? String(m.lockedposter).trim() : '') || 'ภูมิ';
        postUpdated++;
      }
      postValues.push([postVal]);
    }

    if (pubUpdated > 0) sheet.getRange(2, pubCol, pubValues.length, 1).setValues(pubValues);
    if (postUpdated > 0) sheet.getRange(2, postCol, postValues.length, 1).setValues(postValues);
    if (pubUpdated > 0 || postUpdated > 0) invalidateCache(['workQueue']);

    console.log('batchSetDefaultPublisherPoster: publisher ' + pubUpdated + ', poster ' + postUpdated);
    return { success: true, publisherUpdated: pubUpdated, posterUpdated: postUpdated, totalRows: data.length - 1 };
  } catch (err) {
    console.error('batchSetDefaultPublisherPoster error:', err);
    return { success: false, error: err.toString() };
  } finally {
  }
}

function triggerNextPendingMangaOcr() {
  try {
    const queue = getWorkQueue(true);
    const mangaList = getMangaList();

    // กรองหาตอนที่: อัป Raw แล้ว + QC ยังรอเริ่ม + ไม่ใช่ pratchaya + ocrstatus ยังไม่เสร็จ / ยังไม่ skip / ยังไม่กำลังทำ
    const pendingItems = queue.filter(q => {
      const upDone = String(q.uploadstatus || '').trim() === 'เสร็จแล้ว';
      const exWaiting = String(q.extractstatus || '').trim() === 'รอเริ่ม';
      const hasLink = q.worklink && String(q.worklink).includes('drive.google.com/drive/folders/');
      const manga = mangaList.find(m => String(m.mangaid) === String(q.mangaid));
      const isPratchaya = String(q.translatorname || (manga && manga.lockedtranslator) || '').toLowerCase().includes('pratchaya');
      const ocrSt = String(q.ocrstatus || '').trim();
      const isOcrSkip = ocrSt.toLowerCase() === 'skip' || ocrSt === 'ข้าม';
      const isOcrDone = ocrSt === 'เสร็จแล้ว';
      const isOcrDoing = ocrSt === 'กำลังทำ';
      return upDone && exWaiting && hasLink && !isPratchaya && !isOcrSkip && !isOcrDone && !isOcrDoing;
    });

    if (pendingItems.length === 0) {
      console.log('triggerNextPendingMangaOcr: ไม่มีตอนค้างรอ OCR เพิ่มเติมแล้ว (All OCR pending completed)');
      return { success: true, remaining: 0 };
    }

    // เอาตอนถัดไป 1 ตอน (เรียงลำดับจากใหม่ไปเก่าตาม scheduled job)
    const reversed = [...pendingItems].reverse();
    const nextItem = reversed[0];
    const match = String(nextItem.worklink).match(/folders\/([a-zA-Z0-9_-]+)/);
    if (!match) {
      console.warn('triggerNextPendingMangaOcr: ไม่พบ folderId ใน worklink ของคิว', nextItem.queueid);
      return { success: false, error: 'No folderId found in worklink' };
    }
    const folderId = match[1];

    const manga = mangaList.find(m => String(m.mangaid) === String(nextItem.mangaid));
    const mangaTitle = manga ? (manga.manganame || manga.originalname || '') : '';
    const cleanChapter = String(nextItem.chapter || '').replace(/[^\d.]/g, '');

    // ทำเครื่องหมาย "กำลังทำ" ใน Sheet ทันทีเพื่อป้องกันยิงซ้ำและให้หน้าเว็บแสดงผลสด
    try {
      const sheet = getSheet(QUEUE_SHEET_NAME);
      const qData = sheet.getDataRange().getValues();
      const qHeaders = qData[0].map(h => h.toString().toLowerCase().trim());
      const ocrCol = qHeaders.indexOf('ocrstatus') + 1;
      const ocrTimeCol = qHeaders.indexOf('ocrtime') + 1;
      const ocrNameCol = qHeaders.indexOf('ocrname') + 1;
      for (let r = 1; r < qData.length; r++) {
        if (String(qData[r][0]).trim() === String(nextItem.queueid).trim()) {
          if (ocrCol > 0) sheet.getRange(r + 1, ocrCol).setValue('กำลังทำ');
          if (ocrTimeCol > 0) sheet.getRange(r + 1, ocrTimeCol).setValue(new Date());
          if (ocrNameCol > 0) sheet.getRange(r + 1, ocrNameCol).setValue('GitHub Actions (Auto OCR)');
          break;
        }
      }
    } catch (mErr) {
      console.warn('triggerNextPendingMangaOcr: Could not mark ocrstatus=กำลังทำ:', mErr);
    }

    const rawUrl = manga ? (manga.rawurl || manga.sourceurl || '') : '';
    const isComix = rawUrl.toLowerCase().includes('comix.to') || String(nextItem.worklink || '').toLowerCase().includes('comix.to');

    console.log('🚀 Auto-Chaining: สั่งรันคิวถัดไปต่อเนื่อง ->', mangaTitle, 'ตอนที่', cleanChapter, 'Folder:', folderId);
    const res = triggerMangaOcrWorkflow({
      queueId: nextItem.queueid,
      folderId: folderId,
      mangaName: mangaTitle,
      chapterNum: cleanChapter,
      lang: resolveOcrLanguage(nextItem, manga),
      sourceUrl: rawUrl,
      mangaId: nextItem.mangaid,
      readingDirection: isComix ? 'rtl' : 'ltr'
    });

    return {
      success: true,
      triggered: {
        queueId: nextItem.queueid,
        chapter: cleanChapter,
        mangaTitle: mangaTitle,
        folderId: folderId
      },
      remainingCount: pendingItems.length - 1,
      dispatchResult: res
    };
  } catch (err) {
    console.error('triggerNextPendingMangaOcr error:', err);
    return { success: false, error: err.toString() };
  } finally {
  }
}

/**
 * สแกน Google Drive สำหรับตอนที่มีไฟล์ .mtp อยู่แล้ว และอัปเดตเข้า WorkQueue ว่าเสร็จแล้วทันที
 */
function syncOcrStatusFromDrive() {
  try {
    const sheet = getSheet(QUEUE_SHEET_NAME);
    const data = sheet.getDataRange().getValues();
    if (data.length <= 1) return { count: 0, message: 'No data' };

    const headers = data[0].map(h => h.toString().toLowerCase().trim());
    const ocrStatusCol = headers.indexOf('ocrstatus') + 1;
    const ocrTimeCol = headers.indexOf('ocrtime') + 1;
    const ocrNameCol = headers.indexOf('ocrname') + 1;
    const workLinkCol = headers.indexOf('worklink') + 1;
    const upIdx = headers.indexOf('uploadstatus');
    const ocrIdx = headers.indexOf('ocrstatus');
    const now = new Date();

    const updated = [];

    for (let i = 1; i < data.length; i++) {
      const up = String(data[i][upIdx] || '').trim();
      const ocr = String(data[i][ocrIdx] || '').trim().toLowerCase();
      const workLink = String(data[i][workLinkCol - 1] || '');

      if (up === 'เสร็จแล้ว' && ocr !== 'เสร็จแล้ว' && ocr !== 'skip' && ocr !== 'รอแปล' && ocr !== 'กำลังแปล') {
        const match = workLink.match(/folders\/([a-zA-Z0-9_-]+)/);
        if (!match) continue;
        const folderId = match[1];

        let hasMtp = false;
        let mtpFileId = '';
        try {
          const folder = DriveApp.getFolderById(folderId);
          const files = folder.getFiles();
          while (files.hasNext()) {
            const f = files.next();
            const fn = f.getName().toLowerCase();
            if (fn.endsWith('.mtp')) {
              hasMtp = true;
              mtpFileId = f.getId();
              break;
            }
          }
        } catch (e) {
          continue;
        }

        if (hasMtp) {
          const rowNum = i + 1;
          if (ocrStatusCol > 0) sheet.getRange(rowNum, ocrStatusCol).setValue('เสร็จแล้ว');
          if (ocrTimeCol > 0) sheet.getRange(rowNum, ocrTimeCol).setValue(now);
          if (ocrNameCol > 0) sheet.getRange(rowNum, ocrNameCol).setValue('GitHub Actions (Auto OCR)');



          updated.push({
            queueId: data[i][0],
            chapter: data[i][headers.indexOf('chapter')],
            folderId: folderId
          });
        }
      }
    }

    return { success: true, updatedCount: updated.length, updated: updated };
  } catch (err) {
    console.error('syncOcrStatusFromDrive error:', err);
    return { error: err.toString() };
  } finally {
  }
}


/**
 * อัปโหลดไฟล์ข้อความ (.txt) เข้า Google Drive โฟลเดอร์ที่ระบุ และอัปเดต WorkQueue
 */
function trashDriveFiles(payload) {
  try {
    payload = payload || {};
    const fileIds = payload.fileIds || (payload.fileId ? [payload.fileId] : []);
    const folderId = payload.folderId || payload.folder_id;
    const fileName = payload.fileName || payload.file_name;
    const trashed = [];

    if (fileIds && fileIds.length) {
      for (let i = 0; i < fileIds.length; i++) {
        try {
          DriveApp.getFileById(fileIds[i]).setTrashed(true);
          trashed.push(fileIds[i]);
        } catch (e) {
          console.warn('trashDriveFiles fileId error:', e);
        }
      }
    }

    if (folderId && fileName) {
      try {
        const folder = DriveApp.getFolderById(folderId);
        const files = folder.getFilesByName(fileName);
        while (files.hasNext()) {
          const f = files.next();
          f.setTrashed(true);
          trashed.push(f.getId());
        }
      } catch (e) {
        console.warn('trashDriveFiles folderId/fileName error:', e);
      }
    }

    return { status: 'success', trashed: trashed };
  } catch (err) {
    console.error('trashDriveFiles error:', err);
    return { error: err.toString() };
  }
}

function uploadTextToDriveFolder(payload) {
  try {
    payload = payload || {};
    const folderId = String(payload.folderId || payload.folder_id || '').trim();
    const fileName = String(payload.fileName || payload.file_name || '').trim();
    const content = String(payload.content || '');
    const queueId = String(payload.queueId || payload.queue_id || '').trim();

    if (!folderId || !fileName) {
      return { error: 'folderId and fileName are required' };
    }

    const folder = DriveApp.getFolderById(folderId);
    const blob = Utilities.newBlob(content, 'text/plain; charset=utf-8', fileName);

    // Trash existing file with same name to avoid duplicate copies
    const existing = folder.getFilesByName(fileName);
    while (existing.hasNext()) {
      try {
        existing.next().setTrashed(true);
      } catch (e) {}
    }

    const created = folder.createFile(blob);
    const fileId = created.getId();
    const fileUrl = 'https://drive.google.com/file/d/' + fileId + '/view?usp=sharing';

    // ไม่ต้องแนบลิงก์ [ocr txt] / [prompt] ลงใน worklink เนื่องจากไฟล์ถูกอัปโหลดไว้ในโฟลเดอร์ Google Drive ต้นทางแล้ว

    return {
      status: 'success',
      fileId: fileId,
      fileUrl: fileUrl,
      fileName: fileName
    };
  } catch (err) {
    console.error('uploadTextToDriveFolder error:', err);
    return { error: err.toString() };
  }
}


/**
 * สแกนคิวงานเพื่อหาโฟลเดอร์ Google Drive ที่มีไฟล์ .mtp แต่ยังไม่มีไฟล์ export_txt_chap_..._ห้ามใช้ลงคำ.txt
 */
function findChaptersWithMtpMissingTxt(payload) {
  payload = payload || {};
  const maxRows = payload.limit || 500;
  const sheet = getSheet(QUEUE_SHEET_NAME);
  const data = sheet.getDataRange().getValues();
  if (data.length <= 1) return { candidates: [] };

  const headers = data[0].map(h => h.toString().toLowerCase().trim());
  const workLinkCol = headers.indexOf('worklink');
  const upCol = headers.indexOf('uploadstatus');
  const chapCol = headers.indexOf('chapter');
  const mangaIdCol = headers.indexOf('mangaid');

  const candidates = [];
  const startRow = Math.max(1, data.length - maxRows);

  for (let i = data.length - 1; i >= startRow; i--) {
    const row = data[i];
    const qid = String(row[0]).trim();
    const workLink = String(row[workLinkCol] || '');
    const chap = String(row[chapCol] || '');
    const mid = String(row[mangaIdCol] || '');

    const match = workLink.match(/folders\/([a-zA-Z0-9_-]+)/);
    if (!match) continue;
    const folderId = match[1];

    try {
      const folder = DriveApp.getFolderById(folderId);
      const files = folder.getFiles();
      let mtpFile = null;
      let hasTxt = false;

      while (files.hasNext()) {
        const f = files.next();
        const fn = f.getName();
        const fnLower = fn.toLowerCase();

        if (fnLower.endsWith('.mtp')) {
          mtpFile = { id: f.getId(), name: fn };
        }
        if (fn.indexOf('ห้ามใช้ลงคำ') !== -1 || fnLower.indexOf('_ocr.txt') !== -1) {
          hasTxt = true;
        }
      }

      if (mtpFile && !hasTxt) {
        candidates.push({
          queueId: qid,
          chapter: chap,
          mangaId: mid,
          folderId: folderId,
          mtpFileId: mtpFile.id,
          mtpFileName: mtpFile.name,
          workLink: workLink
        });
      }
    } catch (err) {
      // Folder inaccessible or deleted
    }
  }

  return { candidates: candidates, totalScanned: data.length - startRow };
}


/**
 * ลบลิงก์ที่เกิดจากขั้นตอน 2. ดึงคำออโต้ ([mtp], [ดึงคำออโต้], [ocr], [ocr txt], [prompt]) ออกจากคอลัมน์ WorkLink
 * โดยคงลิงก์ [อัป Raw] และลิงก์ของขั้นตอนอื่นๆ ไว้ครบถ้วน
 */
function cleanupOcrWorkLinks() {
  try {
    const sheet = getSheet(QUEUE_SHEET_NAME);
    const data = sheet.getDataRange().getValues();
    if (data.length <= 1) return { success: true, updatedCount: 0 };

    const headers = data[0].map(h => h.toString().toLowerCase().trim());
    const workLinkCol = headers.indexOf('worklink') + 1;
    if (workLinkCol <= 0) return { success: false, error: 'worklink column not found' };

    const ocrTags = new Set(['mtp', 'ดึงคำออโต้', 'ocr', 'ocr txt', 'prompt']);
    let updatedCount = 0;

    for (let i = 1; i < data.length; i++) {
      const rawLink = String(data[i][workLinkCol - 1] || '');
      if (!rawLink.trim()) continue;

      const lines = rawLink.split('\n');
      const filtered = lines.filter(line => {
        const trimmed = line.trim();
        if (!trimmed) return false;
        const m = trimmed.match(/^\[(.*?)\]/);
        if (m) {
          const tag = m[1].trim().toLowerCase();
          if (ocrTags.has(tag)) return false;
        }
        return true;
      });

      const cleanedLink = filtered.join('\n');
      if (cleanedLink !== rawLink) {
        sheet.getRange(i + 1, workLinkCol).setValue(cleanedLink);
        updatedCount++;
      }
    }

    if (updatedCount > 0) {
      invalidateCache(['workQueue']);
    }

    return { success: true, updatedCount: updatedCount, totalRows: data.length - 1 };
  } catch (err) {
    console.error('cleanupOcrWorkLinks error:', err);
    return { success: false, error: err.toString() };
  } finally {
  }
}

const TRANSLATOR_WORKER_LEASE_KEY = 'TRANSLATOR_WORKER_LEASE';

/**
 * Atomically claim or renew the single-active local translator worker lease.
 * Stored in ScriptProperties under TRANSLATOR_WORKER_LEASE as { workerId, claimedAt, expiresAt, expiresAtMs }.
 */
function claimTranslatorLease_(payload) {
  const req = payload && typeof payload === 'object' ? payload : {};
  const workerId = String(req.workerId || '').trim();
  if (!workerId) {
    return { status: 'error', message: 'Missing workerId' };
  }
  const rawTtl = Number(req.ttlSeconds);
  const ttlSeconds = Number.isFinite(rawTtl) && rawTtl > 0
    ? Math.max(30, Math.min(86400, Math.floor(rawTtl)))
    : 900;

  const lock = LockService.getScriptLock();
  lock.waitLock(5000);
  try {
    const props = PropertiesService.getScriptProperties();
    const raw = props.getProperty(TRANSLATOR_WORKER_LEASE_KEY);
    let current = null;
    if (raw) {
      try {
        current = JSON.parse(raw);
      } catch (e) {
        current = null;
      }
    }

    const nowMs = Date.now();
    const currentExpiresMs = current
      ? (Number(current.expiresAtMs) || Date.parse(String(current.expiresAt || '')) || 0)
      : 0;

    if (current && current.workerId && currentExpiresMs > nowMs && current.workerId !== workerId) {
      const expiresInSeconds = Math.max(0, Math.ceil((currentExpiresMs - nowMs) / 1000));
      const info = {
        acquired: false,
        workerId: current.workerId,
        claimedAt: current.claimedAt || '',
        expiresAt: current.expiresAt || new Date(currentExpiresMs).toISOString(),
        expiresInSeconds: expiresInSeconds
      };
      return Object.assign({ status: 'success' }, info, { data: info });
    }

    const claimedAt = (current && current.workerId === workerId && current.claimedAt)
      ? current.claimedAt
      : new Date(nowMs).toISOString();
    const expiresAtMs = nowMs + ttlSeconds * 1000;
    const expiresAt = new Date(expiresAtMs).toISOString();
    const nextLease = {
      workerId: workerId,
      claimedAt: claimedAt,
      expiresAt: expiresAt,
      expiresAtMs: expiresAtMs,
      updatedAt: new Date(nowMs).toISOString()
    };
    props.setProperty(TRANSLATOR_WORKER_LEASE_KEY, JSON.stringify(nextLease));

    const info = {
      acquired: true,
      workerId: workerId,
      claimedAt: claimedAt,
      expiresAt: expiresAt,
      expiresInSeconds: ttlSeconds
    };
    return Object.assign({ status: 'success' }, info, { data: info });
  } finally {
    lock.releaseLock();
  }
}

/**
 * Atomically release the single-active local translator worker lease if held by workerId (or force=true).
 */
function releaseTranslatorLease_(payload) {
  const req = payload && typeof payload === 'object' ? payload : {};
  const workerId = String(req.workerId || '').trim();
  const force = Boolean(req.force);
  if (!workerId && !force) {
    return { status: 'error', message: 'Missing workerId' };
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(5000);
  try {
    const props = PropertiesService.getScriptProperties();
    const raw = props.getProperty(TRANSLATOR_WORKER_LEASE_KEY);
    let current = null;
    if (raw) {
      try {
        current = JSON.parse(raw);
      } catch (e) {
        current = null;
      }
    }

    if (!current || !current.workerId) {
      if (raw) props.deleteProperty(TRANSLATOR_WORKER_LEASE_KEY);
      const info = { released: true, workerId: '' };
      return Object.assign({ status: 'success' }, info, { data: info });
    }

    if (current.workerId === workerId || force) {
      props.deleteProperty(TRANSLATOR_WORKER_LEASE_KEY);
      const info = { released: true, workerId: current.workerId };
      return Object.assign({ status: 'success' }, info, { data: info });
    }

    const info = {
      released: false,
      workerId: current.workerId,
      expiresAt: current.expiresAt || ''
    };
    return Object.assign({ status: 'success' }, info, { data: info });
  } finally {
    lock.releaseLock();
  }
}
