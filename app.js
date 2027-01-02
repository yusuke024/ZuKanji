import { StrokeAnimator } from './js/animator.js';
import { KanjiPractice } from './js/practice.js';
import { kanaToRomaji, katakanaToHiragana } from './js/romaji.js';
import {
  PROVIDERS,
  loadAiConfig,
  saveAiConfig,
  clearAllApiKeys,
  getActiveProviderState,
  isAiConfigured,
  prepareImageForVision,
  extractKanjiFromImage,
  recognizeHandwrittenKanji,
  fetchProviderModels,
  pickDefaultFetchedModel,
} from './js/llm.js';
import { KanjiRecognizer, renderStrokesToJpeg } from './js/recognizer.js';
import {
  loadKanjiLists,
  saveKanjiLists,
  createKanjiList,
  renameKanjiList,
  deleteKanjiList,
  addKanjiToList,
  removeKanjiFromList,
  getListsContainingChar,
  loadBookmarkedKanji,
  saveBookmarkedKanji,
  loadLearnedKanji,
  saveLearnedKanji,
} from './js/lists.js';

const TILE_BOOKMARK_ICON_HTML =
  '<span class="tile-bookmark-icon" aria-hidden="true"><svg viewBox="0 0 12 15" fill="none"><path d="M1 0.5h10v13.2L6 10.4 1 13.7V0.5Z" fill="currentColor" stroke="var(--ink-border)" stroke-width="1"/></svg></span>';

const TILE_BATCH_CHECK_HTML =
  '<span class="tile-batch-check" aria-hidden="true"><svg viewBox="0 0 12 12" fill="none"><path d="M2.2 6.3L4.9 9L9.8 3.3" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></span>';

const GRADE_BATCH_DEFINITIONS = [
  { grade: '1', label: 'Grade 1', subtitle: 'Elementary 1' },
  { grade: '2', label: 'Grade 2', subtitle: 'Elementary 2' },
  { grade: '3', label: 'Grade 3', subtitle: 'Elementary 3' },
  { grade: '4', label: 'Grade 4', subtitle: 'Elementary 4' },
  { grade: '5', label: 'Grade 5', subtitle: 'Elementary 5' },
  { grade: '6', label: 'Grade 6', subtitle: 'Elementary 6' },
  { grade: '8', label: 'Secondary', subtitle: 'Junior High' },
];

/**
 * Standard KRADFILE EUC-JP stand-in glyphs mapped to recognizable radical glyphs
 * for cleaner display while preserving exact underlying filtering.
 */
const KRAD_DISPLAY_MAP = {
  化: '亻',
  个: '𠆢',
  并: '丷',
  刈: '刂',
  込: '⻌',
  尚: '⺌',
  忙: '忄',
  扎: '扌',
  汁: '氵',
  犯: '犭',
  艾: '艹',
  邦: '⻏',
  阡: '⻖',
  老: '耂',
  杰: '灬',
  礼: '礻',
  初: '衤',
  買: '罒',
  疔: '疒',
  禹: '禸',
  滴: '啇',
};

const POSITION_LABELS = {
  left: 'left',
  right: 'right',
  top: 'top',
  bottom: 'bottom',
  nyo: 'bottom-left wrap',
  tare: 'top-left wrap',
  kamae: 'enclosure',
  kamae1: 'enclosure',
  kamae2: 'enclosure',
  nyoc: 'inner',
  tarec: 'inner',
  kamaec: 'inner',
};

const DATA_CACHE_NAME = 'zukanji-data-v6';
const SPEEDS = [0.5, 1, 1.5];
const GRID_BATCH_SIZE = 120;
const CUSTOM_MODEL_OPTION = '__custom__';

// DOM references
const els = {
  header: document.getElementById('site-header'),
  brandReset: document.getElementById('brand-reset'),
  sectionTabs: document.getElementById('section-tabs'),
  navListsCount: document.getElementById('nav-lists-count'),
  searchWrap: document.getElementById('search-wrap'),
  searchInput: document.getElementById('search-input'),
  searchClear: document.getElementById('search-clear'),
  filterBar: document.getElementById('filter-bar'),
  gradeFilters: document.getElementById('grade-filters'),
  btnComponentPicker: document.getElementById('btn-component-picker'),
  componentPickerBadge: document.getElementById('component-picker-badge'),
  btnFilterBookmarked: document.getElementById('btn-filter-bookmarked'),
  filterBookmarkedBadge: document.getElementById('filter-bookmarked-badge'),
  btnFilterLearned: document.getElementById('btn-filter-learned'),
  iconLearnedCheck: document.getElementById('icon-learned-check'),
  iconLearnedUnlearned: document.getElementById('icon-learned-unlearned'),
  filterLearnedText: document.getElementById('filter-learned-text'),
  filterLearnedBadge: document.getElementById('filter-learned-badge'),
  btnBatchSelect: document.getElementById('btn-batch-select'),
  batchSelectBtnText: document.getElementById('batch-select-btn-text'),
  activeComponentChips: document.getElementById('active-component-chips'),
  componentPicker: document.getElementById('component-picker'),
  pickerStrokeTabs: document.getElementById('picker-stroke-tabs'),
  pickerStatus: document.getElementById('picker-status'),
  btnPickerClear: document.getElementById('btn-picker-clear'),
  btnPickerClose: document.getElementById('btn-picker-close'),
  pickerGrid: document.getElementById('picker-grid'),
  sortSelect: document.getElementById('sort-select'),
  resultCount: document.getElementById('result-count'),
  workspace: document.getElementById('workspace'),
  browseView: document.getElementById('browse-view'),
  grid: document.getElementById('kanji-grid'),
  gridFooter: document.getElementById('grid-footer'),
  gridFooterStatus: document.getElementById('grid-footer-status'),
  btnLoadMore: document.getElementById('btn-load-more'),
  sentinel: document.getElementById('grid-sentinel'),
  emptyState: document.getElementById('empty-state'),
  btnResetEmpty: document.getElementById('btn-reset-empty'),
  errorState: document.getElementById('error-state'),
  errorCopy: document.getElementById('error-copy'),
  btnRetryLoad: document.getElementById('btn-retry-load'),

  // Custom Kanji Lists section
  listsView: document.getElementById('lists-view'),
  listsOverview: document.getElementById('lists-overview'),
  btnListsScan: document.getElementById('btn-lists-scan'),
  btnNewList: document.getElementById('btn-new-list'),
  listCreateForm: document.getElementById('list-create-form'),
  listCreateInput: document.getElementById('list-create-input'),
  btnListCreateCancel: document.getElementById('btn-list-create-cancel'),
  listsGrid: document.getElementById('lists-grid'),
  listsEmpty: document.getElementById('lists-empty'),
  btnEmptyCreateList: document.getElementById('btn-empty-create-list'),
  listDetailView: document.getElementById('list-detail-view'),
  btnListBack: document.getElementById('btn-list-back'),
  btnListEdit: document.getElementById('btn-list-edit'),
  btnListSettings: document.getElementById('btn-list-settings'),
  listSettingsPanel: document.getElementById('list-settings-panel'),
  btnCloseListSettings: document.getElementById('btn-close-list-settings'),
  listSettingsLearned: document.getElementById('list-settings-learned'),
  listSettingsLearnedMeta: document.getElementById('list-settings-learned-meta'),
  btnListMarkLearned: document.getElementById('btn-list-mark-learned'),
  btnListUnmarkLearned: document.getElementById('btn-list-unmark-learned'),
  btnListDelete: document.getElementById('btn-list-delete'),
  listDetailTitle: document.getElementById('list-detail-title'),
  listDetailCount: document.getElementById('list-detail-count'),
  listRenameForm: document.getElementById('list-rename-form'),
  listRenameInput: document.getElementById('list-rename-input'),
  btnListAddType: document.getElementById('btn-list-add-type'),
  btnListDetailScan: document.getElementById('btn-list-detail-scan'),
  listAddTypeWrap: document.getElementById('list-add-type-wrap'),
  listAddInput: document.getElementById('list-add-input'),
  listAddClear: document.getElementById('list-add-clear'),
  listAddResults: document.getElementById('list-add-results'),
  listAiGuideBanner: document.getElementById('list-ai-guide-banner'),
  btnListSetupAi: document.getElementById('btn-list-setup-ai'),
  listKanjiGrid: document.getElementById('list-kanji-grid'),
  listDetailEmpty: document.getElementById('list-detail-empty'),

  inspectorBackdrop: document.getElementById('inspector-backdrop'),
  inspector: document.getElementById('inspector'),
  inspectorHandle: document.getElementById('inspector-handle'),
  inspectorTopbar: document.querySelector('.inspector-topbar'),
  inspectorBody: document.getElementById('inspector-body'),
  topbarKanji: document.getElementById('topbar-kanji'),
  inspectorBadges: document.getElementById('inspector-badges'),
  btnPrevKanji: document.getElementById('btn-prev-kanji'),
  btnNextKanji: document.getElementById('btn-next-kanji'),
  btnInspectorLearned: document.getElementById('btn-inspector-learned'),
  inspectorLearnedLabel: document.getElementById('inspector-learned-label'),
  btnInspectorBookmark: document.getElementById('btn-inspector-bookmark'),
  inspectorBookmarkLabel: document.getElementById('inspector-bookmark-label'),
  btnInspectorLists: document.getElementById('btn-inspector-lists'),
  inspectorListsLabel: document.getElementById('inspector-lists-label'),
  inspectorListCount: document.getElementById('inspector-list-count'),
  inspectorListsPopover: document.getElementById('inspector-lists-popover'),
  btnCloseInspectorLists: document.getElementById('btn-close-inspector-lists'),
  inspectorListsItems: document.getElementById('inspector-lists-items'),
  popoverNewListForm: document.getElementById('popover-new-list-form'),
  popoverNewListInput: document.getElementById('popover-new-list-input'),
  btnCloseInspector: document.getElementById('btn-close-inspector'),

  stageModeTabs: document.getElementById('stage-mode-tabs'),
  btnModeAnimate: document.getElementById('btn-mode-animate'),
  btnModePractice: document.getElementById('btn-mode-practice'),
  btnStageFullscreen: document.getElementById('btn-stage-fullscreen'),
  iconFsEnter: document.getElementById('icon-fs-enter'),
  iconFsExit: document.getElementById('icon-fs-exit'),
  stageFrame: document.getElementById('stage-frame'),
  strokeSvg: document.getElementById('stroke-svg'),
  ghostLayer: document.getElementById('svg-ghost-layer'),
  highlightLayer: document.getElementById('svg-highlight-layer'),
  strokeLayer: document.getElementById('svg-stroke-layer'),
  hintLayer: document.getElementById('svg-hint-layer'),
  drawLayer: document.getElementById('svg-draw-layer'),
  numberLayer: document.getElementById('svg-number-layer'),
  brushTip: document.getElementById('brush-tip'),
  stageCaption: document.getElementById('stage-caption'),

  animateControls: document.getElementById('animate-controls'),
  practiceControls: document.getElementById('practice-controls'),
  btnPracticeHint: document.getElementById('btn-practice-hint'),
  practiceProgress: document.getElementById('practice-progress'),
  practiceGuideTabs: document.getElementById('practice-guide-tabs'),
  btnGuideTrace: document.getElementById('btn-guide-trace'),
  btnGuideMemory: document.getElementById('btn-guide-memory'),
  btnPracticeReset: document.getElementById('btn-practice-reset'),

  btnPlay: document.getElementById('btn-play'),
  btnPlayLabel: document.getElementById('btn-play-label'),
  iconPlay: document.getElementById('icon-play'),
  iconPause: document.getElementById('icon-pause'),
  btnPrevStroke: document.getElementById('btn-prev-stroke'),
  btnNextStroke: document.getElementById('btn-next-stroke'),
  strokeCounter: document.getElementById('stroke-counter'),
  btnSpeed: document.getElementById('btn-speed'),
  btnNumbers: document.getElementById('btn-numbers'),
  strokeStrip: document.getElementById('stroke-strip'),

  detailMeanings: document.getElementById('detail-meanings'),
  detailOn: document.getElementById('detail-on'),
  detailKun: document.getElementById('detail-kun'),
  rowNanori: document.getElementById('row-nanori'),
  detailNanori: document.getElementById('detail-nanori'),
  detailRadical: document.getElementById('detail-radical'),
  detailVgComponents: document.getElementById('detail-vg-components'),
  componentsHint: document.getElementById('components-hint'),
  kradBlock: document.getElementById('krad-block'),
  detailKrad: document.getElementById('detail-krad'),
  sectionWords: document.getElementById('section-words'),
  wordsCount: document.getElementById('words-count'),
  detailWords: document.getElementById('detail-words'),
  sectionSentences: document.getElementById('section-sentences'),
  sentencesCount: document.getElementById('sentences-count'),
  detailSentences: document.getElementById('detail-sentences'),

  btnThemeToggle: document.getElementById('btn-theme-toggle'),
  iconThemeDark: document.getElementById('icon-theme-dark'),
  iconThemeLight: document.getElementById('icon-theme-light'),
  metaThemeColor: document.getElementById('meta-theme-color'),
  btnSettings: document.getElementById('btn-settings'),
  settingsAiDot: document.getElementById('settings-ai-dot'),
  btnInstall: document.getElementById('btn-install'),
  btnAbout: document.getElementById('btn-about'),
  aboutDialog: document.getElementById('about-dialog'),
  btnCloseAbout: document.getElementById('btn-close-about'),
  dialogVersion: document.getElementById('dialog-version'),
  btnOfflineSync: document.getElementById('btn-offline-sync'),
  offlineSyncStatus: document.getElementById('offline-sync-status'),

  // Settings & Guided AI Setup dialog
  settingsDialog: document.getElementById('settings-dialog'),
  btnCloseSettings: document.getElementById('btn-close-settings'),
  aiStatusCard: document.getElementById('ai-status-card'),
  aiSettingsDot: document.getElementById('ai-settings-dot'),
  aiSettingsTitle: document.getElementById('ai-settings-title'),
  aiSettingsSubtitle: document.getElementById('ai-settings-subtitle'),
  btnAiRemoveKey: document.getElementById('btn-ai-remove-key'),
  aiVendorGrid: document.getElementById('ai-vendor-grid'),
  aiBaseUrlRow: document.getElementById('ai-base-url-row'),
  aiBaseUrl: document.getElementById('ai-base-url'),
  aiCustomNoKey: document.getElementById('ai-custom-no-key'),
  aiApiKey: document.getElementById('ai-api-key'),
  btnAiToggleKey: document.getElementById('btn-ai-toggle-key'),
  aiGuideHeading: document.getElementById('ai-guide-heading'),
  aiGuideLink: document.getElementById('ai-guide-link'),
  aiGuideSteps: document.getElementById('ai-guide-steps'),
  aiModelStep: document.getElementById('ai-model-step'),
  aiModelSelect: document.getElementById('ai-model-select'),
  aiModelCustom: document.getElementById('ai-model-custom'),
  btnAiFetchModels: document.getElementById('btn-ai-fetch-models'),
  aiSettingsStatus: document.getElementById('ai-settings-status'),
  aiUnlockedBar: document.getElementById('ai-unlocked-bar'),
  btnSettingsTryScan: document.getElementById('btn-settings-try-scan'),

  // Scan Kanji from Image dialog
  scanDialog: document.getElementById('scan-dialog'),
  btnCloseScan: document.getElementById('btn-close-scan'),
  scanStatusDot: document.getElementById('scan-status-dot'),
  scanModelSummary: document.getElementById('scan-model-summary'),
  btnScanOpenSettings: document.getElementById('btn-scan-open-settings'),
  scanFileInput: document.getElementById('scan-file-input'),
  scanDropzone: document.getElementById('scan-dropzone'),
  scanPreviewWrap: document.getElementById('scan-preview-wrap'),
  scanPreviewImg: document.getElementById('scan-preview-img'),
  scanPreviewMeta: document.getElementById('scan-preview-meta'),
  btnScanChangeImg: document.getElementById('btn-scan-change-img'),
  btnScanCancel: document.getElementById('btn-scan-cancel'),
  btnScanExtract: document.getElementById('btn-scan-extract'),
  scanError: document.getElementById('scan-error'),
  scanResults: document.getElementById('scan-results'),
  scanResultsTitle: document.getElementById('scan-results-title'),
  btnScanSaveList: document.getElementById('btn-scan-save-list'),
  btnScanApplyGrid: document.getElementById('btn-scan-apply-grid'),
  scanTargetBar: document.getElementById('scan-target-bar'),
  scanTargetSelect: document.getElementById('scan-target-select'),
  btnScanToggleNewList: document.getElementById('btn-scan-toggle-new-list'),
  scanSaveListPanel: document.getElementById('scan-save-list-panel'),
  scanSaveNewForm: document.getElementById('scan-save-new-form'),
  scanSaveNewInput: document.getElementById('scan-save-new-input'),
  scanSaveFeedback: document.getElementById('scan-save-feedback'),
  scanKanjiGrid: document.getElementById('scan-kanji-grid'),
  scanDetectedTextWrap: document.getElementById('scan-detected-text-wrap'),
  scanDetectedText: document.getElementById('scan-detected-text'),

  // Draw to Find Kanji dialog
  btnDrawSearch: document.getElementById('btn-draw-search'),
  drawDialog: document.getElementById('draw-dialog'),
  btnCloseDraw: document.getElementById('btn-close-draw'),
  drawResultsLabel: document.getElementById('draw-results-label'),
  drawResultsBadge: document.getElementById('draw-results-badge'),
  drawCandidates: document.getElementById('draw-candidates'),
  drawError: document.getElementById('draw-error'),
  drawPad: document.getElementById('draw-pad'),
  drawSvg: document.getElementById('draw-svg'),
  drawStrokesLayer: document.getElementById('draw-strokes-layer'),
  drawActivePath: document.getElementById('draw-active-path'),
  drawStrokeCount: document.getElementById('draw-stroke-count'),
  btnDrawUndo: document.getElementById('btn-draw-undo'),
  btnDrawClear: document.getElementById('btn-draw-clear'),
  btnDrawAi: document.getElementById('btn-draw-ai'),
  btnDrawAiLabel: document.getElementById('btn-draw-ai-label'),

  // Settings progress card
  settingsProgressSummary: document.getElementById('settings-progress-summary'),
  btnSettingsBatchGrades: document.getElementById('btn-settings-batch-grades'),

  // Quick-Mark bottom bar & list popover
  batchBar: document.getElementById('batch-bar'),
  batchCount: document.getElementById('batch-count'),
  btnBatchSelectAll: document.getElementById('btn-batch-select-all'),
  btnBatchGrades: document.getElementById('btn-batch-grades'),
  btnBatchDone: document.getElementById('btn-batch-done'),
  btnBatchMarkLearned: document.getElementById('btn-batch-mark-learned'),
  btnBatchUnmarkLearned: document.getElementById('btn-batch-unmark-learned'),
  btnBatchBookmark: document.getElementById('btn-batch-bookmark'),
  batchBookmarkLabel: document.getElementById('batch-bookmark-label'),
  btnBatchAddList: document.getElementById('btn-batch-add-list'),
  batchListPopover: document.getElementById('batch-list-popover'),
  btnCloseBatchLists: document.getElementById('btn-close-batch-lists'),
  batchListsItems: document.getElementById('batch-lists-items'),
  batchNewListForm: document.getElementById('batch-new-list-form'),
  batchNewListInput: document.getElementById('batch-new-list-input'),

  // Mark by Grade dialog
  gradeBatchDialog: document.getElementById('grade-batch-dialog'),
  btnCloseGradeBatch: document.getElementById('btn-close-grade-batch'),
  gradeBatchTotalLabel: document.getElementById('grade-batch-total-label'),
  gradeBatchPctLabel: document.getElementById('grade-batch-pct-label'),
  gradeBatchTotalFill: document.getElementById('grade-batch-total-fill'),
  btnGradeBatchKyoiku: document.getElementById('btn-grade-batch-kyoiku'),
  gradeBatchFeedback: document.getElementById('grade-batch-feedback'),
  gradeBatchFeedbackText: document.getElementById('grade-batch-feedback-text'),
  btnGradeBatchUndo: document.getElementById('btn-grade-batch-undo'),
  gradeBatchList: document.getElementById('grade-batch-list'),

  // Undo action toast
  actionToast: document.getElementById('action-toast'),
  actionToastText: document.getElementById('action-toast-text'),
  btnActionToastUndo: document.getElementById('btn-action-toast-undo'),
  btnActionToastClose: document.getElementById('btn-action-toast-close'),
};

// Application state
const state = {
  meta: null,
  radicals: {},
  componentsCatalog: [], // [{ raw, display, strokes, label }]
  chunksManifest: [],
  loadedChunkIds: new Set(),
  chunkPromises: new Map(),
  allKanji: [],
  kanjiMap: new Map(),
  allCharsList: [],
  allCharsSet: new Set(),
  gradeCharsMap: new Map(),
  strokeShardCache: new Map(),
  strokeShardCount: 64,
  jsonCache: new Map(),
  inFlightJson: new Map(),

  activeSection: 'browse', // 'browse' | 'lists'
  kanjiLists: loadKanjiLists(),
  bookmarkedKanji: loadBookmarkedKanji(),
  learnedKanji: loadLearnedKanji(),
  activeListId: null,
  listEditMode: false,
  inspectorListsOpen: false,

  batchMode: false,
  batchSelected: new Set(),
  batchLastPickedChar: null,
  batchListPopoverOpen: false,
  batchSelectingAll: false,
  toastTimer: null,
  toastUndoFn: null,

  gradeFilter: 'all',
  filterBookmarked: false,
  filterLearned: 'all', // 'all' | 'learned' | 'unlearned'
  selectedComponents: [], // [{ glyph, display }]
  scannedKanji: [],       // unique kanji chars extracted from uploaded image (grid filter)
  pickerOpen: false,
  pickerStrokeFilter: 'all',
  searchQuery: '',
  sortBy: 'grade',

  aiConfig: loadAiConfig(),
  aiCustomModelMode: false,
  scanTargetListId: null,
  scanImage: null,
  scanResult: null,
  scanAbortController: null,
  fetchedModelsByProvider: {},
  fetchedModelsKeyByProvider: {},
  failedModelsKeyByProvider: {},
  aiModelsLoading: false,
  aiModelsFetchTimer: null,
  aiModelsAbortController: null,

  drawStrokes: [],
  drawActivePointerId: null,
  drawActivePoints: [],
  drawLastCandidates: [],
  drawLastSource: 'offline',
  drawAiBusy: false,
  drawAiAbortController: null,
  recognizerPromise: null,

  filtered: [],
  renderedCount: 0,
  isLoadingNextChunk: false,
  isLoadingAll: false,
  selectedChar: null,
  stageMode: 'animate', // 'animate' | 'practice'
  stageFullscreen: false,
  lockedComponentKey: null,
  currentStrokeData: null,
  strokePillEls: [],
};

let deferredInstallPrompt = null;

// Initialize Stroke Animator
const animator = new StrokeAnimator(
  {
    ghostLayer: els.ghostLayer,
    highlightLayer: els.highlightLayer,
    strokeLayer: els.strokeLayer,
    numberLayer: els.numberLayer,
    brushTip: els.brushTip,
    captionEl: els.stageCaption,
  },
  {
    onStateChange: syncAnimatorControls,
  }
);

// Initialize Writing Practice Checker
const practice = new KanjiPractice(
  {
    stageFrame: els.stageFrame,
    svgEl: els.strokeSvg,
    ghostLayer: els.ghostLayer,
    hintLayer: els.hintLayer,
    drawLayer: els.drawLayer,
    captionEl: els.stageCaption,
  },
  {
    onStateChange: syncPracticeControls,
  }
);

function syncPracticeControls(info) {
  if (state.stageMode !== 'practice') return;
  els.practiceProgress.textContent = `${info.currentIndex} / ${info.total}`;
  els.btnPracticeHint.disabled = info.completed || info.total === 0;
  const isTrace = info.guideMode === 'trace';
  els.practiceGuideTabs.dataset.guide = isTrace ? 'trace' : 'memory';
  els.btnGuideTrace.classList.toggle('is-active', isTrace);
  els.btnGuideTrace.setAttribute('aria-selected', String(isTrace));
  els.btnGuideMemory.classList.toggle('is-active', !isTrace);
  els.btnGuideMemory.setAttribute('aria-selected', String(!isTrace));
  if (els.topbarKanji) {
    els.topbarKanji.hidden = !isTrace;
  }

  state.strokePillEls.forEach((pill, idx) => {
    pill.classList.toggle('is-done', idx < info.currentIndex);
    pill.classList.toggle('is-current', !info.completed && idx === info.currentIndex);
    pill.classList.remove('is-highlighted');
  });
}

function setStageFullscreen(enabled) {
  const next = Boolean(enabled) && Boolean(state.selectedChar);
  state.stageFullscreen = next;

  els.inspector.classList.toggle('is-stage-fullscreen', next);
  els.inspector.classList.toggle('is-practice-stage', next && state.stageMode === 'practice');
  document.body.classList.toggle('is-stage-fullscreen', next);

  if (next) {
    setInspectorListsOpen(false);
    resetInspectorDragStyles();
    els.inspectorBody.scrollTop = 0;
  }

  if (els.btnStageFullscreen) {
    els.btnStageFullscreen.classList.toggle('is-active', next);
    els.btnStageFullscreen.setAttribute('aria-pressed', String(next));
    els.btnStageFullscreen.setAttribute(
      'aria-label',
      next ? 'Exit full screen drawing view' : 'Enter full screen drawing view'
    );
    els.btnStageFullscreen.title = next ? 'Exit full screen (F / Esc)' : 'Full screen (F)';
  }
  if (els.iconFsEnter) els.iconFsEnter.toggleAttribute('hidden', next);
  if (els.iconFsExit) els.iconFsExit.toggleAttribute('hidden', !next);
}

function setStageMode(mode) {
  const nextMode = mode === 'practice' ? 'practice' : 'animate';
  state.stageMode = nextMode;
  const isPractice = nextMode === 'practice';

  els.stageModeTabs.dataset.mode = nextMode;
  els.btnModeAnimate.classList.toggle('is-active', !isPractice);
  els.btnModeAnimate.setAttribute('aria-selected', String(!isPractice));
  els.btnModePractice.classList.toggle('is-active', isPractice);
  els.btnModePractice.setAttribute('aria-selected', String(isPractice));

  els.animateControls.hidden = isPractice;
  els.practiceControls.hidden = !isPractice;
  els.strokeStrip.hidden = isPractice;
  els.stageFrame.classList.toggle('is-practice', isPractice);
  els.inspector.classList.toggle('is-practice-stage', state.stageFullscreen && isPractice);
  document.body.classList.toggle('is-practice-mode', isPractice && Boolean(state.selectedChar));
  if (els.topbarKanji) {
    els.topbarKanji.hidden = isPractice && practice.guideMode === 'memory';
  }

  if (isPractice) {
    state.lockedComponentKey = null;
    els.detailVgComponents.querySelectorAll('.comp-item.is-locked')
      .forEach((el) => el.classList.remove('is-locked'));
    animator.highlightStrokes([], '');
    animator.clear();
    els.numberLayer.classList.add('is-hidden');
    if (state.currentStrokeData && state.currentStrokeData.p) {
      practice.load(state.currentStrokeData.p);
    }
    practice.setEnabled(true);
  } else {
    practice.setEnabled(false);
    els.stageCaption.classList.remove('is-ok', 'is-error');
    els.numberLayer.classList.toggle('is-hidden', !animator.showNumbers);
    if (animator.total > 0) {
      animator.replay();
    }
  }
}

/**
 * Fast JSON fetcher with in-memory dedupe, Cache Storage persistence (for offline use),
 * and a hard timeout so requests never hang silently.
 */
async function cachedFetchJson(url, timeoutMs = 15000) {
  if (state.jsonCache.has(url)) {
    return state.jsonCache.get(url);
  }
  if (state.inFlightJson.has(url)) {
    return state.inFlightJson.get(url);
  }

  const task = (async () => {
    // 1. Check current DATA_CACHE_NAME only (avoid returning stale JSON from old cache versions)
    if ('caches' in window) {
      try {
        const cache = await caches.open(DATA_CACHE_NAME);
        const cached = await cache.match(url);
        if (cached && cached.ok) {
          const data = await cached.json();
          state.jsonCache.set(url, data);
          return data;
        }
      } catch {
        // Ignore cache read issues and fall through to network
      }
    }

    // 2. Native fetch with timeout
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const resp = await fetch(url, { signal: controller.signal });
      if (!resp.ok) {
        throw new Error(`HTTP ${resp.status} for ${url}`);
      }
      const cloneForCache = resp.clone();
      const data = await resp.json();
      state.jsonCache.set(url, data);

      // Save into Cache Storage asynchronously (never blocks render)
      if ('caches' in window) {
        caches.open(DATA_CACHE_NAME)
          .then((cache) => cache.put(url, cloneForCache))
          .catch(() => {});
      }
      return data;
    } finally {
      clearTimeout(timer);
    }
  })();

  state.inFlightJson.set(url, task);
  try {
    return await task;
  } finally {
    state.inFlightJson.delete(url);
  }
}

function syncAnimatorControls(info) {
  els.strokeCounter.textContent = `${info.currentDisplay} / ${info.total}`;
  els.btnPrevStroke.disabled = info.completedCount <= 0 && info.activeIndex <= 0;
  els.btnNextStroke.disabled = info.completedCount >= info.total;

  if (info.isPlaying) {
    els.iconPlay.toggleAttribute('hidden', true);
    els.iconPause.toggleAttribute('hidden', false);
    els.btnPlayLabel.textContent = 'Pause';
  } else {
    els.iconPlay.toggleAttribute('hidden', false);
    els.iconPause.toggleAttribute('hidden', true);
    els.btnPlayLabel.textContent = info.completedCount >= info.total || info.completedCount === 0
      ? 'Replay'
      : 'Resume';
  }

  els.btnSpeed.textContent = `${info.speed}×`;
  els.btnNumbers.classList.toggle('is-active', info.showNumbers);
  els.btnNumbers.setAttribute('aria-pressed', String(info.showNumbers));

  if (state.stageMode !== 'practice') {
    const hl = animator.highlightedSet;
    state.strokePillEls.forEach((pill, idx) => {
      pill.classList.toggle('is-current', idx === info.activeIndex);
      pill.classList.toggle('is-done', idx < info.completedCount && idx !== info.activeIndex);
      pill.classList.toggle('is-highlighted', hl.has(idx));
    });
  }
}

function formatGradeLabel(g) {
  if (g >= 1 && g <= 6) return `Grade ${g}`;
  if (g === 8) return 'Secondary';
  if (g === 9 || g === 10) return 'Jinmeiyō';
  return 'Other';
}

function formatGradeShort(g) {
  if (g >= 1 && g <= 6) return `G${g}`;
  if (g === 8) return 'S';
  return '';
}

function normalizeKradDisplay(glyph) {
  return KRAD_DISPLAY_MAP[glyph] || glyph;
}

/**
 * Compute search haystack lazily only when the user actually searches (0 ms at startup).
 */
function getSearchText(item) {
  if (item._search !== undefined) return item._search;
  const parts = [
    item.k,
    ...item.m,
    ...item.on,
    ...item.kun,
    ...item.on.map(katakanaToHiragana),
    ...item.on.map(kanaToRomaji),
    ...item.kun.map((r) => r.replace(/[.\-]/g, '')),
    ...item.kun.map(kanaToRomaji),
    ...(item.krad || []),
    ...(item.krad || []).map(normalizeKradDisplay),
    ...(item.vg || []),
  ];
  item._search = parts.join(' ').toLowerCase();
  return item._search;
}

function registerChunkItems(chunkMeta, items) {
  if (state.loadedChunkIds.has(chunkMeta.id)) return;
  const baseOffset = chunkMeta.offset || 0;
  for (let i = 0; i < items.length; i++) {
    const raw = items[i];
    if (state.kanjiMap.has(raw.k)) continue;
    const item = {
      ...raw,
      _order: baseOffset + i,
    };
    state.allKanji.push(item);
    state.kanjiMap.set(item.k, item);
  }
  state.loadedChunkIds.add(chunkMeta.id);
}

async function loadChunk(chunkId) {
  if (state.loadedChunkIds.has(chunkId)) return;
  if (state.chunkPromises.has(chunkId)) {
    return state.chunkPromises.get(chunkId);
  }

  const chunkMeta = state.chunksManifest.find((c) => c.id === chunkId);
  if (!chunkMeta) return;

  const p = cachedFetchJson(`data/chunks/${chunkId}.json`)
    .then((items) => {
      registerChunkItems(chunkMeta, items);
    })
    .finally(() => {
      state.chunkPromises.delete(chunkId);
    });

  state.chunkPromises.set(chunkId, p);
  return p;
}

function getUnloadedChunksForCurrentView() {
  if (state.gradeFilter === 'all') {
    return state.chunksManifest.filter((c) => !state.loadedChunkIds.has(c.id));
  }
  return state.chunksManifest.filter(
    (c) => String(c.grade) === state.gradeFilter && !state.loadedChunkIds.has(c.id)
  );
}

async function loadNextChunkInOrder() {
  if (state.isLoadingNextChunk) return false;
  const remaining = getUnloadedChunksForCurrentView();
  if (!remaining.length) return false;

  const next = remaining[0];
  state.isLoadingNextChunk = true;
  updateGridFooter();

  try {
    await loadChunk(next.id);
    applyFiltersAndSort({ preserveScroll: true });
    return true;
  } catch (err) {
    console.warn('Failed to load chunk:', next.id, err);
    return false;
  } finally {
    state.isLoadingNextChunk = false;
    updateGridFooter();
  }
}

async function ensureGradeLoaded(gradeStr) {
  const needed = gradeStr === 'all'
    ? (state.loadedChunkIds.size === 0 ? state.chunksManifest.slice(0, 1) : [])
    : state.chunksManifest.filter(
        (c) => String(c.grade) === gradeStr && !state.loadedChunkIds.has(c.id)
      );

  if (!needed.length) return;
  els.resultCount.textContent = 'Loading…';
  await Promise.all(needed.map((c) => loadChunk(c.id)));
}

let loadAllPromise = null;
async function ensureAllChunksLoaded(onProgress) {
  const remaining = state.chunksManifest.filter((c) => !state.loadedChunkIds.has(c.id));
  if (!remaining.length) return;
  if (loadAllPromise) return loadAllPromise;

  state.isLoadingAll = true;
  loadAllPromise = (async () => {
    const total = state.chunksManifest.length;
    // Fetch remaining chunks in polite parallel batches of 4
    for (let i = 0; i < remaining.length; i += 4) {
      const batch = remaining.slice(i, i + 4);
      await Promise.all(batch.map((c) => loadChunk(c.id)));
      if (onProgress) onProgress(state.loadedChunkIds.size, total);
    }
  })().finally(() => {
    state.isLoadingAll = false;
    loadAllPromise = null;
  });

  return loadAllPromise;
}

async function fetchStrokeShard(char) {
  const shards = state.strokeShardCount || 64;
  const bucket = (char.codePointAt(0) % shards).toString(16).padStart(2, '0');
  if (state.strokeShardCache.has(bucket)) {
    return state.strokeShardCache.get(bucket)[char] || null;
  }
  const shard = await cachedFetchJson(`data/strokes/${bucket}.json`);
  state.strokeShardCache.set(bucket, shard);
  return shard[char] || null;
}

function showSkeletons(count = 24) {
  const frag = document.createDocumentFragment();
  for (let i = 0; i < count; i++) {
    const skel = document.createElement('div');
    skel.className = 'kanji-skeleton';
    skel.setAttribute('aria-hidden', 'true');
    frag.appendChild(skel);
  }
  els.grid.innerHTML = '';
  els.grid.appendChild(frag);
}

function updateGridFooter() {
  const unloaded = getUnloadedChunksForCurrentView();
  const hasMoreToRender = state.renderedCount < state.filtered.length;

  // Hide footer if filtering/searching or nothing more to load
  if (!unloaded.length && !hasMoreToRender) {
    els.gridFooter.hidden = true;
    return;
  }

  if (
    unloaded.length &&
    !state.searchQuery.trim() &&
    !state.filterBookmarked &&
    state.filterLearned === 'all' &&
    state.selectedComponents.length === 0 &&
    state.scannedKanji.length === 0 &&
    state.sortBy === 'grade'
  ) {
    const nextChunk = unloaded[0];
    const totalExpected = state.gradeFilter === 'all'
      ? (state.meta?.count || state.filtered.length)
      : (state.meta?.gradeCounts?.[state.gradeFilter] || state.filtered.length);

    els.gridFooter.hidden = false;
    els.gridFooterStatus.textContent = `Showing ${state.renderedCount.toLocaleString()} of ${totalExpected.toLocaleString()} kanji`;
    els.btnLoadMore.disabled = state.isLoadingNextChunk;
    els.btnLoadMore.textContent = state.isLoadingNextChunk
      ? `Loading ${nextChunk.label}…`
      : `Load ${nextChunk.label} (+${nextChunk.count})`;
  } else {
    els.gridFooter.hidden = true;
  }
}

function updateResultCountLabel() {
  const unloaded = getUnloadedChunksForCurrentView();
  const isUnfilteredAll =
    state.gradeFilter === 'all' &&
    !state.filterBookmarked &&
    state.filterLearned === 'all' &&
    !state.searchQuery.trim() &&
    state.selectedComponents.length === 0 &&
    state.scannedKanji.length === 0 &&
    state.sortBy === 'grade';

  if (state.isLoadingAll) {
    els.resultCount.textContent = `${state.filtered.length.toLocaleString()} matches (loading all…)`;
  } else if (isUnfilteredAll && unloaded.length && state.meta?.count) {
    els.resultCount.textContent = `${state.filtered.length.toLocaleString()} / ${state.meta.count.toLocaleString()} kanji`;
  } else {
    els.resultCount.textContent = `${state.filtered.length.toLocaleString()} kanji`;
  }
}

function itemMatchesComponent(item, comp) {
  const target = comp.glyph;
  const targetDisplay = comp.display;
  const inKrad = (item.krad || []).some(
    (g) => g === target || normalizeKradDisplay(g) === targetDisplay
  );
  if (inKrad) return true;
  const inVg = (item.vg || []).includes(target) || (item.vg || []).includes(targetDisplay);
  if (inVg) return true;
  return item.k === target || item.k === targetDisplay;
}

function applyFiltersAndSort({ preserveScroll = false } = {}) {
  const qRaw = state.searchQuery.trim();
  const q = qRaw.toLowerCase();
  const qHira = katakanaToHiragana(q);
  const queryHanChars = qRaw ? Array.from(new Set(qRaw.match(/\p{Script=Han}/gu) || [])) : [];
  const queryHanIndex = queryHanChars.length > 0
    ? new Map(queryHanChars.map((ch, i) => [ch, i]))
    : null;
  const grade = state.gradeFilter;
  const comps = state.selectedComponents;
  const scanned = state.scannedKanji;
  const scannedIndex = scanned.length > 0 ? new Map(scanned.map((ch, i) => [ch, i])) : null;

  const matched = state.allKanji.filter((item) => {
    if (grade !== 'all' && String(item.g) !== grade) {
      return false;
    }

    if (state.filterBookmarked && !state.bookmarkedKanji.has(item.k)) {
      return false;
    }

    if (state.filterLearned === 'learned' && !state.learnedKanji.has(item.k)) {
      return false;
    }

    if (state.filterLearned === 'unlearned' && state.learnedKanji.has(item.k)) {
      return false;
    }

    if (scannedIndex && !scannedIndex.has(item.k)) {
      return false;
    }

    if (comps.length > 0 && !comps.every((c) => itemMatchesComponent(item, c))) {
      return false;
    }

    if (queryHanIndex) {
      if (!queryHanIndex.has(item.k)) {
        return false;
      }
    } else if (q) {
      if (item.k === q) return true;
      const haystack = getSearchText(item);
      if (!haystack.includes(q) && !haystack.includes(qHira)) {
        return false;
      }
    }

    return true;
  });

  if (state.sortBy === 'strokes') {
    matched.sort((a, b) => a.s - b.s || (a.g || 99) - (b.g || 99) || (a.f || 99999) - (b.f || 99999));
  } else if (state.sortBy === 'freq') {
    matched.sort((a, b) => (a.f || 99999) - (b.f || 99999) || (a.g || 99) - (b.g || 99));
  } else if (queryHanIndex) {
    matched.sort((a, b) => queryHanIndex.get(a.k) - queryHanIndex.get(b.k));
  } else if (scannedIndex) {
    matched.sort((a, b) => scannedIndex.get(a.k) - scannedIndex.get(b.k));
  } else {
    matched.sort((a, b) => a._order - b._order);
  }

  if (!queryHanIndex && q.length === 1) {
    const exactIdx = matched.findIndex((item) => item.k === q);
    if (exactIdx > 0) {
      const [exact] = matched.splice(exactIdx, 1);
      matched.unshift(exact);
    }
  }

  // Fast append path when simply loading the next chunk at the end of the grid
  const canAppendOnly =
    preserveScroll &&
    state.sortBy === 'grade' &&
    !q &&
    !state.filterBookmarked &&
    state.filterLearned === 'all' &&
    comps.length === 0 &&
    scanned.length === 0 &&
    state.renderedCount > 0 &&
    matched.length > state.renderedCount &&
    els.grid.children.length === state.renderedCount;

  state.filtered = matched;
  els.errorState.hidden = true;
  els.emptyState.hidden = matched.length > 0 || state.isLoadingAll;

  if (!canAppendOnly) {
    state.renderedCount = 0;
    els.grid.innerHTML = '';
  }

  renderNextBatch();
  updateResultCountLabel();
  updateGridFooter();
  updateNavButtons();
  if (state.pickerOpen) {
    updateComponentPickerStates();
  }
  if (state.batchMode) {
    syncBatchBar();
  }
}

function createTileElement(item) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'kanji-tile';
  btn.dataset.kanji = item.k;

  const isLearned = state.learnedKanji.has(item.k);
  const isBookmarked = state.bookmarkedKanji.has(item.k);
  const isBatchPicked = state.batchMode && state.batchSelected.has(item.k);
  if (isLearned) btn.classList.add('is-learned');
  if (isBookmarked) btn.classList.add('is-bookmarked');
  if (isBatchPicked) {
    btn.classList.add('is-batch-picked');
    btn.setAttribute('aria-pressed', 'true');
  } else if (state.batchMode) {
    btn.setAttribute('aria-pressed', 'false');
  }
  if (item.k === state.selectedChar) {
    btn.classList.add('is-selected');
    btn.setAttribute('aria-current', 'true');
  }

  const primaryMeaning = item.m[0] || '';
  const statusSuffix = `${isLearned ? ', learned' : ''}${isBookmarked ? ', bookmarked' : ''}`;
  btn.setAttribute('aria-label', `${item.k}, ${primaryMeaning}, ${item.s} strokes${statusSuffix}`);

  btn.innerHTML = `
    ${isBookmarked ? TILE_BOOKMARK_ICON_HTML : ''}
    ${TILE_BATCH_CHECK_HTML}
    <span class="tile-meta">
      <span class="tile-grade">${formatGradeShort(item.g)}</span>
      <span class="tile-strokes">${item.s}</span>
    </span>
    <span class="tile-glyph" lang="ja">${item.k}</span>
    <span class="tile-meaning">${escapeHtml(primaryMeaning)}</span>
  `;
  return btn;
}

function renderNextBatch() {
  if (state.renderedCount >= state.filtered.length) return;
  const end = Math.min(state.renderedCount + GRID_BATCH_SIZE, state.filtered.length);
  const frag = document.createDocumentFragment();
  for (let i = state.renderedCount; i < end; i++) {
    frag.appendChild(createTileElement(state.filtered[i]));
  }
  els.grid.appendChild(frag);
  state.renderedCount = end;
  updateGridFooter();
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatKunReading(reading) {
  const dotIdx = reading.indexOf('.');
  if (dotIdx === -1) return escapeHtml(reading);
  const stem = escapeHtml(reading.slice(0, dotIdx));
  const okuri = escapeHtml(reading.slice(dotIdx + 1));
  return `${stem}<span class="okurigana">${okuri}</span>`;
}

function safeDecodeHash() {
  const raw = location.hash ? location.hash.slice(1) : '';
  if (!raw) return '';
  try {
    return decodeURIComponent(raw);
  } catch {
    return '';
  }
}

let lastFocusedBeforeInspector = null;

function syncMobileInspectorScrollLock() {
  const lock = Boolean(state.selectedChar) && window.innerWidth < 960;
  document.body.classList.toggle('has-mobile-inspector', lock);
}

async function selectKanji(char, { updateHash = true } = {}) {
  let item = state.kanjiMap.get(char);
  if (!item) {
    // Kanji might live in an unloaded grade chunk (e.g., deep link or Open component)
    try {
      await ensureAllChunksLoaded();
      applyFiltersAndSort();
      item = state.kanjiMap.get(char);
    } catch {
      return;
    }
  }
  if (!item) return;

  if (state.pickerOpen) {
    closeComponentPicker();
  }
  if (state.batchMode) {
    setBatchMode(false);
  }

  const wasOpen = Boolean(state.selectedChar);
  if (!wasOpen && document.activeElement instanceof HTMLElement && !els.inspector.contains(document.activeElement)) {
    lastFocusedBeforeInspector = document.activeElement;
  }

  state.selectedChar = char;
  state.lockedComponentKey = null;

  document.querySelectorAll('.kanji-tile.is-selected').forEach((tile) => {
    tile.classList.remove('is-selected');
    tile.removeAttribute('aria-current');
  });
  document.querySelectorAll(`.kanji-tile[data-kanji="${CSS.escape(char)}"]`).forEach((tile) => {
    tile.classList.add('is-selected');
    tile.setAttribute('aria-current', 'true');
  });

  resetInspectorDragStyles();
  els.workspace.classList.add('has-inspector');
  els.inspector.inert = false;
  els.inspector.setAttribute('aria-hidden', 'false');
  els.inspectorBackdrop.hidden = false;
  els.inspectorBody.scrollTop = 0;
  syncMobileInspectorScrollLock();

  if (!wasOpen && window.innerWidth < 960) {
    els.btnCloseInspector?.focus({ preventScroll: true });
  }

  if (updateHash && safeDecodeHash() !== char) {
    history.replaceState(null, '', `#${encodeURIComponent(char)}`);
  }

  renderKanjiDetails(item);
  syncInspectorStatusButtons();
  syncInspectorListsButton();
  if (state.inspectorListsOpen) {
    renderInspectorListsPopover();
  }
  document.body.classList.toggle('is-practice-mode', state.stageMode === 'practice');
  updateNavButtons();

  // Show loading shimmer only if shard isn't already in memory
  const bucket = (char.codePointAt(0) % (state.strokeShardCount || 64)).toString(16).padStart(2, '0');
  const alreadyCached = state.strokeShardCache.has(bucket);
  if (!alreadyCached) {
    animator.load([], []);
    els.strokeStrip.innerHTML = '';
    renderExamples([], [], char);
    els.stageFrame.classList.add('is-loading');
  }

  try {
    const strokeData = await fetchStrokeShard(char);
    if (state.selectedChar !== char) return;
    els.stageFrame.classList.remove('is-loading');
    state.currentStrokeData = strokeData;

    if (strokeData && strokeData.p) {
      animator.load(strokeData.p, strokeData.t);
      renderStrokeStrip(strokeData.p, strokeData.t);
      els.strokeStrip.hidden = state.stageMode === 'practice';
      renderVgComponents(strokeData.c || [], item);
      renderExamples(strokeData.w || [], strokeData.ex || [], char);
      practice.load(strokeData.p);
      if (state.stageMode === 'practice') {
        animator.clear();
        els.numberLayer.classList.add('is-hidden');
        practice.setEnabled(true);
      } else {
        els.stageCaption.classList.remove('is-ok', 'is-error');
        animator.replay();
      }
    } else {
      animator.load([], []);
      practice.load([]);
      els.strokeStrip.innerHTML = '';
      renderVgComponents([], item);
      renderExamples([], [], char);
    }
  } catch (err) {
    console.error('Error loading strokes:', err);
    if (state.selectedChar === char) {
      els.stageFrame.classList.remove('is-loading');
      els.stageCaption.textContent = 'Offline — tap canvas to retry';
      renderExamples([], [], char);
    }
  }
}

function highlightTargetKanji(text, targetKanji) {
  if (!targetKanji || !text.includes(targetKanji)) return escapeHtml(text);
  return text
    .split(targetKanji)
    .map((part) => escapeHtml(part))
    .join(`<span class="kanji-mark" lang="ja">${escapeHtml(targetKanji)}</span>`);
}

function renderWordRuby(word, reading, furigana, targetKanji) {
  if (Array.isArray(furigana) && furigana.length > 0) {
    return furigana
      .map((seg) => {
        const base = highlightTargetKanji(seg[0], targetKanji);
        if (seg.length === 2 && seg[1]) {
          return `<ruby>${base}<rt>${escapeHtml(seg[1])}</rt></ruby>`;
        }
        return base;
      })
      .join('');
  }
  return `<ruby>${highlightTargetKanji(word, targetKanji)}<rt>${escapeHtml(reading)}</rt></ruby>`;
}

function renderExamples(words, sentences, targetChar) {
  if (Array.isArray(words) && words.length > 0) {
    els.sectionWords.hidden = false;
    if (els.wordsCount) {
      els.wordsCount.textContent = words.length === 1 ? '1 word' : `${words.length} words`;
    }
    els.detailWords.innerHTML = words
      .map(([word, reading, gloss, furigana]) => {
        const rubyHtml = renderWordRuby(word, reading, furigana, targetChar);
        return `<div class="word-item">
          <div class="word-ruby" lang="ja">${rubyHtml}</div>
          <div class="word-gloss">${escapeHtml(gloss)}</div>
        </div>`;
      })
      .join('');
  } else {
    els.sectionWords.hidden = true;
    if (els.wordsCount) els.wordsCount.textContent = '';
    els.detailWords.innerHTML = '';
  }

  if (Array.isArray(sentences) && sentences.length > 0) {
    els.sectionSentences.hidden = false;
    if (els.sentencesCount) {
      els.sentencesCount.textContent = sentences.length === 1 ? '1 example' : `${sentences.length} examples`;
    }
    els.detailSentences.innerHTML = sentences
      .map(([jp, en]) => `<div class="sentence-item">
        <p class="sentence-jp" lang="ja">${highlightTargetKanji(jp, targetChar)}</p>
        <p class="sentence-en">${escapeHtml(en)}</p>
      </div>`)
      .join('');
  } else {
    els.sectionSentences.hidden = true;
    if (els.sentencesCount) els.sentencesCount.textContent = '';
    els.detailSentences.innerHTML = '';
  }
}

function resetInspectorDragStyles() {
  els.inspector.classList.remove('is-dragging');
  els.inspectorBackdrop.classList.remove('is-dragging');
  els.inspector.style.transform = '';
  els.inspectorBackdrop.style.opacity = '';
}

function closeInspector() {
  const hadFocusInside = Boolean(
    document.activeElement && els.inspector.contains(document.activeElement)
  );
  animator.stop();
  practice.setEnabled(false);
  setStageFullscreen(false);
  setInspectorListsOpen(false);
  document.body.classList.remove('is-practice-mode');
  state.selectedChar = null;
  state.lockedComponentKey = null;
  els.stageFrame.classList.remove('is-loading');
  resetInspectorDragStyles();
  renderExamples([], [], '');
  els.workspace.classList.remove('has-inspector');
  els.inspector.setAttribute('aria-hidden', 'true');
  els.inspector.inert = true;
  els.inspectorBackdrop.hidden = true;
  syncMobileInspectorScrollLock();

  document.querySelectorAll('.kanji-tile.is-selected').forEach((tile) => {
    tile.classList.remove('is-selected');
    tile.removeAttribute('aria-current');
  });

  if (location.hash) {
    history.replaceState(null, '', location.pathname + location.search);
  }

  const returnTarget = lastFocusedBeforeInspector;
  lastFocusedBeforeInspector = null;
  if (returnTarget && returnTarget.isConnected && hadFocusInside) {
    returnTarget.focus({ preventScroll: true });
  }
}

function renderKanjiDetails(item) {
  if (els.topbarKanji) {
    els.topbarKanji.textContent = item.k;
    els.topbarKanji.hidden = state.stageMode === 'practice' && practice.guideMode === 'memory';
  }

  const parts = [];
  if (item.g) {
    parts.push(`<span class="meta-badge meta-badge-accent">${formatGradeLabel(item.g)}</span>`);
  }

  const inlineFacts = [];
  inlineFacts.push(
    `<span class="meta-fact">${item.s} <span class="meta-unit-full">${item.s === 1 ? 'stroke' : 'strokes'}</span><span class="meta-unit-short" aria-hidden="true">str</span></span>`
  );
  if (item.j) {
    inlineFacts.push(`<span class="meta-fact" title="Legacy 4-level JLPT from KANJIDIC2">JLPT ${item.j}</span>`);
  }
  if (item.f) {
    inlineFacts.push(`<span class="meta-fact" title="Newspaper frequency rank">#${item.f}</span>`);
  }
  parts.push(`<span class="meta-line">${inlineFacts.join('<span class="meta-dot" aria-hidden="true">&middot;</span>')}</span>`);
  els.inspectorBadges.innerHTML = parts.join('');

  els.detailMeanings.textContent = item.m.length ? item.m.join(', ') : 'No English meanings listed';

  if (item.on.length) {
    els.detailOn.innerHTML = item.on
      .map((r) => `<span class="reading-pill reading-pill-on" lang="ja">${escapeHtml(r)}</span>`)
      .join('');
  } else {
    els.detailOn.innerHTML = '<span class="reading-empty">—</span>';
  }

  if (item.kun.length) {
    els.detailKun.innerHTML = item.kun
      .map((r) => `<span class="reading-pill reading-pill-kun" lang="ja">${formatKunReading(r)}</span>`)
      .join('');
  } else {
    els.detailKun.innerHTML = '<span class="reading-empty">—</span>';
  }

  const nanori = item.nanori || [];
  if (nanori.length) {
    els.rowNanori.hidden = false;
    renderNanori(nanori, false);
  } else {
    els.rowNanori.hidden = true;
    els.detailNanori.innerHTML = '';
  }

  const radInfo = item.r ? state.radicals[String(item.r)] : null;
  if (radInfo) {
    const [radGlyph, radName] = radInfo;
    els.detailRadical.hidden = false;
    els.detailRadical.innerHTML = `
      <span class="radical-glyph" lang="ja">${radGlyph}</span>
      <div class="radical-info">
        <div class="radical-title">Radical #${item.r} &middot; ${escapeHtml(radName)}</div>
        <div class="radical-sub">Classical Kangxi radical</div>
      </div>
      <button type="button" class="comp-action-btn" data-filter-comp="${radGlyph}">Filter</button>
    `;
  } else {
    els.detailRadical.hidden = true;
  }

  const krad = item.krad || [];
  if (krad.length) {
    els.kradBlock.hidden = false;
    els.detailKrad.innerHTML = krad
      .map((rawGlyph) => {
        const displayGlyph = normalizeKradDisplay(rawGlyph);
        const linked = state.kanjiMap.get(displayGlyph) || state.kanjiMap.get(rawGlyph);
        const hint = linked && linked.m[0] ? `<small>${escapeHtml(linked.m[0])}</small>` : '';
        return `<button type="button" class="krad-chip" data-krad-raw="${rawGlyph}" data-krad-display="${displayGlyph}" title="Filter grid by part ${displayGlyph}">
          <span lang="ja">${displayGlyph}</span>${hint}
        </button>`;
      })
      .join('');
  } else {
    els.kradBlock.hidden = true;
    els.detailKrad.innerHTML = '';
  }
}

function renderNanori(nanori, expanded) {
  const MAX_PREVIEW = 6;
  const shown = expanded ? nanori : nanori.slice(0, MAX_PREVIEW);
  const pills = shown
    .map((r) => `<span class="reading-pill reading-pill-nanori" lang="ja">${escapeHtml(r)}</span>`)
    .join('');
  const toggleBtn = nanori.length > MAX_PREVIEW
    ? `<button type="button" class="nanori-toggle" id="btn-nanori-toggle">${expanded ? 'Show less' : `+${nanori.length - MAX_PREVIEW} more`}</button>`
    : '';
  els.detailNanori.innerHTML = pills + toggleBtn;

  const btn = document.getElementById('btn-nanori-toggle');
  if (btn) {
    btn.addEventListener('click', () => renderNanori(nanori, !expanded));
  }
}

function renderStrokeStrip(paths, types) {
  els.strokeStrip.innerHTML = '';
  state.strokePillEls = [];
  const frag = document.createDocumentFragment();

  paths.forEach((_, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'stroke-pill';
    const typeChar = (types[idx] || '').slice(0, 1);
    btn.innerHTML = `<span>${idx + 1}</span>${typeChar ? `<span class="stroke-type-char" lang="ja">${typeChar}</span>` : ''}`;
    btn.title = `Animate from stroke ${idx + 1}`;
    btn.addEventListener('click', () => {
      if (state.stageMode === 'practice') {
        practice.showHint();
      } else {
        animator.jumpToStroke(idx);
      }
    });
    frag.appendChild(btn);
    state.strokePillEls.push(btn);
  });

  els.strokeStrip.appendChild(frag);
}

function renderVgComponents(components, item) {
  els.detailVgComponents.innerHTML = '';

  if (!components.length) {
    els.componentsHint.hidden = true;
    els.detailVgComponents.innerHTML = `<p class="comp-none">Atomic character — not broken into smaller KanjiVG sub-components.</p>`;
    return;
  }

  els.componentsHint.hidden = false;
  const frag = document.createDocumentFragment();

  components.forEach((comp, idx) => {
    const key = `${comp.el}-${idx}`;
    const linked = state.kanjiMap.get(comp.el) || (comp.orig ? state.kanjiMap.get(comp.orig) : null);
    const meaningText = linked && linked.m[0] ? linked.m.slice(0, 2).join(', ') : '';
    const posLabel = comp.pos ? (POSITION_LABELS[comp.pos] || comp.pos) : '';
    const strokeRange = comp.s.length === 1
      ? `stroke ${comp.s[0] + 1}`
      : `${comp.s.length} strokes`;

    const row = document.createElement('div');
    row.className = `comp-item${comp.d > 1 ? ' is-sub' : ''}`;
    row.dataset.compKey = key;

    const badges = [];
    if (comp.rad === 'general') badges.push('<span class="comp-badge comp-badge-rad">Radical</span>');
    else if (comp.rad === 'tradit') badges.push('<span class="comp-badge comp-badge-rad">Trad. Radical</span>');
    if (comp.phon) badges.push('<span class="comp-badge comp-badge-phon">Phonetic</span>');
    if (posLabel) badges.push(`<span class="comp-badge comp-badge-pos">${escapeHtml(posLabel)}</span>`);

    const openTarget = (state.allCharsSet.has(comp.el) || state.kanjiMap.has(comp.el))
      ? comp.el
      : (comp.orig && (state.allCharsSet.has(comp.orig) || state.kanjiMap.has(comp.orig)) ? comp.orig : null);

    row.innerHTML = `
      <button type="button" class="comp-main" aria-label="Highlight ${comp.el} strokes">
        <span class="comp-glyph" lang="ja">${escapeHtml(comp.el)}</span>
        <span class="comp-text">
          <span class="comp-line1">
            ${meaningText ? `<span class="comp-meaning">${escapeHtml(meaningText)}</span>` : `<span class="comp-meaning">Part ${escapeHtml(comp.el)}</span>`}
            ${comp.orig ? `<span class="comp-orig" lang="ja">(from ${escapeHtml(comp.orig)})</span>` : ''}
          </span>
          <span class="comp-line2">
            ${badges.join('')}
            <span class="comp-strokes">${strokeRange}</span>
          </span>
        </span>
      </button>
      <div class="comp-actions">
        <button type="button" class="comp-action-btn" data-filter-comp="${escapeHtml(comp.el)}" title="Filter grid by ${escapeHtml(comp.el)}">Filter</button>
        ${openTarget && openTarget !== item.k ? `<button type="button" class="comp-action-btn comp-action-open" data-open-kanji="${escapeHtml(openTarget)}" title="Inspect ${escapeHtml(openTarget)}">Open</button>` : ''}
      </div>
    `;

    const captionLabel = `${comp.el}${comp.orig ? ` (${comp.orig})` : ''}${meaningText ? ` · ${meaningText}` : ''}`;

    const applyHighlight = () => {
      if (state.stageMode === 'practice') return;
      animator.highlightStrokes(comp.s, captionLabel);
      syncAnimatorControls({
        isPlaying: animator.isPlaying,
        completedCount: animator.completedCount,
        activeIndex: animator.activeIndex,
        currentDisplay: animator.activeIndex >= 0 ? animator.activeIndex + 1 : animator.completedCount,
        total: animator.total,
        speed: animator.speed,
        showNumbers: animator.showNumbers,
      });
    };

    const clearHighlightIfUnlocked = () => {
      if (state.stageMode === 'practice' || state.lockedComponentKey) return;
      animator.highlightStrokes([], '');
      syncAnimatorControls({
        isPlaying: animator.isPlaying,
        completedCount: animator.completedCount,
        activeIndex: animator.activeIndex,
        currentDisplay: animator.activeIndex >= 0 ? animator.activeIndex + 1 : animator.completedCount,
        total: animator.total,
        speed: animator.speed,
        showNumbers: animator.showNumbers,
      });
    };

    row.addEventListener('mouseenter', () => {
      if (state.stageMode !== 'practice' && !state.lockedComponentKey) applyHighlight();
    });
    row.addEventListener('mouseleave', clearHighlightIfUnlocked);

    const mainBtn = row.querySelector('.comp-main');
    mainBtn.addEventListener('click', () => {
      if (state.stageMode === 'practice') {
        setStageMode('animate');
      }
      const wasLocked = state.lockedComponentKey === key;
      els.detailVgComponents.querySelectorAll('.comp-item.is-locked')
        .forEach((el) => el.classList.remove('is-locked'));

      if (wasLocked) {
        state.lockedComponentKey = null;
        clearHighlightIfUnlocked();
      } else {
        state.lockedComponentKey = key;
        row.classList.add('is-locked');
        applyHighlight();
      }
    });

    frag.appendChild(row);
  });

  els.detailVgComponents.appendChild(frag);
}

function isComponentSelected(rawGlyph, displayGlyph) {
  return state.selectedComponents.some(
    (c) => c.glyph === rawGlyph || c.display === displayGlyph
  );
}

function renderActiveComponentChips() {
  const comps = state.selectedComponents;
  const count = comps.length;
  const scanCount = state.scannedKanji.length;

  els.btnComponentPicker.classList.toggle('is-active', state.pickerOpen || count > 0);
  els.componentPickerBadge.hidden = count === 0;
  els.componentPickerBadge.textContent = String(count);
  els.btnPickerClear.hidden = count === 0;

  if (count === 0 && scanCount === 0) {
    els.activeComponentChips.hidden = true;
    els.activeComponentChips.innerHTML = '';
    return;
  }

  els.activeComponentChips.hidden = false;
  const scanChipHtml = scanCount > 0
    ? `<span class="active-chip active-chip-scan">
        <span>Photo (${scanCount})</span>
        <button type="button" class="active-chip-clear" data-clear-scan="true" aria-label="Clear scanned photo filter">&times;</button>
      </span>`
    : '';
  const chipsHtml = comps
    .map(
      (c) => `<span class="active-chip">
        <span class="active-chip-glyph" lang="ja">${escapeHtml(c.display)}</span>
        <button type="button" class="active-chip-clear" data-remove-comp="${escapeHtml(c.display)}" aria-label="Remove component ${escapeHtml(c.display)}">&times;</button>
      </span>`
    )
    .join('');
  const resetHtml = count + (scanCount > 0 ? 1 : 0) >= 2
    ? '<button type="button" class="active-chips-reset" data-clear-all-comps="true">Clear</button>'
    : '';
  els.activeComponentChips.innerHTML = scanChipHtml + chipsHtml + resetHtml;
}

function renderComponentPicker() {
  const filter = state.pickerStrokeFilter;
  const items = state.componentsCatalog.filter((c) => {
    if (filter === 'all') return true;
    if (filter === '9+') return c.strokes >= 9;
    return String(c.strokes) === filter;
  });

  const showStrokeTags = filter === 'all' || filter === '9+';
  let lastStroke = -1;
  const frag = document.createDocumentFragment();

  items.forEach((c) => {
    if (showStrokeTags && c.strokes !== lastStroke) {
      lastStroke = c.strokes;
      const tag = document.createElement('span');
      tag.className = 'picker-stroke-tag';
      tag.textContent = String(c.strokes);
      tag.setAttribute('aria-label', `${c.strokes} strokes`);
      frag.appendChild(tag);
    }

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'comp-pick-btn';
    btn.dataset.raw = c.raw;
    btn.dataset.display = c.display;
    btn.dataset.label = c.label;
    btn.setAttribute('lang', 'ja');
    btn.setAttribute('aria-pressed', String(isComponentSelected(c.raw, c.display)));
    btn.textContent = c.display;
    frag.appendChild(btn);
  });

  els.pickerGrid.innerHTML = '';
  els.pickerGrid.appendChild(frag);
  updateComponentPickerStates();
}

function updateComponentPickerStates() {
  if (!state.pickerOpen) return;

  // Tally how many currently matching kanji contain each component (live AND narrowing)
  const countsByDisplay = new Map();
  const candidates = state.filtered;

  for (let i = 0; i < candidates.length; i++) {
    const item = candidates[i];
    const seen = new Set();
    const krad = item.krad || [];
    for (let j = 0; j < krad.length; j++) {
      seen.add(normalizeKradDisplay(krad[j]));
    }
    const vg = item.vg || [];
    for (let j = 0; j < vg.length; j++) {
      seen.add(vg[j]);
    }
    seen.add(item.k);
    for (const g of seen) {
      countsByDisplay.set(g, (countsByDisplay.get(g) || 0) + 1);
    }
  }

  let availableCount = 0;
  const buttons = els.pickerGrid.querySelectorAll('.comp-pick-btn');
  buttons.forEach((btn) => {
    const raw = btn.dataset.raw;
    const display = btn.dataset.display;
    const label = btn.dataset.label || display;
    const selected = isComponentSelected(raw, display);
    const matchCount = countsByDisplay.get(display) || (raw !== display ? countsByDisplay.get(raw) || 0 : 0);
    const disabled = !selected && matchCount === 0;

    if (!disabled) availableCount += 1;
    btn.classList.toggle('is-selected', selected);
    btn.classList.toggle('is-disabled', disabled);
    btn.disabled = disabled;
    btn.setAttribute('aria-pressed', String(selected));
    btn.title = selected
      ? `${display}${label ? ` · ${label}` : ''} (selected — tap to remove)`
      : `${display}${label ? ` · ${label}` : ''} (${matchCount} matching)`;
  });

  if (state.isLoadingAll) {
    els.pickerStatus.textContent = 'Loading full kanji index…';
  } else if (state.selectedComponents.length > 0) {
    els.pickerStatus.textContent = `${candidates.length.toLocaleString()} matching · ${availableCount} parts available`;
  } else {
    els.pickerStatus.textContent = 'Select one or more parts to narrow kanji';
  }
}

function updateHeaderHeight() {
  if (!els.header) return;
  const h = Math.floor(els.header.getBoundingClientRect().height);
  document.documentElement.style.setProperty('--header-h', `${h}px`);
}

async function openComponentPicker() {
  state.pickerOpen = true;
  updateHeaderHeight();
  els.componentPicker.hidden = false;
  els.btnComponentPicker.setAttribute('aria-expanded', 'true');
  renderActiveComponentChips();
  renderComponentPicker();
  updateHeaderHeight();

  if (state.loadedChunkIds.size < state.chunksManifest.length) {
    els.pickerStatus.textContent = 'Loading full kanji index…';
    await ensureAllChunksLoaded(() => {
      applyFiltersAndSort();
      updateComponentPickerStates();
    });
    applyFiltersAndSort();
    updateComponentPickerStates();
  }
}

function closeComponentPicker() {
  state.pickerOpen = false;
  els.componentPicker.hidden = true;
  els.btnComponentPicker.setAttribute('aria-expanded', 'false');
  renderActiveComponentChips();
  updateHeaderHeight();
}

function toggleComponentPicker() {
  if (state.pickerOpen) {
    closeComponentPicker();
  } else {
    openComponentPicker();
  }
}

async function toggleComponentFilter(rawGlyph, displayGlyph = normalizeKradDisplay(rawGlyph), { scrollToTop = false } = {}) {
  const existingIdx = state.selectedComponents.findIndex(
    (c) => c.glyph === rawGlyph || c.display === displayGlyph
  );
  if (existingIdx !== -1) {
    state.selectedComponents.splice(existingIdx, 1);
  } else {
    state.selectedComponents.push({ glyph: rawGlyph, display: displayGlyph });
  }

  renderActiveComponentChips();
  applyFiltersAndSort();

  if (scrollToTop) {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  if (state.loadedChunkIds.size < state.chunksManifest.length) {
    await ensureAllChunksLoaded(() => {
      applyFiltersAndSort();
      updateComponentPickerStates();
    });
    applyFiltersAndSort();
  }
}

async function addComponentFilter(rawGlyph, displayGlyph = normalizeKradDisplay(rawGlyph)) {
  if (!isComponentSelected(rawGlyph, displayGlyph)) {
    state.selectedComponents.push({ glyph: rawGlyph, display: displayGlyph });
  }
  renderActiveComponentChips();
  applyFiltersAndSort();
  window.scrollTo({ top: 0, behavior: 'smooth' });
  if (window.innerWidth < 960) {
    closeInspector();
  }
  if (state.loadedChunkIds.size < state.chunksManifest.length) {
    await ensureAllChunksLoaded(() => {
      applyFiltersAndSort();
      updateComponentPickerStates();
    });
    applyFiltersAndSort();
  }
}

function removeComponentFilter(displayGlyph) {
  state.selectedComponents = state.selectedComponents.filter((c) => c.display !== displayGlyph);
  renderActiveComponentChips();
  applyFiltersAndSort();
}

function clearScannedFilter() {
  state.scannedKanji = [];
  renderActiveComponentChips();
  applyFiltersAndSort();
}

function clearComponentFilters() {
  state.selectedComponents = [];
  renderActiveComponentChips();
  applyFiltersAndSort();
}

function resetAllFilters() {
  state.gradeFilter = 'all';
  state.filterBookmarked = false;
  state.filterLearned = 'all';
  state.selectedComponents = [];
  state.scannedKanji = [];
  state.searchQuery = '';
  els.searchInput.value = '';
  els.searchClear.hidden = true;
  els.searchWrap.classList.remove('has-value');

  els.gradeFilters.querySelectorAll('.filter-pill').forEach((pill) => {
    const active = pill.dataset.grade === 'all';
    pill.classList.toggle('is-active', active);
    pill.setAttribute('aria-pressed', String(active));
  });

  syncStatusFilterPills();
  renderActiveComponentChips();
  applyFiltersAndSort();
}

/* ==========================================================================
   Section Navigation & Custom Kanji Lists
   ========================================================================== */

let pendingDeleteListId = null;
let pendingDeleteTimer = null;

function clearPendingDelete() {
  pendingDeleteListId = null;
  if (pendingDeleteTimer) {
    clearTimeout(pendingDeleteTimer);
    pendingDeleteTimer = null;
  }
  if (els.btnListDelete) {
    els.btnListDelete.textContent = 'Delete List';
    els.btnListDelete.removeAttribute('data-confirming');
  }
}

function setListSettingsOpen(open) {
  const show = Boolean(open);
  if (!show) clearPendingDelete();
  if (els.listSettingsPanel) {
    els.listSettingsPanel.hidden = !show;
  }
  if (els.btnListSettings) {
    els.btnListSettings.classList.toggle('is-active', show);
    els.btnListSettings.setAttribute('aria-expanded', String(show));
  }
  if (show) {
    const list = getActiveList();
    if (list && els.listRenameInput) {
      els.listRenameInput.value = list.name;
    }
    syncListSettingsLearnedRow(list);
  }
}

function setListAddTypeOpen(open, { focus = false } = {}) {
  const show = Boolean(open);
  if (els.listAddTypeWrap) {
    els.listAddTypeWrap.hidden = !show;
  }
  if (els.btnListAddType) {
    els.btnListAddType.classList.toggle('is-active', show);
    els.btnListAddType.setAttribute('aria-expanded', String(show));
  }
  if (show && focus && els.listAddInput) {
    els.listAddInput.focus();
  }
}

function getActiveList() {
  if (!state.activeListId) return null;
  return state.kanjiLists.find((l) => l.id === state.activeListId) || null;
}

function persistLists() {
  saveKanjiLists(state.kanjiLists);
  renderListsNavBadge();
  syncInspectorListsButton();
  if (state.inspectorListsOpen) {
    renderInspectorListsPopover();
  }
  if (state.batchListPopoverOpen) {
    renderBatchListsPopover();
  }
  if (els.scanDialog?.open && state.scanResult) {
    renderScanResults(state.scanResult);
  }
}

function renderListsNavBadge() {
  if (!els.navListsCount) return;
  const count = state.kanjiLists.length;
  els.navListsCount.hidden = count === 0;
  els.navListsCount.textContent = String(count);
}

function setActiveSection(section) {
  const next = section === 'lists' ? 'lists' : 'browse';
  state.activeSection = next;

  if (els.sectionTabs) {
    els.sectionTabs.dataset.section = next;
    els.sectionTabs.querySelectorAll('.section-tab').forEach((tab) => {
      const active = tab.dataset.section === next;
      tab.classList.toggle('is-active', active);
      tab.setAttribute('aria-selected', String(active));
    });
  }

  const isLists = next === 'lists';
  if (els.browseView) els.browseView.hidden = isLists;
  if (els.listsView) els.listsView.hidden = !isLists;
  if (els.searchWrap) els.searchWrap.hidden = isLists;
  if (els.filterBar) els.filterBar.hidden = isLists;

  if (isLists) {
    closeComponentPicker();
    if (state.batchMode) setBatchMode(false);
    renderListsSection();
  } else {
    clearPendingDelete();
    setListSettingsOpen(false);
    showCreateListForm(false);
    setListEditMode(false);
  }

  updateHeaderHeight();
  updateNavButtons();
}

function renderListsSection() {
  renderListsNavBadge();
  const active = getActiveList();
  if (active) {
    els.listsOverview.hidden = true;
    els.listDetailView.hidden = false;
    renderListDetail(active);
  } else {
    state.activeListId = null;
    els.listDetailView.hidden = true;
    els.listsOverview.hidden = false;
    renderListsOverview();
  }
}

function renderListsOverview() {
  const lists = state.kanjiLists;
  els.listsEmpty.hidden = lists.length > 0;
  els.listsGrid.hidden = lists.length === 0;

  if (lists.length === 0) {
    els.listsGrid.innerHTML = '';
    return;
  }

  els.listsGrid.innerHTML = lists
    .map((list) => {
      const countLabel = `${list.chars.length} kanji`;
      const previewChars = list.chars.slice(0, 7);
      const overflow = list.chars.length - previewChars.length;
      const previewHtml = previewChars.length
        ? previewChars
            .map((ch) => `<span class="list-preview-glyph" lang="ja">${escapeHtml(ch)}</span>`)
            .join('') +
          (overflow > 0 ? `<span class="list-preview-more">+${overflow}</span>` : '')
        : '<span class="list-preview-empty">Empty list — tap to add kanji</span>';

      const confirming = pendingDeleteListId === list.id;

      return `<div class="list-card" role="listitem" tabindex="0" data-open-list="${escapeHtml(list.id)}">
        <div class="list-card-top">
          <div class="list-card-info">
            <h3 class="list-card-name">${escapeHtml(list.name)}</h3>
            <span class="list-card-meta">${countLabel}</span>
          </div>
          <button
            type="button"
            class="list-card-delete${confirming ? ' ctrl-danger' : ''}"
            data-delete-list="${escapeHtml(list.id)}"
            title="${confirming ? 'Click again to confirm deletion' : `Delete ${escapeHtml(list.name)}`}"
            aria-label="${confirming ? `Confirm delete ${escapeHtml(list.name)}` : `Delete ${escapeHtml(list.name)}`}"
          >
            ${
              confirming
                ? '<span style="font-size:10px;font-weight:700;">Sure?</span>'
                : `<svg viewBox="0 0 16 16" fill="none" aria-hidden="true">
                    <path d="M3 4.5h10M6.2 4.5V3.3a.8.8 0 0 1 .8-.8h2a.8.8 0 0 1 .8.8v1.2M4.5 4.5l.6 8.3a1 1 0 0 0 1 .9h3.8a1 1 0 0 0 1-.9l.6-8.3" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round"/>
                  </svg>`
            }
          </button>
        </div>
        <div class="list-card-preview">${previewHtml}</div>
      </div>`;
    })
    .join('');
}

function showCreateListForm(show) {
  if (!els.listCreateForm) return;
  els.listCreateForm.hidden = !show;
  if (show) {
    els.listCreateInput.value = '';
    els.listCreateInput.focus();
  }
}

function setListEditMode(editing) {
  state.listEditMode = Boolean(editing);
  if (els.listKanjiGrid) {
    els.listKanjiGrid.classList.toggle('is-editing', state.listEditMode);
  }
  if (els.btnListEdit) {
    els.btnListEdit.textContent = state.listEditMode ? 'Done' : 'Edit';
    els.btnListEdit.classList.toggle('is-active', state.listEditMode);
    els.btnListEdit.setAttribute('aria-pressed', String(state.listEditMode));
  }
}

async function openListDetail(listId) {
  clearPendingDelete();
  state.activeListId = listId;
  setListSettingsOpen(false);
  setListEditMode(false);
  if (els.listAddInput) els.listAddInput.value = '';
  if (els.listAddClear) els.listAddClear.hidden = true;
  if (els.listAddResults) {
    els.listAddResults.hidden = true;
    els.listAddResults.innerHTML = '';
  }

  const list = getActiveList();
  // Auto-open Type/Paste only when starting a brand-new empty list; keep compact for populated lists
  setListAddTypeOpen(Boolean(list && list.chars.length === 0));

  renderListsSection();
  updateNavButtons();

  // Load remaining kanji chunks in background so every kanji in the list shows full meaning/grade
  if (list && list.chars.some((ch) => !state.kanjiMap.has(ch))) {
    await ensureAllChunksLoaded().catch(() => {});
    const refreshed = getActiveList();
    if (refreshed && refreshed.id === listId) {
      renderListDetail(refreshed);
    }
  }
}

function closeListDetail() {
  clearPendingDelete();
  setListSettingsOpen(false);
  setListEditMode(false);
  setListAddTypeOpen(false);
  state.activeListId = null;
  renderListsSection();
  updateNavButtons();
}

function createListTileElement(char) {
  const item = state.kanjiMap.get(char);
  const tile = document.createElement('div');
  tile.className = 'kanji-tile list-kanji-tile';
  const isLearned = state.learnedKanji.has(char);
  const isBookmarked = state.bookmarkedKanji.has(char);
  if (isLearned) tile.classList.add('is-learned');
  if (isBookmarked) tile.classList.add('is-bookmarked');
  if (state.selectedChar === char) {
    tile.classList.add('is-selected');
    tile.setAttribute('aria-current', 'true');
  }
  tile.dataset.kanji = char;
  tile.setAttribute('role', 'listitem');
  tile.setAttribute('tabindex', '0');

  const meaning = item?.m?.[0] || '';
  const gradeLabel = item ? formatGradeShort(item.g) : '';
  const strokes = item?.s ?? '';
  if (item) {
    const statusSuffix = `${isLearned ? ', learned' : ''}${isBookmarked ? ', bookmarked' : ''}`;
    tile.setAttribute('aria-label', `${char}, ${meaning}, ${strokes} strokes${statusSuffix}`);
  }

  tile.innerHTML = `
    ${isBookmarked ? TILE_BOOKMARK_ICON_HTML : ''}
    <span class="tile-meta-top">
      <span class="tile-grade">${gradeLabel}</span>
      <span class="tile-strokes">${strokes}</span>
    </span>
    <button
      type="button"
      class="list-tile-remove"
      data-remove-from-list="${escapeHtml(char)}"
      title="Remove ${escapeHtml(char)} from list"
      aria-label="Remove ${escapeHtml(char)} from list"
    >&times;</button>
    <span class="tile-glyph" lang="ja">${escapeHtml(char)}</span>
    <span class="tile-meaning">${escapeHtml(meaning || 'Tap to inspect')}</span>
  `;
  return tile;
}

function renderListDetail(list) {
  if (!list) return;
  els.listDetailTitle.textContent = list.name;
  els.listDetailCount.textContent = `${list.chars.length} kanji`;

  const hasKanji = list.chars.length > 0;
  if (!hasKanji && state.listEditMode) {
    setListEditMode(false);
  }
  if (els.btnListEdit) {
    els.btnListEdit.hidden = !hasKanji;
  }

  els.listDetailEmpty.hidden = hasKanji;
  els.listKanjiGrid.hidden = !hasKanji;
  els.listKanjiGrid.classList.toggle('is-editing', state.listEditMode);
  els.listKanjiGrid.innerHTML = '';

  if (hasKanji) {
    const frag = document.createDocumentFragment();
    for (const ch of list.chars) {
      frag.appendChild(createListTileElement(ch));
    }
    els.listKanjiGrid.appendChild(frag);
  }

  // Re-render quick add results if user currently has a query open so "+ Add" / "✓ In list" stays live
  if (els.listAddInput && els.listAddInput.value.trim()) {
    renderListAddResults(els.listAddInput.value);
  }

  syncListSettingsLearnedRow(list);
}

function renderListAddResults(rawQuery) {
  const list = getActiveList();
  const qRaw = String(rawQuery || '').trim();
  if (!list || !qRaw) {
    els.listAddResults.hidden = true;
    els.listAddResults.innerHTML = '';
    return;
  }

  const inListSet = new Set(list.chars);
  const hanChars = Array.from(new Set((qRaw.match(/\p{Script=Han}/gu) || []).filter(
    (ch) => state.allCharsSet.has(ch) || state.kanjiMap.has(ch)
  )));

  let matches = [];
  if (hanChars.length > 0) {
    matches = hanChars.map((ch) => state.kanjiMap.get(ch) || { k: ch, m: [] });
  } else {
    const q = qRaw.toLowerCase();
    const qHira = katakanaToHiragana(q);
    matches = state.allKanji
      .filter((item) => {
        const hay = getSearchText(item);
        return hay.includes(q) || hay.includes(qHira);
      })
      .slice(0, 24);
  }

  els.listAddResults.hidden = false;

  if (matches.length === 0) {
    els.listAddResults.innerHTML = `<div class="list-add-empty">${
      state.isLoadingAll ? 'Searching all 2,136 kanji…' : 'No matching Jōyō kanji found.'
    }</div>`;
    return;
  }

  const unaddedFromBulk = hanChars.filter((ch) => !inListSet.has(ch));
  const bulkHtml =
    hanChars.length > 1
      ? `<div class="list-add-bulk-row">
          <span class="list-add-bulk-label">Found ${hanChars.length} Jōyō kanji in pasted text</span>
          ${
            unaddedFromBulk.length > 0
              ? `<button type="button" class="ctrl-btn ctrl-primary scan-apply-btn" data-bulk-add-chars="${escapeHtml(unaddedFromBulk.join(''))}">Add all (${unaddedFromBulk.length})</button>`
              : '<span class="scan-save-feedback">All already in list</span>'
          }
        </div>`
      : '';

  const chipsHtml = matches
    .map((item) => {
      const ch = item.k;
      const added = inListSet.has(ch);
      const meaning = item.m?.[0] || '';
      return `<button
        type="button"
        class="list-add-chip${added ? ' is-in-list' : ''}"
        data-toggle-list-char="${escapeHtml(ch)}"
      >
        <span class="list-add-chip-glyph" lang="ja">${escapeHtml(ch)}</span>
        <span class="list-add-chip-info">
          <span class="list-add-chip-meaning">${escapeHtml(meaning || 'Kanji')}</span>
          <span class="list-add-chip-action">${added ? '✓ Added' : '+ Add'}</span>
        </span>
      </button>`;
    })
    .join('');

  els.listAddResults.innerHTML = `${bulkHtml}<div class="list-add-chips">${chipsHtml}</div>`;
}

function handleDeleteListClick(listId, triggerBtn) {
  if (pendingDeleteListId === listId) {
    clearPendingDelete();
    const target = state.kanjiLists.find((l) => l.id === listId);
    const prevListsSnapshot = state.kanjiLists.map((l) => ({ ...l, chars: [...l.chars] }));
    const wasActive = state.activeListId === listId;
    state.kanjiLists = deleteKanjiList(state.kanjiLists, listId);
    if (wasActive) {
      state.activeListId = null;
      setListSettingsOpen(false);
    }
    persistLists();
    renderListsSection();
    updateNavButtons();
    if (target) {
      showActionToast(`Deleted list "${target.name}"`, () => {
        state.kanjiLists = prevListsSnapshot;
        if (wasActive) state.activeListId = listId;
        persistLists();
        renderListsSection();
        updateNavButtons();
        showActionToast('Restored deleted list');
      });
    }
    return;
  }

  clearPendingDelete();
  pendingDeleteListId = listId;
  if (triggerBtn && triggerBtn === els.btnListDelete) {
    els.btnListDelete.textContent = 'Confirm delete';
    els.btnListDelete.setAttribute('data-confirming', 'true');
  } else {
    renderListsOverview();
  }

  pendingDeleteTimer = setTimeout(() => {
    clearPendingDelete();
    if (state.activeSection === 'lists' && !state.activeListId) {
      renderListsOverview();
    }
  }, 4000);
}

/* Inspector Save-to-List Popover */
function syncStatusFilterPills() {
  const bookmarkCount = state.bookmarkedKanji.size;
  const learnedCount = state.learnedKanji.size;

  if (els.btnFilterBookmarked) {
    els.btnFilterBookmarked.classList.toggle('is-active', state.filterBookmarked);
    els.btnFilterBookmarked.setAttribute('aria-pressed', String(state.filterBookmarked));
  }
  if (els.filterBookmarkedBadge) {
    els.filterBookmarkedBadge.hidden = bookmarkCount === 0;
    els.filterBookmarkedBadge.textContent = String(bookmarkCount);
  }

  const learnedMode = state.filterLearned; // 'all' | 'learned' | 'unlearned'
  const isUnlearned = learnedMode === 'unlearned';
  if (els.btnFilterLearned) {
    els.btnFilterLearned.dataset.learnedFilter = learnedMode;
    els.btnFilterLearned.classList.toggle('is-active', learnedMode !== 'all');
    els.btnFilterLearned.setAttribute('aria-pressed', String(learnedMode !== 'all'));
    els.btnFilterLearned.title = learnedMode === 'learned'
      ? 'Showing learned kanji (click for not learned)'
      : isUnlearned
        ? 'Showing not learned kanji (click to clear filter)'
        : 'Filter by learned status: All → Learned → Not learned';
    els.btnFilterLearned.setAttribute(
      'aria-label',
      learnedMode === 'learned'
        ? 'Learned filter: showing learned kanji'
        : isUnlearned
          ? 'Learned filter: showing not learned kanji'
          : 'Filter by learned status'
    );
  }
  if (els.iconLearnedCheck) {
    els.iconLearnedCheck.toggleAttribute('hidden', isUnlearned);
  }
  if (els.iconLearnedUnlearned) {
    els.iconLearnedUnlearned.toggleAttribute('hidden', !isUnlearned);
  }
  if (els.filterLearnedText) {
    els.filterLearnedText.textContent = isUnlearned ? 'Not learned' : 'Learned';
  }
  if (els.filterLearnedBadge) {
    els.filterLearnedBadge.hidden = isUnlearned || learnedCount === 0;
    els.filterLearnedBadge.textContent = String(learnedCount);
  }
}

function syncInspectorStatusButtons() {
  const char = state.selectedChar;
  const isLearned = Boolean(char && state.learnedKanji.has(char));
  const isBookmarked = Boolean(char && state.bookmarkedKanji.has(char));

  if (els.btnInspectorLearned) {
    els.btnInspectorLearned.classList.toggle('is-active', isLearned);
    els.btnInspectorLearned.setAttribute('aria-pressed', String(isLearned));
  }
  if (els.inspectorLearnedLabel) {
    els.inspectorLearnedLabel.textContent = isLearned ? 'Learned' : 'Mark Learned';
  }

  if (els.btnInspectorBookmark) {
    els.btnInspectorBookmark.classList.toggle('is-active', isBookmarked);
    els.btnInspectorBookmark.setAttribute('aria-pressed', String(isBookmarked));
  }
  if (els.inspectorBookmarkLabel) {
    els.inspectorBookmarkLabel.textContent = isBookmarked ? 'Bookmarked' : 'Bookmark';
  }
}

function syncTilesForChar(char) {
  if (!char) return;
  const isLearned = state.learnedKanji.has(char);
  const isBookmarked = state.bookmarkedKanji.has(char);
  const item = state.kanjiMap.get(char);
  const statusSuffix = `${isLearned ? ', learned' : ''}${isBookmarked ? ', bookmarked' : ''}`;

  document.querySelectorAll(`.kanji-tile[data-kanji="${CSS.escape(char)}"]`).forEach((tile) => {
    tile.classList.toggle('is-learned', isLearned);
    tile.classList.toggle('is-bookmarked', isBookmarked);
    const existingIcon = tile.querySelector('.tile-bookmark-icon');
    if (isBookmarked && !existingIcon) {
      tile.insertAdjacentHTML('afterbegin', TILE_BOOKMARK_ICON_HTML);
    } else if (!isBookmarked && existingIcon) {
      existingIcon.remove();
    }
    if (item) {
      const primaryMeaning = item.m?.[0] || '';
      tile.setAttribute('aria-label', `${char}, ${primaryMeaning}, ${item.s} strokes${statusSuffix}`);
    }
  });
}

function toggleKanjiLearned(char) {
  if (!char) return;
  if (state.learnedKanji.has(char)) {
    state.learnedKanji.delete(char);
  } else {
    state.learnedKanji.add(char);
  }
  saveLearnedKanji(state.learnedKanji);
  syncInspectorStatusButtons();
  syncStatusFilterPills();
  syncTilesForChar(char);
  syncSettingsProgressSummary();
  syncListSettingsLearnedRow(getActiveList());
  if (state.batchMode) syncBatchBar();
  if (els.gradeBatchDialog?.open) renderGradeBatchDialog();
  if (state.filterLearned !== 'all') {
    applyFiltersAndSort({ preserveScroll: true });
  }
}

function toggleKanjiBookmarked(char) {
  if (!char) return;
  if (state.bookmarkedKanji.has(char)) {
    state.bookmarkedKanji.delete(char);
  } else {
    state.bookmarkedKanji.add(char);
  }
  saveBookmarkedKanji(state.bookmarkedKanji);
  syncInspectorStatusButtons();
  syncStatusFilterPills();
  syncTilesForChar(char);
  if (state.batchMode) syncBatchBar();
  if (state.filterBookmarked) {
    applyFiltersAndSort({ preserveScroll: true });
  }
}

/* ==========================================================================
   Quick-Mark Batch Mode, Mark by Grade, List Batch-Learned & Undo Toast
   ========================================================================== */

function buildGradeCharsMap() {
  const map = new Map();
  for (const def of GRADE_BATCH_DEFINITIONS) {
    map.set(def.grade, []);
  }
  if (!state.allCharsList.length || !state.chunksManifest.length) {
    state.gradeCharsMap = map;
    return;
  }
  for (const chunk of state.chunksManifest) {
    const key = String(chunk.grade);
    if (!map.has(key)) map.set(key, []);
    const slice = state.allCharsList.slice(chunk.offset, chunk.offset + chunk.count);
    map.get(key).push(...slice);
  }
  state.gradeCharsMap = map;
}

function getKyoikuChars() {
  const out = [];
  for (const g of ['1', '2', '3', '4', '5', '6']) {
    const list = state.gradeCharsMap.get(g);
    if (list) out.push(...list);
  }
  return out;
}

function hideActionToast() {
  if (state.toastTimer) {
    clearTimeout(state.toastTimer);
    state.toastTimer = null;
  }
  state.toastUndoFn = null;
  if (els.actionToast) {
    els.actionToast.hidden = true;
  }
  if (els.gradeBatchFeedback) {
    els.gradeBatchFeedback.hidden = true;
  }
}

function showActionToast(message, undoFn = null) {
  if (!els.actionToast || !els.actionToastText) return;
  if (state.toastTimer) {
    clearTimeout(state.toastTimer);
    state.toastTimer = null;
  }
  state.toastUndoFn = typeof undoFn === 'function' ? undoFn : null;
  els.actionToastText.textContent = message;
  if (els.btnActionToastUndo) {
    els.btnActionToastUndo.hidden = !state.toastUndoFn;
  }
  if (els.gradeBatchDialog?.open && els.gradeBatchFeedback && els.gradeBatchFeedbackText) {
    els.gradeBatchFeedbackText.textContent = message;
    if (els.btnGradeBatchUndo) {
      els.btnGradeBatchUndo.hidden = !state.toastUndoFn;
    }
    els.gradeBatchFeedback.hidden = false;
    els.actionToast.hidden = true;
  } else {
    if (els.gradeBatchFeedback) els.gradeBatchFeedback.hidden = true;
    els.actionToast.hidden = false;
  }
  state.toastTimer = setTimeout(() => {
    hideActionToast();
  }, 6000);
}

function syncSettingsProgressSummary() {
  if (!els.settingsProgressSummary) return;
  const total = state.meta?.count || state.allCharsList.length || 2136;
  const learned = state.learnedKanji.size;
  els.settingsProgressSummary.textContent = `${learned.toLocaleString()} / ${total.toLocaleString()} Jōyō kanji learned`;
}

function syncListSettingsLearnedRow(list) {
  if (!els.listSettingsLearned) return;
  if (!list || !list.chars.length) {
    els.listSettingsLearned.hidden = true;
    return;
  }
  els.listSettingsLearned.hidden = false;
  const total = list.chars.length;
  let learnedInList = 0;
  for (const ch of list.chars) {
    if (state.learnedKanji.has(ch)) learnedInList++;
  }
  if (els.listSettingsLearnedMeta) {
    els.listSettingsLearnedMeta.textContent =
      learnedInList === total
        ? `All ${total} kanji learned`
        : `${learnedInList} of ${total} kanji learned`;
  }
  if (els.btnListMarkLearned) {
    els.btnListMarkLearned.hidden = learnedInList === total;
  }
  if (els.btnListUnmarkLearned) {
    els.btnListUnmarkLearned.hidden = learnedInList === 0;
  }
}

function syncAllVisibleTilesStatus() {
  document.querySelectorAll('.kanji-tile[data-kanji]').forEach((tile) => {
    const char = tile.dataset.kanji;
    if (!char) return;
    const isLearned = state.learnedKanji.has(char);
    const isBookmarked = state.bookmarkedKanji.has(char);
    tile.classList.toggle('is-learned', isLearned);
    tile.classList.toggle('is-bookmarked', isBookmarked);
    const existingIcon = tile.querySelector('.tile-bookmark-icon');
    if (isBookmarked && !existingIcon) {
      tile.insertAdjacentHTML('afterbegin', TILE_BOOKMARK_ICON_HTML);
    } else if (!isBookmarked && existingIcon) {
      existingIcon.remove();
    }
    const item = state.kanjiMap.get(char);
    if (item) {
      const primaryMeaning = item.m?.[0] || '';
      const statusSuffix = `${isLearned ? ', learned' : ''}${isBookmarked ? ', bookmarked' : ''}`;
      tile.setAttribute('aria-label', `${char}, ${primaryMeaning}, ${item.s} strokes${statusSuffix}`);
    }
  });

  syncInspectorStatusButtons();
  syncStatusFilterPills();
  syncSettingsProgressSummary();
  syncListSettingsLearnedRow(getActiveList());
  if (state.batchMode) syncBatchBar();
  if (els.gradeBatchDialog?.open) renderGradeBatchDialog();
}

function batchSetLearned(chars, markAsLearned, { toastLabel = '' } = {}) {
  const uniqueChars = Array.from(new Set(chars)).filter(Boolean);
  if (!uniqueChars.length) return 0;

  const prevSnapshot = new Set(state.learnedKanji);
  let changed = 0;
  for (const ch of uniqueChars) {
    if (markAsLearned) {
      if (!state.learnedKanji.has(ch)) {
        state.learnedKanji.add(ch);
        changed++;
      }
    } else if (state.learnedKanji.has(ch)) {
      state.learnedKanji.delete(ch);
      changed++;
    }
  }

  if (changed === 0) return 0;

  saveLearnedKanji(state.learnedKanji);
  syncAllVisibleTilesStatus();
  if (state.filterLearned !== 'all') {
    applyFiltersAndSort({ preserveScroll: true });
  }

  const label =
    toastLabel ||
    (markAsLearned
      ? `Marked ${changed.toLocaleString()} kanji as learned`
      : `Unmarked ${changed.toLocaleString()} kanji`);

  showActionToast(label, () => {
    state.learnedKanji = new Set(prevSnapshot);
    saveLearnedKanji(state.learnedKanji);
    syncAllVisibleTilesStatus();
    if (state.filterLearned !== 'all') {
      applyFiltersAndSort({ preserveScroll: true });
    }
    showActionToast('Undid last action');
  });

  return changed;
}

function batchSetBookmarked(chars, markAsBookmarked, { toastLabel = '' } = {}) {
  const uniqueChars = Array.from(new Set(chars)).filter(Boolean);
  if (!uniqueChars.length) return 0;

  const prevSnapshot = new Set(state.bookmarkedKanji);
  let changed = 0;
  for (const ch of uniqueChars) {
    if (markAsBookmarked) {
      if (!state.bookmarkedKanji.has(ch)) {
        state.bookmarkedKanji.add(ch);
        changed++;
      }
    } else if (state.bookmarkedKanji.has(ch)) {
      state.bookmarkedKanji.delete(ch);
      changed++;
    }
  }

  if (changed === 0) return 0;

  saveBookmarkedKanji(state.bookmarkedKanji);
  syncAllVisibleTilesStatus();
  if (state.filterBookmarked) {
    applyFiltersAndSort({ preserveScroll: true });
  }

  const label =
    toastLabel ||
    (markAsBookmarked
      ? `Saved ${changed.toLocaleString()} kanji`
      : `Removed ${changed.toLocaleString()} from saved`);

  showActionToast(label, () => {
    state.bookmarkedKanji = new Set(prevSnapshot);
    saveBookmarkedKanji(state.bookmarkedKanji);
    syncAllVisibleTilesStatus();
    if (state.filterBookmarked) {
      applyFiltersAndSort({ preserveScroll: true });
    }
    showActionToast('Undid last action');
  });

  return changed;
}

function syncBatchTileStates() {
  if (!els.grid) return;
  els.grid.querySelectorAll('.kanji-tile').forEach((tile) => {
    const picked = state.batchMode && state.batchSelected.has(tile.dataset.kanji);
    tile.classList.toggle('is-batch-picked', picked);
    if (state.batchMode) {
      tile.setAttribute('aria-pressed', String(picked));
    } else {
      tile.removeAttribute('aria-pressed');
    }
  });
}

function setBatchListPopoverOpen(open) {
  const show = Boolean(open) && state.batchMode && state.batchSelected.size > 0;
  state.batchListPopoverOpen = show;
  if (els.batchListPopover) {
    els.batchListPopover.hidden = !show;
  }
  if (els.btnBatchAddList) {
    els.btnBatchAddList.classList.toggle('is-active', show);
    els.btnBatchAddList.setAttribute('aria-expanded', String(show));
  }
  if (show) {
    hideActionToast();
    renderBatchListsPopover();
  }
}

function renderBatchListsPopover() {
  if (!els.batchListsItems) return;
  if (!state.kanjiLists.length) {
    els.batchListsItems.innerHTML =
      '<p class="popover-empty">No lists yet. Create one below to save these kanji.</p>';
    return;
  }
  const picked = Array.from(state.batchSelected);
  els.batchListsItems.innerHTML = state.kanjiLists
    .map((list) => {
      const existingSet = new Set(list.chars);
      const alreadyCount = picked.reduce((acc, ch) => acc + (existingSet.has(ch) ? 1 : 0), 0);
      const allIn = picked.length > 0 && alreadyCount === picked.length;
      return `<button type="button" class="popover-list-item${allIn ? ' is-checked' : ''}" data-batch-add-to-list="${escapeHtml(list.id)}">
        <span class="popover-list-left">
          <span class="popover-check" aria-hidden="true">${allIn ? '✓' : ''}</span>
          <span class="popover-list-name">${escapeHtml(list.name)}</span>
        </span>
        <span class="popover-list-count">${list.chars.length}</span>
      </button>`;
    })
    .join('');
}

function updateBatchBarHeight() {
  if (!els.batchBar || els.batchBar.hidden) return;
  const inner = els.batchBar.querySelector('.batch-bar-inner');
  const h = inner ? Math.ceil(inner.getBoundingClientRect().height) : Math.ceil(els.batchBar.getBoundingClientRect().height);
  if (h > 0) {
    const padBottom = parseFloat(getComputedStyle(els.batchBar).paddingBottom) || 12;
    document.documentElement.style.setProperty('--batch-bar-h', `${h + Math.ceil(padBottom)}px`);
  }
}

function addBatchSelectionToList(listId) {
  const chars = Array.from(state.batchSelected);
  if (!chars.length) return;
  const target = state.kanjiLists.find((l) => l.id === listId);
  if (!target) return;

  const prevListsSnapshot = state.kanjiLists.map((l) => ({ ...l, chars: [...l.chars] }));
  const { lists, addedCount } = addKanjiToList(state.kanjiLists, listId, chars);
  if (addedCount === 0) {
    setBatchListPopoverOpen(false);
    showActionToast(`All selected kanji are already in "${target.name}"`);
    return;
  }

  state.kanjiLists = lists;
  persistLists();
  setBatchListPopoverOpen(false);
  state.batchSelected.clear();
  state.batchLastPickedChar = null;
  syncBatchTileStates();
  syncBatchBar();

  showActionToast(`Added ${addedCount.toLocaleString()} kanji to "${target.name}"`, () => {
    state.kanjiLists = prevListsSnapshot;
    persistLists();
    if (state.activeSection === 'lists') renderListsSection();
    showActionToast('Undid last action');
  });
}

function hasOnlyGradeFilter() {
  return (
    !state.searchQuery.trim() &&
    state.selectedComponents.length === 0 &&
    state.scannedKanji.length === 0 &&
    !state.filterBookmarked &&
    state.filterLearned === 'all'
  );
}

function getCurrentScopeTotalCount() {
  if (hasOnlyGradeFilter()) {
    if (state.gradeFilter === 'all') {
      return state.allCharsList.length || state.filtered.length;
    }
    return state.gradeCharsMap.get(state.gradeFilter)?.length || state.filtered.length;
  }
  return state.filtered.length;
}

function isAllCurrentScopeSelected() {
  if (state.batchSelected.size === 0) return false;
  if (hasOnlyGradeFilter()) {
    const scopeChars =
      state.gradeFilter === 'all'
        ? state.allCharsList
        : state.gradeCharsMap.get(state.gradeFilter) || [];
    return scopeChars.length > 0 && scopeChars.every((ch) => state.batchSelected.has(ch));
  }
  return state.filtered.length > 0 && state.filtered.every((item) => state.batchSelected.has(item.k));
}

function syncBatchBar() {
  if (!els.batchBar) return;
  const count = state.batchSelected.size;
  if (els.batchCount) {
    els.batchCount.textContent = count === 0 ? 'Tap to select' : `${count.toLocaleString()} selected`;
  }

  let learnedSelected = 0;
  let unlearnedSelected = 0;
  let bookmarkedSelected = 0;
  for (const ch of state.batchSelected) {
    if (state.learnedKanji.has(ch)) learnedSelected++;
    else unlearnedSelected++;
    if (state.bookmarkedKanji.has(ch)) bookmarkedSelected++;
  }

  if (els.btnBatchMarkLearned) {
    els.btnBatchMarkLearned.disabled = count === 0 || unlearnedSelected === 0;
  }
  if (els.btnBatchUnmarkLearned) {
    els.btnBatchUnmarkLearned.disabled = count === 0 || learnedSelected === 0;
  }
  const allBookmarked = count > 0 && bookmarkedSelected === count;
  if (els.btnBatchBookmark) {
    els.btnBatchBookmark.disabled = count === 0;
    els.btnBatchBookmark.classList.toggle('is-active', allBookmarked);
  }
  if (els.batchBookmarkLabel) {
    els.batchBookmarkLabel.textContent = allBookmarked ? 'Unsave' : 'Save';
  }
  if (els.btnBatchAddList) {
    els.btnBatchAddList.disabled = count === 0;
  }
  if (count === 0 && state.batchListPopoverOpen) {
    setBatchListPopoverOpen(false);
  } else if (state.batchListPopoverOpen) {
    renderBatchListsPopover();
  }

  if (els.btnBatchSelectAll) {
    if (state.batchSelectingAll) {
      els.btnBatchSelectAll.textContent = 'Loading…';
      els.btnBatchSelectAll.disabled = true;
    } else {
      const scopeCount = getCurrentScopeTotalCount();
      const allPicked = isAllCurrentScopeSelected();
      els.btnBatchSelectAll.disabled = scopeCount === 0;
      els.btnBatchSelectAll.textContent = allPicked ? 'Clear' : 'Select all';
      els.btnBatchSelectAll.title = allPicked
        ? 'Clear selection'
        : `Select all ${scopeCount.toLocaleString()} kanji in current view`;
    }
  }

  requestAnimationFrame(updateBatchBarHeight);
}

function setBatchMode(enabled) {
  const active = Boolean(enabled);
  state.batchMode = active;
  if (!active) {
    setBatchListPopoverOpen(false);
    state.batchSelected.clear();
    state.batchLastPickedChar = null;
  } else {
    closeComponentPicker();
    if (state.selectedChar) {
      closeInspector();
    }
  }

  document.body.classList.toggle('is-batch-mode', active);
  els.grid?.classList.toggle('is-batch-mode', active);
  if (els.batchBar) {
    els.batchBar.hidden = !active;
  }
  if (els.btnBatchSelect) {
    els.btnBatchSelect.classList.toggle('is-active', active);
    els.btnBatchSelect.setAttribute('aria-pressed', String(active));
  }
  if (els.batchSelectBtnText) {
    els.batchSelectBtnText.textContent = active ? 'Done' : 'Select';
  }

  syncBatchTileStates();
  syncBatchBar();
}

function toggleBatchPick(char, { shiftKey = false } = {}) {
  if (!char || !state.batchMode) return;
  const shouldPick = !state.batchSelected.has(char);

  if (shiftKey && state.batchLastPickedChar && state.batchLastPickedChar !== char) {
    const startIdx = state.filtered.findIndex((item) => item.k === state.batchLastPickedChar);
    const endIdx = state.filtered.findIndex((item) => item.k === char);
    if (startIdx !== -1 && endIdx !== -1) {
      const lo = Math.min(startIdx, endIdx);
      const hi = Math.max(startIdx, endIdx);
      for (let i = lo; i <= hi; i++) {
        const k = state.filtered[i].k;
        if (shouldPick) state.batchSelected.add(k);
        else state.batchSelected.delete(k);
      }
      state.batchLastPickedChar = char;
      syncBatchTileStates();
      syncBatchBar();
      return;
    }
  }

  if (shouldPick) {
    state.batchSelected.add(char);
  } else {
    state.batchSelected.delete(char);
  }
  state.batchLastPickedChar = char;

  const tile = els.grid?.querySelector(`.kanji-tile[data-kanji="${CSS.escape(char)}"]`);
  if (tile) {
    tile.classList.toggle('is-batch-picked', shouldPick);
    tile.setAttribute('aria-pressed', String(shouldPick));
  }
  syncBatchBar();
}

async function selectAllVisibleBatch() {
  if (!state.batchMode || state.batchSelectingAll) return;

  if (isAllCurrentScopeSelected()) {
    state.batchSelected.clear();
    state.batchLastPickedChar = null;
    syncBatchTileStates();
    syncBatchBar();
    return;
  }

  if (hasOnlyGradeFilter()) {
    const scopeChars =
      state.gradeFilter === 'all'
        ? state.allCharsList
        : state.gradeCharsMap.get(state.gradeFilter) || [];
    for (const ch of scopeChars) {
      state.batchSelected.add(ch);
    }
    syncBatchTileStates();
    syncBatchBar();
    return;
  }

  // Ensure all chunks for the active view are loaded before selecting all matches
  const unloaded = getUnloadedChunksForCurrentView();
  if (unloaded.length > 0) {
    state.batchSelectingAll = true;
    syncBatchBar();
    try {
      if (state.gradeFilter === 'all') {
        await ensureAllChunksLoaded();
      } else {
        await ensureGradeLoaded(state.gradeFilter);
      }
      applyFiltersAndSort({ preserveScroll: true });
    } finally {
      state.batchSelectingAll = false;
    }
  }

  for (const item of state.filtered) {
    state.batchSelected.add(item.k);
  }
  syncBatchTileStates();
  syncBatchBar();
}

function renderGradeBatchDialog() {
  if (!els.gradeBatchList) return;
  const totalJoyo = state.meta?.count || state.allCharsList.length || 2136;
  const learnedTotal = state.learnedKanji.size;
  const pct = totalJoyo > 0 ? Math.round((learnedTotal / totalJoyo) * 100) : 0;

  if (els.gradeBatchTotalLabel) {
    els.gradeBatchTotalLabel.textContent = `${learnedTotal.toLocaleString()} / ${totalJoyo.toLocaleString()} learned`;
  }
  if (els.gradeBatchPctLabel) {
    els.gradeBatchPctLabel.textContent = `${pct}%`;
  }
  if (els.gradeBatchTotalFill) {
    els.gradeBatchTotalFill.style.width = `${pct}%`;
  }

  const kyoikuChars = getKyoikuChars();
  const kyoikuLearned = kyoikuChars.reduce((acc, ch) => acc + (state.learnedKanji.has(ch) ? 1 : 0), 0);
  const kyoikuComplete = kyoikuChars.length > 0 && kyoikuLearned === kyoikuChars.length;
  if (els.btnGradeBatchKyoiku) {
    els.btnGradeBatchKyoiku.textContent = kyoikuComplete
      ? 'Grades 1–6 ✓'
      : `Mark Grades 1–6 (${(kyoikuChars.length - kyoikuLearned).toLocaleString()})`;
    els.btnGradeBatchKyoiku.classList.toggle('ctrl-matcha', !kyoikuComplete);
    els.btnGradeBatchKyoiku.classList.toggle('ctrl-standalone', kyoikuComplete);
  }

  els.gradeBatchList.innerHTML = GRADE_BATCH_DEFINITIONS.map((def) => {
    const chars = state.gradeCharsMap.get(def.grade) || [];
    const total = chars.length;
    let learned = 0;
    for (const ch of chars) {
      if (state.learnedKanji.has(ch)) learned++;
    }
    const complete = total > 0 && learned === total;
    const rowPct = total > 0 ? Math.round((learned / total) * 100) : 0;
    const btnText = complete
      ? 'Learned ✓'
      : learned > 0
        ? `Mark +${(total - learned).toLocaleString()}`
        : 'Mark all';

    return `<div class="grade-batch-row${complete ? ' is-complete' : ''}" role="listitem">
      <div class="grade-batch-row-info">
        <div class="grade-batch-row-head">
          <span class="grade-batch-row-name">${escapeHtml(def.label)}</span>
          <span class="grade-batch-row-count">${learned.toLocaleString()} / ${total.toLocaleString()}</span>
        </div>
        <div class="grade-progress-track" aria-hidden="true">
          <div class="grade-progress-fill" style="width: ${rowPct}%"></div>
        </div>
      </div>
      <button
        type="button"
        class="grade-batch-toggle-btn${complete ? ' is-complete' : ''}"
        data-grade-batch-toggle="${escapeHtml(def.grade)}"
        aria-pressed="${complete ? 'true' : 'false'}"
        title="${complete ? `Unmark all ${def.label} kanji` : `Mark all ${def.label} kanji as learned`}"
      >${escapeHtml(btnText)}</button>
    </div>`;
  }).join('');
}

function openGradeBatchDialog() {
  if (!els.gradeBatchDialog) return;
  renderGradeBatchDialog();
  if (typeof els.gradeBatchDialog.showModal === 'function' && !els.gradeBatchDialog.open) {
    els.gradeBatchDialog.showModal();
  }
}

function closeGradeBatchDialog() {
  if (els.gradeBatchDialog?.open) {
    els.gradeBatchDialog.close();
  }
}

function toggleGradeBatchLearned(gradeStr) {
  const def = GRADE_BATCH_DEFINITIONS.find((d) => d.grade === String(gradeStr));
  const chars = state.gradeCharsMap.get(String(gradeStr)) || [];
  if (!def || !chars.length) return;
  const allLearned = chars.every((ch) => state.learnedKanji.has(ch));
  const nextLearned = !allLearned;
  batchSetLearned(chars, nextLearned, {
    toastLabel: nextLearned
      ? `Marked ${def.label} (${chars.length.toLocaleString()} kanji) as learned`
      : `Unmarked ${def.label} (${chars.length.toLocaleString()} kanji)`,
  });
}

function toggleKyoikuBatchLearned() {
  const chars = getKyoikuChars();
  if (!chars.length) return;
  const allLearned = chars.every((ch) => state.learnedKanji.has(ch));
  const nextLearned = !allLearned;
  batchSetLearned(chars, nextLearned, {
    toastLabel: nextLearned
      ? `Marked Grades 1–6 (${chars.length.toLocaleString()} kanji) as learned`
      : `Unmarked Grades 1–6 (${chars.length.toLocaleString()} kanji)`,
  });
}

function syncInspectorListsButton() {
  if (!els.btnInspectorLists) return;
  const char = state.selectedChar;
  if (!char) {
    els.btnInspectorLists.classList.remove('is-saved');
    if (els.inspectorListsLabel) els.inspectorListsLabel.textContent = 'Add to List';
    if (els.inspectorListCount) els.inspectorListCount.hidden = true;
    return;
  }
  const containing = getListsContainingChar(state.kanjiLists, char);
  els.btnInspectorLists.classList.toggle('is-saved', containing.length > 0);
  if (els.inspectorListsLabel) {
    els.inspectorListsLabel.textContent = containing.length > 0 ? 'Lists' : 'Add to List';
  }
  if (els.inspectorListCount) {
    els.inspectorListCount.hidden = containing.length === 0;
    els.inspectorListCount.textContent = String(containing.length);
  }
}

function setInspectorListsOpen(open) {
  state.inspectorListsOpen = Boolean(open);
  if (els.inspectorListsPopover) {
    els.inspectorListsPopover.hidden = !state.inspectorListsOpen;
  }
  if (els.btnInspectorLists) {
    els.btnInspectorLists.setAttribute('aria-expanded', String(state.inspectorListsOpen));
  }
  if (state.inspectorListsOpen) {
    renderInspectorListsPopover();
  }
}

function renderInspectorListsPopover() {
  if (!els.inspectorListsItems) return;
  const char = state.selectedChar;
  if (!char) return;

  if (state.kanjiLists.length === 0) {
    els.inspectorListsItems.innerHTML =
      '<p class="popover-empty">No lists yet. Create one below to save this kanji.</p>';
    return;
  }

  els.inspectorListsItems.innerHTML = state.kanjiLists
    .map((list) => {
      const checked = list.chars.includes(char);
      return `<button
        type="button"
        class="popover-list-item${checked ? ' is-checked' : ''}"
        data-popover-toggle-list="${escapeHtml(list.id)}"
        aria-pressed="${String(checked)}"
      >
        <span class="popover-list-left">
          <span class="popover-check" aria-hidden="true">${checked ? '✓' : ''}</span>
          <span class="popover-list-name">${escapeHtml(list.name)}</span>
        </span>
        <span class="popover-list-count">${list.chars.length}</span>
      </button>`;
    })
    .join('');
}

/* ==========================================================================
   AI Settings Guide, Key Management & Gated LLM Feature Visibility
   ========================================================================== */

function setAiSettingsStatus(message, tone = '') {
  if (!els.aiSettingsStatus) return;
  els.aiSettingsStatus.textContent = message || '';
  els.aiSettingsStatus.hidden = !message;
  els.aiSettingsStatus.classList.toggle('is-ok', tone === 'ok');
  els.aiSettingsStatus.classList.toggle('is-error', tone === 'error');
}

function syncAiFeatureVisibility() {
  const configured = isAiConfigured(state.aiConfig);
  document.querySelectorAll('[data-ai-feature]').forEach((el) => {
    el.hidden = !configured;
  });
  document.querySelectorAll('[data-ai-unconfigured]').forEach((el) => {
    el.hidden = configured;
  });
  if (els.settingsAiDot) {
    els.settingsAiDot.hidden = !configured;
  }
  if (els.btnSettings) {
    els.btnSettings.classList.toggle('is-active', configured);
  }
  updateHeaderHeight();
}

function renderVendorGuide(providerId) {
  const spec = PROVIDERS[providerId] || PROVIDERS.gemini;
  const guide = spec.guide;
  if (!guide) return;

  if (els.aiGuideHeading) {
    els.aiGuideHeading.textContent = `How to get a ${spec.label} API key`;
  }
  if (els.aiGuideLink) {
    els.aiGuideLink.href = guide.url;
    els.aiGuideLink.textContent = `${guide.urlLabel} ↗`;
  }
  if (els.aiGuideSteps) {
    els.aiGuideSteps.innerHTML = guide.steps
      .map((step) => `<li>${escapeHtml(step)}</li>`)
      .join('');
  }
}

function getProviderCredKey(providerState) {
  return `${providerState.providerId}|${providerState.baseUrl}|${providerState.apiKey}|${providerState.customLocalNoKey ? '1' : '0'}`;
}

function cancelPendingModelFetch() {
  if (state.aiModelsFetchTimer) {
    clearTimeout(state.aiModelsFetchTimer);
    state.aiModelsFetchTimer = null;
  }
  if (state.aiModelsAbortController) {
    state.aiModelsAbortController.abort();
    state.aiModelsAbortController = null;
  }
  state.aiModelsLoading = false;
}

function scheduleAutoFetchAiModels({ immediate = false } = {}) {
  const ps = getActiveProviderState(state.aiConfig);
  if (!ps.hasAuth) {
    cancelPendingModelFetch();
    return;
  }
  const credKey = getProviderCredKey(ps);
  if (state.fetchedModelsKeyByProvider[ps.providerId] === credKey) {
    return;
  }
  if (state.aiModelsFetchTimer) {
    clearTimeout(state.aiModelsFetchTimer);
    state.aiModelsFetchTimer = null;
  }
  if (immediate) {
    handleFetchAiModels({ force: false });
    return;
  }
  state.aiModelsFetchTimer = setTimeout(() => {
    state.aiModelsFetchTimer = null;
    handleFetchAiModels({ force: false });
  }, 450);
}

function renderAiModelSelect(providerId) {
  if (!els.aiModelSelect) return;
  const ps = getActiveProviderState(state.aiConfig);
  const spec = ps.spec;
  const currentModel = ps.model;
  const credKey = getProviderCredKey(ps);

  // Locked until vendor + credentials are provided
  if (!ps.hasAuth) {
    if (els.aiModelStep) els.aiModelStep.classList.add('is-disabled');
    els.aiModelSelect.disabled = true;
    const lockedMsg = providerId === 'custom'
      ? 'Set Base URL and key above to load models…'
      : 'Enter API key above to load models…';
    els.aiModelSelect.innerHTML = `<option value="">${escapeHtml(lockedMsg)}</option>`;
    els.aiModelSelect.value = '';
    if (els.aiModelCustom) els.aiModelCustom.hidden = true;
    if (els.btnAiFetchModels) {
      els.btnAiFetchModels.disabled = true;
      els.btnAiFetchModels.textContent = 'Refresh models';
    }
    return;
  }

  if (els.aiModelStep) els.aiModelStep.classList.remove('is-disabled');

  if (state.aiModelsLoading) {
    els.aiModelSelect.disabled = true;
    els.aiModelSelect.innerHTML = `<option value="">Fetching models from ${escapeHtml(spec.label)}…</option>`;
    els.aiModelSelect.value = '';
    if (els.aiModelCustom) els.aiModelCustom.hidden = true;
    if (els.btnAiFetchModels) {
      els.btnAiFetchModels.disabled = true;
      els.btnAiFetchModels.textContent = 'Fetching…';
    }
    return;
  }

  const hasFetchedForCreds = state.fetchedModelsKeyByProvider[providerId] === credKey;
  const failedForCreds = state.failedModelsKeyByProvider[providerId] === credKey;
  const fetched = hasFetchedForCreds ? (state.fetchedModelsByProvider[providerId] || []) : [];

  if (els.btnAiFetchModels) {
    els.btnAiFetchModels.disabled = false;
    els.btnAiFetchModels.textContent = failedForCreds ? 'Retry fetch' : 'Refresh models';
  }

  const inList = fetched.includes(currentModel);
  const needsPlaceholder = !currentModel && !state.aiCustomModelMode;
  const optionsHtml = [
    ...(needsPlaceholder ? ['<option value="">Select a model…</option>'] : []),
    ...fetched.map(
      (id) => `<option value="${escapeHtml(id)}">${escapeHtml(id)}</option>`
    ),
    ...(currentModel && !inList && !state.aiCustomModelMode
      ? [`<option value="${escapeHtml(currentModel)}">${escapeHtml(currentModel)}</option>`]
      : []),
    `<option value="${CUSTOM_MODEL_OPTION}">Custom model ID…</option>`,
  ].join('');

  els.aiModelSelect.disabled = false;
  els.aiModelSelect.innerHTML = optionsHtml;

  if (state.aiCustomModelMode) {
    els.aiModelSelect.value = CUSTOM_MODEL_OPTION;
    if (els.aiModelCustom) {
      els.aiModelCustom.hidden = false;
      if (document.activeElement !== els.aiModelCustom) {
        els.aiModelCustom.value = currentModel;
      }
      els.aiModelCustom.placeholder = 'Enter exact model ID';
    }
  } else {
    els.aiModelSelect.value = currentModel || '';
    if (els.aiModelCustom) {
      els.aiModelCustom.hidden = true;
    }
  }
}

function syncAiSettingsUI() {
  const {
    providerId,
    spec,
    apiKey,
    model,
    baseUrl,
    customLocalNoKey,
    hasAuth,
    isReady,
    hasAnySavedKey,
  } = getActiveProviderState(state.aiConfig);

  // Sync vendor selector cards
  if (els.aiVendorGrid) {
    els.aiVendorGrid.querySelectorAll('.vendor-card').forEach((card) => {
      const selected = card.dataset.vendor === providerId;
      card.classList.toggle('is-selected', selected);
      card.setAttribute('aria-checked', String(selected));
    });
  }

  // Custom provider fields
  if (els.aiBaseUrlRow) {
    els.aiBaseUrlRow.hidden = providerId !== 'custom';
  }
  if (els.aiBaseUrl && document.activeElement !== els.aiBaseUrl) {
    els.aiBaseUrl.value = baseUrl;
  }
  if (els.aiCustomNoKey) {
    els.aiCustomNoKey.checked = customLocalNoKey;
  }

  // API key field
  if (els.aiApiKey && document.activeElement !== els.aiApiKey) {
    els.aiApiKey.value = apiKey;
  }
  if (els.aiApiKey) {
    els.aiApiKey.placeholder = spec.keyPlaceholder;
  }

  renderVendorGuide(providerId);
  renderAiModelSelect(providerId);

  // Status banner inside Settings
  if (els.aiStatusCard) {
    els.aiStatusCard.classList.toggle('is-ready', isReady);
  }
  if (els.aiSettingsDot) {
    els.aiSettingsDot.classList.toggle('is-ready', isReady);
  }
  if (els.aiSettingsTitle) {
    if (isReady) {
      els.aiSettingsTitle.textContent = 'AI features active';
    } else if (hasAuth) {
      els.aiSettingsTitle.textContent = state.aiModelsLoading ? 'Loading models…' : 'Select a model';
    } else {
      els.aiSettingsTitle.textContent = 'AI features are hidden';
    }
  }
  if (els.aiSettingsSubtitle) {
    if (isReady) {
      els.aiSettingsSubtitle.textContent = `${spec.shortLabel} · ${model}`;
    } else if (hasAuth) {
      els.aiSettingsSubtitle.textContent = state.aiModelsLoading
        ? `Fetching available models from ${spec.label}…`
        : 'Choose a model below to unlock AI buttons.';
    } else {
      els.aiSettingsSubtitle.textContent =
        'Add an API key below to unlock AI buttons like Image Kanji Extraction.';
    }
  }
  if (els.btnAiRemoveKey) {
    els.btnAiRemoveKey.hidden = !hasAnySavedKey;
  }

  // Compact status bar inside Scan dialog
  if (els.scanStatusDot) {
    els.scanStatusDot.classList.toggle('is-ready', isReady);
  }
  if (els.scanModelSummary) {
    if (isReady) {
      els.scanModelSummary.textContent = `${spec.shortLabel} · ${model}`;
    } else if (hasAuth) {
      els.scanModelSummary.textContent = `${spec.shortLabel} · Choose a model in Settings`;
    } else {
      els.scanModelSummary.textContent = `${spec.shortLabel} · Add API key in Settings`;
    }
  }

  syncAiFeatureVisibility();
}

function openSettingsDialog() {
  state.aiCustomModelMode = false;
  syncAiSettingsUI();
  syncSettingsProgressSummary();
  setAiSettingsStatus('');
  if (typeof els.settingsDialog?.showModal === 'function') {
    els.settingsDialog.showModal();
  }
  const ps = getActiveProviderState(state.aiConfig);
  if (ps.hasAuth && state.fetchedModelsKeyByProvider[ps.providerId] !== getProviderCredKey(ps)) {
    scheduleAutoFetchAiModels({ immediate: true });
  }
}

function closeSettingsDialog() {
  if (els.settingsDialog?.open) {
    els.settingsDialog.close();
  }
}

function handleRemoveAiKeys() {
  cancelPendingModelFetch();
  state.aiConfig = clearAllApiKeys(state.aiConfig);
  state.aiCustomModelMode = false;
  state.fetchedModelsByProvider = {};
  state.fetchedModelsKeyByProvider = {};
  state.failedModelsKeyByProvider = {};
  if (els.aiApiKey) {
    els.aiApiKey.value = '';
    els.aiApiKey.type = 'password';
  }
  if (els.btnAiToggleKey) {
    els.btnAiToggleKey.textContent = 'Show';
  }
  setAiSettingsStatus('API key removed. AI feature buttons are now hidden.');
  syncAiSettingsUI();
}

async function handleFetchAiModels({ force = false } = {}) {
  const ps = getActiveProviderState(state.aiConfig);
  if (!ps.hasAuth) {
    syncAiSettingsUI();
    return;
  }

  const credKey = getProviderCredKey(ps);
  if (!force && state.fetchedModelsKeyByProvider[ps.providerId] === credKey) {
    syncAiSettingsUI();
    return;
  }

  cancelPendingModelFetch();
  const controller = new AbortController();
  state.aiModelsAbortController = controller;
  state.aiModelsLoading = true;
  syncAiSettingsUI();
  setAiSettingsStatus(`Loading models from ${ps.spec.label}…`);

  try {
    const models = await fetchProviderModels(state.aiConfig, { signal: controller.signal });
    if (controller.signal.aborted) return;

    state.fetchedModelsByProvider[ps.providerId] = models;
    state.fetchedModelsKeyByProvider[ps.providerId] = credKey;
    delete state.failedModelsKeyByProvider[ps.providerId];
    state.aiModelsLoading = false;

    // Auto-select a sensible model from the fetched list if none is chosen (or previous isn't available)
    const currentModel = (state.aiConfig.models?.[ps.providerId] || '').trim();
    if (models.length > 0 && !state.aiCustomModelMode && (!currentModel || !models.includes(currentModel))) {
      const picked = pickDefaultFetchedModel(ps.providerId, models);
      if (picked) {
        state.aiConfig.models[ps.providerId] = picked;
        saveAiConfig(state.aiConfig);
      }
    }

    syncAiSettingsUI();
    setAiSettingsStatus(
      models.length
        ? `Loaded ${models.length} models from ${ps.spec.label}.`
        : `No models returned by ${ps.spec.label}. Choose "Custom model ID…" to type a model ID.`,
      models.length ? 'ok' : ''
    );
  } catch (err) {
    if (err?.name === 'AbortError') return;
    state.aiModelsLoading = false;
    state.failedModelsKeyByProvider[ps.providerId] = credKey;
    syncAiSettingsUI();
    setAiSettingsStatus(err?.message || `Could not fetch models from ${ps.spec.label}.`, 'error');
  } finally {
    if (state.aiModelsAbortController === controller) {
      state.aiModelsAbortController = null;
    }
  }
}

/* ==========================================================================
   Extract Kanji from Image (BYOK Vision AI)
   ========================================================================== */

function showScanError(message) {
  if (!els.scanError) return;
  if (!message) {
    els.scanError.hidden = true;
    els.scanError.textContent = '';
    return;
  }
  els.scanError.hidden = false;
  els.scanError.textContent = message;
}

function setScanBusy(busy) {
  if (els.btnScanExtract) {
    els.btnScanExtract.disabled = busy;
    els.btnScanExtract.textContent = busy ? 'Extracting…' : 'Extract Kanji';
  }
  if (els.btnScanChangeImg) {
    els.btnScanChangeImg.disabled = busy;
  }
  if (els.btnScanCancel) {
    els.btnScanCancel.hidden = !busy;
  }
}

function openScanDialog({ targetListId = null } = {}) {
  state.scanTargetListId = targetListId || null;
  syncAiSettingsUI();
  if (!isAiConfigured(state.aiConfig)) {
    openSettingsDialog();
    return;
  }
  showScanError('');
  if (els.scanSaveListPanel) els.scanSaveListPanel.hidden = true;
  if (els.scanSaveFeedback) els.scanSaveFeedback.hidden = true;
  if (state.scanResult) {
    renderScanResults(state.scanResult);
  }
  if (typeof els.scanDialog?.showModal === 'function') {
    els.scanDialog.showModal();
  }
}

function closeScanDialog() {
  if (state.scanAbortController) {
    state.scanAbortController.abort();
    state.scanAbortController = null;
    setScanBusy(false);
  }
  if (els.scanDialog?.open) {
    els.scanDialog.close();
  }
}

async function handleScanFile(file) {
  if (!file) return;
  if (file.type && !file.type.startsWith('image/')) {
    showScanError('Please upload an image file (JPG, PNG, WebP, or HEIC).');
    return;
  }

  showScanError('');
  if (els.scanResults) els.scanResults.hidden = true;
  if (els.scanSaveListPanel) els.scanSaveListPanel.hidden = true;
  state.scanResult = null;

  try {
    const prepared = await prepareImageForVision(file);
    state.scanImage = prepared;
    els.scanPreviewImg.src = prepared.dataUrl;
    const approxKb = Math.max(1, Math.round((prepared.base64.length * 3) / 4 / 1024));
    els.scanPreviewMeta.textContent = `${prepared.width} × ${prepared.height} · ~${approxKb} KB`;
    els.scanDropzone.hidden = true;
    els.scanPreviewWrap.hidden = false;
  } catch (err) {
    showScanError(err?.message || 'Could not load that image.');
  }
}

function getScanJoyoKanji() {
  const kanjiList = state.scanResult?.kanji || [];
  return kanjiList.filter((ch) => state.allCharsSet.has(ch) || state.kanjiMap.has(ch));
}

function getEffectiveScanTargetList() {
  if (state.scanTargetListId) {
    const match = state.kanjiLists.find((l) => l.id === state.scanTargetListId);
    if (match) return match;
  }
  return state.kanjiLists[0] || null;
}

function ensureScanTargetList() {
  const existing = getEffectiveScanTargetList();
  if (existing) {
    state.scanTargetListId = existing.id;
    return existing;
  }
  const { list, lists } = createKanjiList(state.kanjiLists, 'Scanned Kanji', []);
  state.kanjiLists = lists;
  state.scanTargetListId = list.id;
  return list;
}

function renderScanTargetBar(joyoKanji) {
  if (!els.scanTargetBar || !els.scanTargetSelect) return;

  if (joyoKanji.length === 0) {
    els.scanTargetBar.hidden = true;
    if (els.btnScanSaveList) els.btnScanSaveList.hidden = true;
    if (els.scanSaveListPanel) els.scanSaveListPanel.hidden = true;
    return;
  }

  els.scanTargetBar.hidden = false;
  const lists = state.kanjiLists;
  const targetList = getEffectiveScanTargetList();
  state.scanTargetListId = targetList ? targetList.id : null;

  if (lists.length > 0) {
    els.scanTargetSelect.disabled = false;
    els.scanTargetSelect.innerHTML = lists
      .map(
        (l) =>
          `<option value="${escapeHtml(l.id)}">${escapeHtml(l.name)} (${l.chars.length})</option>`
      )
      .join('');
    if (targetList) {
      els.scanTargetSelect.value = targetList.id;
    }
  } else {
    els.scanTargetSelect.disabled = true;
    els.scanTargetSelect.innerHTML =
      '<option value="">Scanned Kanji (auto-create)</option>';
  }

  if (els.btnScanSaveList) {
    const targetCharsSet = new Set(targetList?.chars || []);
    const remaining = joyoKanji.filter((ch) => !targetCharsSet.has(ch)).length;
    els.btnScanSaveList.hidden = false;
    if (remaining === 0) {
      els.btnScanSaveList.textContent = 'All Added ✓';
      els.btnScanSaveList.disabled = true;
      els.btnScanSaveList.classList.add('is-all-added');
    } else {
      els.btnScanSaveList.textContent = `Add All (${remaining})`;
      els.btnScanSaveList.disabled = false;
      els.btnScanSaveList.classList.remove('is-all-added');
    }
  }
}

function toggleScanKanjiInTargetList(char) {
  if (!char) return;
  const existing = getEffectiveScanTargetList();
  if (existing && existing.chars.includes(char)) {
    state.kanjiLists = removeKanjiFromList(state.kanjiLists, existing.id, char);
    state.scanTargetListId = existing.id;
  } else {
    const target = ensureScanTargetList();
    const { lists } = addKanjiToList(state.kanjiLists, target.id, [char]);
    state.kanjiLists = lists;
  }
  persistLists();
  if (state.activeSection === 'lists') {
    renderListsSection();
  }
}

function renderScanResults(result) {
  const kanjiList = result?.kanji || [];
  const detectedText = (result?.text || '').trim();
  const joyoKanji = kanjiList.filter((ch) => state.allCharsSet.has(ch) || state.kanjiMap.has(ch));

  els.scanResults.hidden = false;
  els.scanResultsTitle.textContent = kanjiList.length
    ? `Found ${kanjiList.length} kanji${joyoKanji.length < kanjiList.length ? ` · ${joyoKanji.length} in Jōyō` : ''}`
    : 'No kanji detected';

  if (joyoKanji.length > 0) {
    els.btnScanApplyGrid.hidden = false;
    els.btnScanApplyGrid.textContent = `Filter Grid (${joyoKanji.length})`;
  } else {
    els.btnScanApplyGrid.hidden = true;
  }

  renderScanTargetBar(joyoKanji);

  const targetList = getEffectiveScanTargetList();
  const targetCharsSet = new Set(targetList?.chars || []);
  const targetName = targetList?.name || 'Scanned Kanji';

  if (kanjiList.length === 0) {
    els.scanKanjiGrid.innerHTML =
      '<div class="scan-empty-result">No Japanese kanji characters were found in this image.</div>';
  } else {
    els.scanKanjiGrid.innerHTML = kanjiList
      .map((ch) => {
        const item = state.kanjiMap.get(ch);
        const inJoyo = Boolean(item || state.allCharsSet.has(ch));
        if (inJoyo) {
          const meaning = item?.m?.[0] || 'Inspect';
          const isAdded = targetCharsSet.has(ch);
          const safeCh = escapeHtml(ch);
          const safeTarget = escapeHtml(targetName);
          return `<div class="scan-kanji-chip${isAdded ? ' is-added' : ''}" role="listitem">
            <button
              type="button"
              class="scan-chip-add-btn${isAdded ? ' is-added' : ''}"
              data-scan-toggle-char="${safeCh}"
              aria-pressed="${isAdded ? 'true' : 'false'}"
              aria-label="${isAdded ? `Remove ${safeCh} from ${safeTarget}` : `Add ${safeCh} to ${safeTarget}`}"
              title="${isAdded ? `Added to ${safeTarget} — tap to remove` : `Add ${safeCh} to ${safeTarget}`}"
            >${isAdded ? '✓' : '+'}</button>
            <button
              type="button"
              class="scan-chip-open"
              data-scan-open="${safeCh}"
              title="Open ${safeCh} stroke order &amp; practice"
            >
              <span class="scan-chip-glyph" lang="ja">${safeCh}</span>
              <span class="scan-chip-sub">${isAdded ? 'Added' : escapeHtml(meaning)}</span>
            </button>
          </div>`;
        }
        return `<div class="scan-kanji-chip is-non-joyo" role="listitem" title="${escapeHtml(ch)} is outside the 2,136 Jōyō kanji dataset">
          <span class="scan-chip-glyph" lang="ja">${escapeHtml(ch)}</span>
          <span class="scan-chip-sub">Non-Jōyō</span>
        </div>`;
      })
      .join('');
  }

  if (detectedText) {
    els.scanDetectedTextWrap.hidden = false;
    const kanjiSet = new Set(kanjiList);
    els.scanDetectedText.innerHTML = Array.from(detectedText)
      .map((ch) =>
        kanjiSet.has(ch)
          ? `<span class="kanji-mark">${escapeHtml(ch)}</span>`
          : escapeHtml(ch)
      )
      .join('');
  } else {
    els.scanDetectedTextWrap.hidden = true;
    els.scanDetectedText.textContent = '';
  }
}

async function runScanExtraction() {
  if (!state.scanImage) {
    showScanError('Upload or paste an image first.');
    return;
  }

  const { isReady, spec } = getActiveProviderState(state.aiConfig);
  if (!isReady) {
    showScanError(`Configure your ${spec.label} API key in Settings before extracting.`);
    return;
  }

  showScanError('');
  if (els.scanSaveFeedback) els.scanSaveFeedback.hidden = true;
  if (state.scanAbortController) {
    state.scanAbortController.abort();
  }
  const controller = new AbortController();
  state.scanAbortController = controller;
  setScanBusy(true);

  try {
    const [result] = await Promise.all([
      extractKanjiFromImage(state.aiConfig, state.scanImage, { signal: controller.signal }),
      ensureAllChunksLoaded().catch(() => {}),
    ]);
    if (controller.signal.aborted) return;
    state.scanResult = result;
    renderScanResults(result);
  } catch (err) {
    if (err?.name === 'AbortError') return;
    showScanError(err?.message || 'Could not extract kanji from the image.');
  } finally {
    if (state.scanAbortController === controller) {
      state.scanAbortController = null;
    }
    setScanBusy(false);
  }
}

async function applyScannedKanjiToGrid() {
  const joyoKanji = getScanJoyoKanji();
  if (joyoKanji.length === 0) return;

  await ensureAllChunksLoaded();
  setActiveSection('browse');
  state.scannedKanji = joyoKanji;
  state.gradeFilter = 'all';
  state.filterBookmarked = false;
  state.filterLearned = 'all';
  state.selectedComponents = [];
  state.searchQuery = '';
  els.searchInput.value = '';
  els.searchClear.hidden = true;
  els.searchWrap.classList.remove('has-value');
  els.gradeFilters.querySelectorAll('.filter-pill').forEach((pill) => {
    const active = pill.dataset.grade === 'all';
    pill.classList.toggle('is-active', active);
    pill.setAttribute('aria-pressed', String(active));
  });

  syncStatusFilterPills();
  renderActiveComponentChips();
  applyFiltersAndSort();
  closeScanDialog();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

/* ==========================================================================
   Draw to Find Kanji (Instant Offline KanjiVG + Optional Vision AI Fallback)
   ========================================================================== */

const DRAW_SVG_NS = 'http://www.w3.org/2000/svg';
const DRAW_VIEWBOX_SIZE = 256;
const recognizer = new KanjiRecognizer();

function showDrawError(message, { retryFn = null } = {}) {
  if (!els.drawError) return;
  if (!message) {
    els.drawError.hidden = true;
    els.drawError.textContent = '';
    return;
  }
  els.drawError.hidden = false;
  els.drawError.textContent = '';
  const span = document.createElement('span');
  span.textContent = message;
  els.drawError.appendChild(span);
  if (typeof retryFn === 'function') {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'draw-error-retry';
    btn.textContent = 'Retry';
    btn.addEventListener('click', () => {
      showDrawError('');
      retryFn();
    });
    els.drawError.appendChild(btn);
  }
}

function drawPointsToPathD(pts) {
  if (!pts || pts.length === 0) return '';
  const p0 = pts[0];
  if (pts.length === 1) {
    return `M${p0.x.toFixed(1)},${p0.y.toFixed(1)}L${(p0.x + 0.5).toFixed(1)},${p0.y.toFixed(1)}`;
  }
  let d = `M${p0.x.toFixed(1)},${p0.y.toFixed(1)}`;
  for (let i = 1; i < pts.length; i++) {
    d += `L${pts[i].x.toFixed(1)},${pts[i].y.toFixed(1)}`;
  }
  return d;
}

function updateDrawToolbar() {
  const count = state.drawStrokes.length;
  if (els.drawStrokeCount) {
    els.drawStrokeCount.textContent = count === 1 ? '1 stroke' : `${count} strokes`;
  }
  if (els.btnDrawUndo) {
    els.btnDrawUndo.disabled = count === 0 || state.drawAiBusy;
  }
  if (els.btnDrawClear) {
    els.btnDrawClear.disabled = count === 0 || state.drawAiBusy;
  }
  if (els.btnDrawAi) {
    els.btnDrawAi.disabled = count === 0 || state.drawAiBusy;
  }
  if (els.btnDrawAiLabel) {
    els.btnDrawAiLabel.textContent = state.drawAiBusy ? 'Thinking…' : 'Ask AI';
  }
}

function renderDrawCandidates(chars, { source = 'offline' } = {}) {
  state.drawLastCandidates = Array.isArray(chars) ? chars : [];
  state.drawLastSource = source;

  if (!els.drawCandidates) return;

  if (state.drawStrokes.length === 0) {
    if (els.drawResultsLabel) els.drawResultsLabel.textContent = 'Draw a kanji below';
    if (els.drawResultsBadge) els.drawResultsBadge.hidden = true;
    els.drawCandidates.innerHTML =
      '<span class="draw-candidates-empty">Matches appear live as you draw each stroke.</span>';
    return;
  }

  if (source === 'offline' && !recognizer.loaded) {
    if (els.drawResultsLabel) els.drawResultsLabel.textContent = 'Loading recognizer…';
    if (els.drawResultsBadge) els.drawResultsBadge.hidden = true;
    els.drawCandidates.innerHTML =
      '<span class="draw-candidates-empty">Loading offline KanjiVG stroke index…</span>';
    return;
  }

  if (els.drawResultsLabel) {
    els.drawResultsLabel.textContent = source === 'ai' ? 'AI Matches' : 'Top Matches';
  }
  if (els.drawResultsBadge) {
    els.drawResultsBadge.hidden = false;
    els.drawResultsBadge.textContent = source === 'ai' ? 'AI' : 'Offline';
    els.drawResultsBadge.classList.toggle('is-ai', source === 'ai');
  }

  if (state.drawLastCandidates.length === 0) {
    els.drawCandidates.innerHTML =
      '<span class="draw-candidates-empty">No close Jōyō match yet — keep drawing or clear.</span>';
    return;
  }

  els.drawCandidates.innerHTML = state.drawLastCandidates
    .map((ch, idx) => {
      const item = state.kanjiMap.get(ch);
      const inJoyo = Boolean(item || state.allCharsSet.has(ch));
      const safeCh = escapeHtml(ch);
      if (inJoyo) {
        const sub = item?.m?.[0] || (item ? `${item.s} str` : 'Inspect');
        return `<button
          type="button"
          class="draw-cand-chip${idx === 0 ? ' is-top' : ''}"
          data-draw-pick="${safeCh}"
          title="Open ${safeCh}"
        >
          <span class="draw-cand-glyph" lang="ja">${safeCh}</span>
          <span class="draw-cand-sub">${escapeHtml(sub)}</span>
        </button>`;
      }
      return `<div class="draw-cand-chip is-non-joyo" title="${safeCh} is outside the 2,136 Jōyō dataset">
        <span class="draw-cand-glyph" lang="ja">${safeCh}</span>
        <span class="draw-cand-sub">Non-Jōyō</span>
      </div>`;
    })
    .join('');
}

async function ensureRecognizerLoaded() {
  if (recognizer.loaded) return true;
  if (state.recognizerPromise) return state.recognizerPromise;

  state.recognizerPromise = cachedFetchJson('data/recognizer.json')
    .then((payload) => {
      recognizer.loadFromIndex(payload);
      return true;
    })
    .catch((err) => {
      state.recognizerPromise = null;
      throw err;
    });

  return state.recognizerPromise;
}

function runOfflineDrawRecognition() {
  if (state.drawStrokes.length === 0) {
    renderDrawCandidates([], { source: 'offline' });
    return;
  }
  if (!recognizer.loaded) {
    renderDrawCandidates([], { source: 'offline' });
    return;
  }
  const matches = recognizer.recognize(state.drawStrokes, {
    canvasSize: DRAW_VIEWBOX_SIZE,
    limit: 12,
    tolerance: 1,
  });
  renderDrawCandidates(matches.map((m) => m.char), { source: 'offline' });
}

function abortDrawAiRequest() {
  if (state.drawAiAbortController) {
    state.drawAiAbortController.abort();
    state.drawAiAbortController = null;
  }
  state.drawAiBusy = false;
  updateDrawToolbar();
}

function clearDrawCanvas() {
  abortDrawAiRequest();
  showDrawError('');
  state.drawStrokes = [];
  state.drawActivePointerId = null;
  state.drawActivePoints = [];
  if (els.drawStrokesLayer) els.drawStrokesLayer.innerHTML = '';
  if (els.drawActivePath) els.drawActivePath.setAttribute('d', '');
  updateDrawToolbar();
  renderDrawCandidates([], { source: 'offline' });
}

function undoDrawStroke() {
  if (state.drawStrokes.length === 0) return;
  abortDrawAiRequest();
  showDrawError('');
  state.drawStrokes.pop();
  if (els.drawStrokesLayer?.lastElementChild) {
    els.drawStrokesLayer.lastElementChild.remove();
  }
  updateDrawToolbar();
  runOfflineDrawRecognition();
}

async function runDrawAiRecognition() {
  if (state.drawStrokes.length === 0 || state.drawAiBusy) return;
  if (!isAiConfigured(state.aiConfig)) {
    openSettingsDialog();
    return;
  }

  abortDrawAiRequest();
  showDrawError('');
  const controller = new AbortController();
  state.drawAiAbortController = controller;
  state.drawAiBusy = true;
  updateDrawToolbar();

  try {
    const image = renderStrokesToJpeg(state.drawStrokes, {
      canvasSize: DRAW_VIEWBOX_SIZE,
      outSize: 384,
    });
    const [res] = await Promise.all([
      recognizeHandwrittenKanji(state.aiConfig, image, { signal: controller.signal }),
      ensureAllChunksLoaded().catch(() => {}),
    ]);
    if (controller.signal.aborted) return;
    const aiKanji = (res?.kanji || []).slice(0, 12);
    if (aiKanji.length === 0) {
      showDrawError('AI could not recognize a kanji from that sketch. Try redrawing cleanly.');
      return;
    }
    renderDrawCandidates(aiKanji, { source: 'ai' });
  } catch (err) {
    if (err?.name === 'AbortError') return;
    showDrawError(err?.message || 'Could not recognize drawing with AI.');
  } finally {
    if (state.drawAiAbortController === controller) {
      state.drawAiAbortController = null;
    }
    state.drawAiBusy = false;
    updateDrawToolbar();
  }
}

function openDrawDialog() {
  if (!els.drawDialog) return;
  showDrawError('');
  syncAiFeatureVisibility();
  updateDrawToolbar();
  if (state.drawStrokes.length === 0) {
    renderDrawCandidates([], { source: 'offline' });
  } else {
    runOfflineDrawRecognition();
  }

  if (typeof els.drawDialog.showModal === 'function') {
    els.drawDialog.showModal();
  }

  const loadDrawRecognizer = () => {
    ensureRecognizerLoaded()
      .then(() => {
        showDrawError('');
        if (els.drawDialog.open && state.drawStrokes.length > 0 && state.drawLastSource === 'offline') {
          runOfflineDrawRecognition();
        }
      })
      .catch(() => {
        if (els.drawDialog.open) {
          showDrawError('Could not load the offline handwriting index.', { retryFn: loadDrawRecognizer });
        }
      });
  };
  loadDrawRecognizer();

  // Load remaining grade chunks in background so candidate meanings populate for Grades 2–Secondary
  ensureAllChunksLoaded()
    .then(() => {
      if (els.drawDialog.open && state.drawLastCandidates.length > 0) {
        renderDrawCandidates(state.drawLastCandidates, { source: state.drawLastSource });
      }
    })
    .catch(() => {});
}

function closeDrawDialog() {
  abortDrawAiRequest();
  state.drawActivePointerId = null;
  state.drawActivePoints = [];
  if (els.drawActivePath) els.drawActivePath.setAttribute('d', '');
  if (els.drawDialog?.open) {
    els.drawDialog.close();
  }
}

function getDrawSvgPoint(event) {
  const rect = els.drawPad.getBoundingClientRect();
  const x = Math.max(0, Math.min(DRAW_VIEWBOX_SIZE, ((event.clientX - rect.left) / (rect.width || 1)) * DRAW_VIEWBOX_SIZE));
  const y = Math.max(0, Math.min(DRAW_VIEWBOX_SIZE, ((event.clientY - rect.top) / (rect.height || 1)) * DRAW_VIEWBOX_SIZE));
  return { x, y };
}

function getNavigationCharSequence() {
  if (state.activeSection === 'lists') {
    const activeList = getActiveList();
    if (activeList) return activeList.chars;
  }
  return state.filtered.map((item) => item.k);
}

function updateNavButtons() {
  if (!state.selectedChar) return;
  const seq = getNavigationCharSequence();
  const idx = seq.indexOf(state.selectedChar);
  els.btnPrevKanji.disabled = idx <= 0;
  els.btnNextKanji.disabled = idx === -1 || idx >= seq.length - 1;
}

function stepKanji(delta) {
  if (!state.selectedChar) return;
  const seq = getNavigationCharSequence();
  const idx = seq.indexOf(state.selectedChar);
  if (idx === -1) return;
  const nextChar = seq[idx + delta];
  if (nextChar) {
    selectKanji(nextChar);
  }
}

async function downloadAllForOffline() {
  els.btnOfflineSync.disabled = true;
  const chunkUrls = state.chunksManifest.map((c) => `data/chunks/${c.id}.json`);
  const strokeUrls = Array.from(
    { length: state.strokeShardCount || 64 },
    (_, i) => `data/strokes/${i.toString(16).padStart(2, '0')}.json`
  );
  const allUrls = [...chunkUrls, ...strokeUrls, 'data/recognizer.json'];
  let done = 0;

  els.offlineSyncStatus.textContent = `0 / ${allUrls.length} files`;

  try {
    for (let i = 0; i < allUrls.length; i += 4) {
      const batch = allUrls.slice(i, i + 4);
      await Promise.all(
        batch.map(async (url) => {
          await cachedFetchJson(url, 20000);
          done += 1;
          els.offlineSyncStatus.textContent = `${done} / ${allUrls.length} files`;
        })
      );
    }
    // Register any newly downloaded chunks into memory too
    for (const c of state.chunksManifest) {
      if (!state.loadedChunkIds.has(c.id)) {
        const items = state.jsonCache.get(`data/chunks/${c.id}.json`);
        if (items) registerChunkItems(c, items);
      }
    }
    applyFiltersAndSort({ preserveScroll: true });
    els.offlineSyncStatus.textContent = 'All 2,136 kanji saved offline';
    els.btnOfflineSync.textContent = 'Saved offline';
  } catch (err) {
    console.error('Offline sync failed:', err);
    els.offlineSyncStatus.textContent = 'Download interrupted — try again';
    els.btnOfflineSync.disabled = false;
  }
}

function bindInspectorSwipe() {
  const isMobileSheetActive = () =>
    window.innerWidth < 960 && Boolean(state.selectedChar) && !state.stageFullscreen;

  let eligible = false;
  let dragging = false;
  let startedInHeader = false;
  let startX = 0;
  let startY = 0;
  let lastY = 0;
  let lastTime = 0;
  let offsetY = 0;
  let velocityY = 0;
  let activePointerId = null;

  const beginTracking = (clientX, clientY, target) => {
    if (
      (state.stageMode === 'practice' && target && target.closest('#stage-frame')) ||
      (target && target.closest('#inspector-lists-popover'))
    ) {
      eligible = false;
      dragging = false;
      return;
    }
    startedInHeader = Boolean(target && target.closest('#inspector-handle, .inspector-topbar'));
    eligible = startedInHeader || els.inspectorBody.scrollTop <= 0;
    dragging = false;
    startX = clientX;
    startY = clientY;
    lastY = clientY;
    lastTime = performance.now();
    offsetY = 0;
    velocityY = 0;
  };

  const applyDragMove = (clientX, clientY, preventDefaultFn) => {
    if (!eligible || !isMobileSheetActive()) return;
    const dx = clientX - startX;
    const dy = clientY - startY;

    if (!dragging) {
      if (Math.hypot(dx, dy) < 8) return;
      if (dy > 0 && dy > Math.abs(dx) * 1.1 && (startedInHeader || els.inspectorBody.scrollTop <= 0)) {
        dragging = true;
        els.inspector.classList.add('is-dragging');
        els.inspectorBackdrop.classList.add('is-dragging');
      } else {
        eligible = false;
        return;
      }
    }

    if (preventDefaultFn) preventDefaultFn();

    const now = performance.now();
    const dt = Math.max(now - lastTime, 1);
    velocityY = (clientY - lastY) / dt;
    lastY = clientY;
    lastTime = now;

    offsetY = Math.max(0, dy);
    const sheetHeight = Math.max(els.inspector.offsetHeight, 300);
    els.inspector.style.transform = `translateY(${offsetY}px)`;
    els.inspectorBackdrop.style.opacity = String(Math.max(0, 1 - offsetY / sheetHeight));
  };

  const finishTracking = () => {
    if (!dragging) {
      eligible = false;
      activePointerId = null;
      return;
    }

    const sheetHeight = Math.max(els.inspector.offsetHeight, 300);
    const shouldDismiss =
      offsetY >= Math.min(130, sheetHeight * 0.25) || (velocityY >= 0.45 && offsetY >= 36);

    dragging = false;
    eligible = false;
    activePointerId = null;

    els.inspector.classList.remove('is-dragging');
    els.inspectorBackdrop.classList.remove('is-dragging');
    void els.inspector.offsetHeight;

    if (shouldDismiss) {
      els.inspector.style.transform = '';
      els.inspectorBackdrop.style.opacity = '';
      closeInspector();
    } else {
      els.inspector.style.transform = '';
      els.inspectorBackdrop.style.opacity = '';
    }
  };

  // Touch swipe anywhere on the sheet (handle, topbar, or body when scrolled to top)
  els.inspector.addEventListener(
    'touchstart',
    (e) => {
      if (!isMobileSheetActive() || e.touches.length !== 1) {
        eligible = false;
        return;
      }
      const touch = e.touches[0];
      beginTracking(touch.clientX, touch.clientY, e.target);
    },
    { passive: true }
  );

  els.inspector.addEventListener(
    'touchmove',
    (e) => {
      if (!eligible || e.touches.length !== 1) return;
      const touch = e.touches[0];
      applyDragMove(touch.clientX, touch.clientY, () => e.preventDefault());
    },
    { passive: false }
  );

  els.inspector.addEventListener('touchend', finishTracking, { passive: true });
  els.inspector.addEventListener('touchcancel', finishTracking, { passive: true });

  // Mouse pointer drag on the grab handle and non-button areas of the topbar
  const onPointerDown = (e) => {
    if (e.pointerType !== 'mouse' || e.button !== 0 || !isMobileSheetActive()) return;
    if (e.target.closest('button')) return;
    activePointerId = e.pointerId;
    beginTracking(e.clientX, e.clientY, e.target);
    if (typeof e.currentTarget.setPointerCapture === 'function') {
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore capture errors
      }
    }
  };

  const onPointerMove = (e) => {
    if (e.pointerType !== 'mouse' || activePointerId !== e.pointerId) return;
    applyDragMove(e.clientX, e.clientY, () => e.preventDefault());
  };

  const onPointerEnd = (e) => {
    if (e.pointerType !== 'mouse' || activePointerId !== e.pointerId) return;
    finishTracking();
  };

  [els.inspectorHandle, els.inspectorTopbar].forEach((el) => {
    if (!el) return;
    el.addEventListener('pointerdown', onPointerDown);
    el.addEventListener('pointermove', onPointerMove);
    el.addEventListener('pointerup', onPointerEnd);
    el.addEventListener('pointercancel', onPointerEnd);
  });

  // Ensure no inline mobile drag transforms linger if resized to desktop
  window.addEventListener('resize', () => {
    if (window.innerWidth >= 960) {
      resetInspectorDragStyles();
    }
  });
}

function bindZoomPrevention() {
  // Prevent iOS Safari pinch gestures
  const blockGesture = (e) => e.preventDefault();
  document.addEventListener('gesturestart', blockGesture, { passive: false });
  document.addEventListener('gesturechange', blockGesture, { passive: false });
  document.addEventListener('gestureend', blockGesture, { passive: false });

  // Prevent multi-touch pinch zoom on touch screens
  document.addEventListener(
    'touchmove',
    (e) => {
      if (e.touches && e.touches.length > 1) {
        e.preventDefault();
      }
    },
    { passive: false }
  );

  // Prevent trackpad pinch / Ctrl+wheel zoom on desktop
  document.addEventListener(
    'wheel',
    (e) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
      }
    },
    { passive: false }
  );
}

function bindEvents() {
  bindZoomPrevention();

  // Keep --header-h and --batch-bar-h accurate for sticky overlays & floating toast
  const handleLayoutResize = () => {
    updateHeaderHeight();
    updateBatchBarHeight();
    syncMobileInspectorScrollLock();
  };
  handleLayoutResize();
  if (typeof ResizeObserver !== 'undefined') {
    new ResizeObserver(updateHeaderHeight).observe(els.header);
    if (els.batchBar) {
      new ResizeObserver(updateBatchBarHeight).observe(els.batchBar);
    }
  }
  window.addEventListener('resize', handleLayoutResize, { passive: true });

  // Progressive rendering + automatic lazy grade chunk loading on scroll
  const observer = new IntersectionObserver(
    (entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      if (state.renderedCount < state.filtered.length) {
        renderNextBatch();
      } else if (
        !state.searchQuery.trim() &&
        !state.filterBookmarked &&
        state.filterLearned === 'all' &&
        state.selectedComponents.length === 0 &&
        state.scannedKanji.length === 0 &&
        state.sortBy === 'grade'
      ) {
        loadNextChunkInOrder();
      }
    },
    { rootMargin: '400px' }
  );
  observer.observe(els.sentinel);

  els.btnLoadMore.addEventListener('click', () => {
    loadNextChunkInOrder();
  });

  els.btnRetryLoad.addEventListener('click', () => {
    els.errorState.hidden = true;
    initLoad();
  });

  els.brandReset.addEventListener('click', (e) => {
    e.preventDefault();
    setActiveSection('browse');
    resetAllFilters();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });

  // Top-level Section Switcher (Browse | Lists)
  if (els.sectionTabs) {
    els.sectionTabs.addEventListener('click', (e) => {
      const tab = e.target.closest('.section-tab');
      if (!tab) return;
      setActiveSection(tab.dataset.section);
    });
  }

  // Custom Kanji Lists Section
  if (els.listsView) {
    const openCreate = () => showCreateListForm(true);
    els.btnNewList?.addEventListener('click', openCreate);
    els.btnEmptyCreateList?.addEventListener('click', openCreate);
    els.btnListCreateCancel?.addEventListener('click', () => showCreateListForm(false));

    els.listCreateForm?.addEventListener('submit', (e) => {
      e.preventDefault();
      const name = els.listCreateInput.value.trim();
      if (!name) {
        els.listCreateInput.focus();
        return;
      }
      const { list, lists } = createKanjiList(state.kanjiLists, name);
      state.kanjiLists = lists;
      persistLists();
      showCreateListForm(false);
      openListDetail(list.id);
    });

    els.listsGrid?.addEventListener('click', (e) => {
      const delBtn = e.target.closest('[data-delete-list]');
      if (delBtn) {
        e.stopPropagation();
        handleDeleteListClick(delBtn.dataset.deleteList, delBtn);
        return;
      }
      const card = e.target.closest('[data-open-list]');
      if (card) {
        openListDetail(card.dataset.openList);
      }
    });

    els.listsGrid?.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      if (e.target.closest('[data-delete-list]')) return;
      const card = e.target.closest('[data-open-list]');
      if (card) {
        e.preventDefault();
        openListDetail(card.dataset.openList);
      }
    });

    els.btnListBack?.addEventListener('click', closeListDetail);

    els.btnListEdit?.addEventListener('click', () => {
      setListEditMode(!state.listEditMode);
    });

    els.btnListSettings?.addEventListener('click', () => {
      const open = Boolean(els.listSettingsPanel?.hidden);
      setListSettingsOpen(open);
    });

    els.btnCloseListSettings?.addEventListener('click', () => {
      setListSettingsOpen(false);
    });

    els.listRenameForm?.addEventListener('submit', (e) => {
      e.preventDefault();
      const list = getActiveList();
      const newName = els.listRenameInput.value.trim();
      if (!list || !newName) return;
      state.kanjiLists = renameKanjiList(state.kanjiLists, list.id, newName);
      persistLists();
      setListSettingsOpen(false);
      renderListDetail(getActiveList());
    });

    els.btnListMarkLearned?.addEventListener('click', () => {
      const list = getActiveList();
      if (!list || !list.chars.length) return;
      batchSetLearned(list.chars, true, {
        toastLabel: `Marked all ${list.chars.length} kanji in "${list.name}" as learned`,
      });
    });

    els.btnListUnmarkLearned?.addEventListener('click', () => {
      const list = getActiveList();
      if (!list || !list.chars.length) return;
      batchSetLearned(list.chars, false, {
        toastLabel: `Unmarked all kanji in "${list.name}"`,
      });
    });

    els.btnListDelete?.addEventListener('click', () => {
      const list = getActiveList();
      if (!list) return;
      handleDeleteListClick(list.id, els.btnListDelete);
    });

    // Toggle Direct Type / Paste kanji input inside Add section
    els.btnListAddType?.addEventListener('click', () => {
      const open = Boolean(els.listAddTypeWrap?.hidden);
      setListAddTypeOpen(open, { focus: true });
    });

    // Quick Add kanji inside List Detail
    let listAddTimer = null;
    els.listAddInput?.addEventListener('input', () => {
      const val = els.listAddInput.value;
      if (els.listAddClear) els.listAddClear.hidden = !val;
      clearTimeout(listAddTimer);
      listAddTimer = setTimeout(async () => {
        renderListAddResults(val);
        if (val.trim()) {
          await ensureAllChunksLoaded(() => renderListAddResults(els.listAddInput.value));
          renderListAddResults(els.listAddInput.value);
        }
      }, 90);
    });

    els.listAddClear?.addEventListener('click', () => {
      els.listAddInput.value = '';
      els.listAddClear.hidden = true;
      renderListAddResults('');
      els.listAddInput.focus();
    });

    els.listAddResults?.addEventListener('click', (e) => {
      const list = getActiveList();
      if (!list) return;

      const bulkBtn = e.target.closest('[data-bulk-add-chars]');
      if (bulkBtn) {
        const chars = Array.from(bulkBtn.dataset.bulkAddChars || '');
        const { lists } = addKanjiToList(state.kanjiLists, list.id, chars);
        state.kanjiLists = lists;
        persistLists();
        renderListDetail(getActiveList());
        updateNavButtons();
        return;
      }

      const chip = e.target.closest('[data-toggle-list-char]');
      if (!chip) return;
      const ch = chip.dataset.toggleListChar;
      if (list.chars.includes(ch)) {
        state.kanjiLists = removeKanjiFromList(state.kanjiLists, list.id, ch);
      } else {
        const { lists } = addKanjiToList(state.kanjiLists, list.id, [ch]);
        state.kanjiLists = lists;
      }
      persistLists();
      renderListDetail(getActiveList());
      updateNavButtons();
    });

    // Click or remove kanji tiles inside List Detail grid
    els.listKanjiGrid?.addEventListener('click', (e) => {
      const removeBtn = e.target.closest('[data-remove-from-list]');
      if (removeBtn && state.listEditMode) {
        e.stopPropagation();
        const list = getActiveList();
        if (!list) return;
        state.kanjiLists = removeKanjiFromList(state.kanjiLists, list.id, removeBtn.dataset.removeFromList);
        persistLists();
        renderListDetail(getActiveList());
        updateNavButtons();
        return;
      }
      if (state.listEditMode) return;
      const tile = e.target.closest('.kanji-tile');
      if (tile) {
        selectKanji(tile.dataset.kanji);
      }
    });

    els.listKanjiGrid?.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      if (e.target.closest('[data-remove-from-list]') || state.listEditMode) return;
      const tile = e.target.closest('.kanji-tile');
      if (tile) {
        e.preventDefault();
        selectKanji(tile.dataset.kanji);
      }
    });

    // AI Extract buttons inside Lists section (gated by API key) & Setup Guide button
    els.btnListsScan?.addEventListener('click', () => openScanDialog({ targetListId: null }));
    els.btnListDetailScan?.addEventListener('click', () =>
      openScanDialog({ targetListId: state.activeListId })
    );
    els.btnListSetupAi?.addEventListener('click', openSettingsDialog);
  }

  // Search input (instant on loaded chunks + automatically fetches remaining chunks on demand)
  let searchTimer = null;
  els.searchInput.addEventListener('input', () => {
    const val = els.searchInput.value;
    els.searchClear.hidden = !val;
    els.searchWrap.classList.toggle('has-value', Boolean(val));
    clearTimeout(searchTimer);
    searchTimer = setTimeout(async () => {
      state.searchQuery = val;
      applyFiltersAndSort();
      if (val.trim()) {
        await ensureAllChunksLoaded(() => applyFiltersAndSort());
        applyFiltersAndSort();
      }
    }, 90);
  });

  els.searchClear.addEventListener('click', () => {
    els.searchInput.value = '';
    els.searchClear.hidden = true;
    els.searchWrap.classList.remove('has-value');
    state.searchQuery = '';
    applyFiltersAndSort();
    els.searchInput.focus();
  });

  // Grade filter pills — load only the requested grade's chunk(s)
  els.gradeFilters.addEventListener('click', async (e) => {
    const pill = e.target.closest('.filter-pill');
    if (!pill) return;
    const targetGrade = pill.dataset.grade;
    state.gradeFilter = targetGrade;
    els.gradeFilters.querySelectorAll('.filter-pill').forEach((p) => {
      const active = p === pill;
      p.classList.toggle('is-active', active);
      p.setAttribute('aria-pressed', String(active));
    });

    try {
      await ensureGradeLoaded(targetGrade);
      applyFiltersAndSort();
    } catch (err) {
      console.error('Failed loading grade:', targetGrade, err);
      els.resultCount.textContent = 'Failed to load grade';
    }
  });

  // Multi-component picker & active chips
  els.btnComponentPicker.addEventListener('click', toggleComponentPicker);
  els.btnPickerClose.addEventListener('click', closeComponentPicker);
  els.btnPickerClear.addEventListener('click', clearComponentFilters);

  els.pickerStrokeTabs.addEventListener('click', (e) => {
    const tab = e.target.closest('.picker-stroke-tab');
    if (!tab) return;
    state.pickerStrokeFilter = tab.dataset.strokes;
    els.pickerStrokeTabs.querySelectorAll('.picker-stroke-tab').forEach((t) => {
      const active = t === tab;
      t.classList.toggle('is-active', active);
      t.setAttribute('aria-pressed', String(active));
    });
    renderComponentPicker();
  });

  els.pickerGrid.addEventListener('click', (e) => {
    const btn = e.target.closest('.comp-pick-btn');
    if (!btn || btn.disabled) return;
    toggleComponentFilter(btn.dataset.raw, btn.dataset.display);
  });

  els.activeComponentChips.addEventListener('click', (e) => {
    if (e.target.closest('[data-clear-scan]')) {
      clearScannedFilter();
      return;
    }
    const removeBtn = e.target.closest('[data-remove-comp]');
    if (removeBtn) {
      removeComponentFilter(removeBtn.dataset.removeComp);
      return;
    }
    if (e.target.closest('[data-clear-all-comps]')) {
      state.scannedKanji = [];
      clearComponentFilters();
    }
  });

  els.btnResetEmpty.addEventListener('click', resetAllFilters);

  // Bookmarked & Learned quick filter pills
  els.btnFilterBookmarked?.addEventListener('click', async () => {
    state.filterBookmarked = !state.filterBookmarked;
    syncStatusFilterPills();
    applyFiltersAndSort();
    if (state.filterBookmarked && state.bookmarkedKanji.size > 0) {
      await ensureAllChunksLoaded(() => applyFiltersAndSort());
      applyFiltersAndSort();
    }
  });

  els.btnFilterLearned?.addEventListener('click', async () => {
    const nextMode = state.filterLearned === 'all'
      ? 'learned'
      : state.filterLearned === 'learned'
        ? 'unlearned'
        : 'all';
    state.filterLearned = nextMode;
    syncStatusFilterPills();
    applyFiltersAndSort();
    if (nextMode === 'unlearned' || (nextMode === 'learned' && state.learnedKanji.size > 0)) {
      await ensureAllChunksLoaded(() => applyFiltersAndSort());
      applyFiltersAndSort();
    }
  });

  els.sortSelect.addEventListener('change', async () => {
    state.sortBy = els.sortSelect.value;
    applyFiltersAndSort();
    if (state.sortBy !== 'grade') {
      await ensureAllChunksLoaded(() => applyFiltersAndSort());
      applyFiltersAndSort();
    }
  });

  // Quick-Mark batch select button
  els.btnBatchSelect?.addEventListener('click', () => {
    setBatchMode(!state.batchMode);
  });

  // Grid tile click (normal inspector open OR Quick-Mark batch toggle) + long-press to enter Quick-Mark
  let longPressTimer = null;
  let longPressStart = null;
  let longPressTriggered = false;
  let suppressNextGridClick = false;

  const cancelGridLongPress = () => {
    if (longPressTimer) {
      clearTimeout(longPressTimer);
      longPressTimer = null;
    }
    longPressStart = null;
    if (longPressTriggered) {
      longPressTriggered = false;
      setTimeout(() => {
        suppressNextGridClick = false;
      }, 60);
    }
  };

  els.grid.addEventListener('pointerdown', (e) => {
    if (state.batchMode || e.button > 0) return;
    const tile = e.target.closest('.kanji-tile');
    if (!tile) return;
    const char = tile.dataset.kanji;
    if (!char) return;
    longPressTriggered = false;
    longPressStart = { x: e.clientX, y: e.clientY };
    longPressTimer = setTimeout(() => {
      longPressTimer = null;
      longPressStart = null;
      longPressTriggered = true;
      suppressNextGridClick = true;
      setBatchMode(true);
      toggleBatchPick(char);
    }, 450);
  });

  els.grid.addEventListener('pointermove', (e) => {
    if (!longPressTimer || !longPressStart) return;
    if (Math.hypot(e.clientX - longPressStart.x, e.clientY - longPressStart.y) > 10) {
      cancelGridLongPress();
    }
  });
  els.grid.addEventListener('pointerup', cancelGridLongPress);
  els.grid.addEventListener('pointercancel', cancelGridLongPress);
  els.grid.addEventListener('contextmenu', (e) => {
    if ((state.batchMode || longPressTimer || longPressTriggered) && e.target.closest('.kanji-tile')) {
      e.preventDefault();
    }
  });

  els.grid.addEventListener('click', (e) => {
    if (suppressNextGridClick) {
      suppressNextGridClick = false;
      return;
    }
    const tile = e.target.closest('.kanji-tile');
    if (!tile) return;
    if (state.batchMode) {
      toggleBatchPick(tile.dataset.kanji, { shiftKey: e.shiftKey });
      return;
    }
    selectKanji(tile.dataset.kanji);
  });

  // Floating Quick-Mark Bottom Bar actions
  els.btnBatchSelectAll?.addEventListener('click', selectAllVisibleBatch);
  els.btnBatchGrades?.addEventListener('click', openGradeBatchDialog);
  els.btnBatchDone?.addEventListener('click', () => setBatchMode(false));

  els.btnBatchMarkLearned?.addEventListener('click', () => {
    const chars = Array.from(state.batchSelected);
    if (!chars.length) return;
    const changed = batchSetLearned(chars, true);
    if (changed > 0) {
      state.batchSelected.clear();
      state.batchLastPickedChar = null;
      syncBatchTileStates();
      syncBatchBar();
    }
  });

  els.btnBatchUnmarkLearned?.addEventListener('click', () => {
    const chars = Array.from(state.batchSelected);
    if (!chars.length) return;
    const changed = batchSetLearned(chars, false);
    if (changed > 0) {
      state.batchSelected.clear();
      state.batchLastPickedChar = null;
      syncBatchTileStates();
      syncBatchBar();
    }
  });

  els.btnBatchBookmark?.addEventListener('click', () => {
    const chars = Array.from(state.batchSelected);
    if (!chars.length) return;
    const allBookmarked = chars.every((ch) => state.bookmarkedKanji.has(ch));
    const changed = batchSetBookmarked(chars, !allBookmarked);
    if (changed > 0) {
      state.batchSelected.clear();
      state.batchLastPickedChar = null;
      syncBatchTileStates();
      syncBatchBar();
    }
  });

  els.btnBatchAddList?.addEventListener('click', () => {
    setBatchListPopoverOpen(!state.batchListPopoverOpen);
  });

  els.btnCloseBatchLists?.addEventListener('click', () => {
    setBatchListPopoverOpen(false);
  });

  els.batchListsItems?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-batch-add-to-list]');
    if (!btn) return;
    addBatchSelectionToList(btn.dataset.batchAddToList);
  });

  els.batchNewListForm?.addEventListener('submit', (e) => {
    e.preventDefault();
    const name = els.batchNewListInput?.value.trim();
    const chars = Array.from(state.batchSelected);
    if (!name || !chars.length) return;
    const prevListsSnapshot = state.kanjiLists.map((l) => ({ ...l, chars: [...l.chars] }));
    const { list, lists } = createKanjiList(state.kanjiLists, name, chars);
    state.kanjiLists = lists;
    if (els.batchNewListInput) els.batchNewListInput.value = '';
    persistLists();
    setBatchListPopoverOpen(false);
    state.batchSelected.clear();
    state.batchLastPickedChar = null;
    syncBatchTileStates();
    syncBatchBar();
    showActionToast(`Created "${list.name}" with ${list.chars.length.toLocaleString()} kanji`, () => {
      state.kanjiLists = prevListsSnapshot;
      persistLists();
      if (state.activeSection === 'lists') renderListsSection();
      showActionToast('Undid last action');
    });
  });

  // Mark by Grade modal + Settings shortcut
  els.btnSettingsBatchGrades?.addEventListener('click', () => {
    closeSettingsDialog();
    openGradeBatchDialog();
  });

  els.btnCloseGradeBatch?.addEventListener('click', closeGradeBatchDialog);
  els.gradeBatchDialog?.addEventListener('click', (e) => {
    if (e.target === els.gradeBatchDialog) closeGradeBatchDialog();
  });

  els.gradeBatchList?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-grade-batch-toggle]');
    if (!btn) return;
    toggleGradeBatchLearned(btn.dataset.gradeBatchToggle);
  });

  els.btnGradeBatchKyoiku?.addEventListener('click', toggleKyoikuBatchLearned);

  // Undo action toast + modal inline undo button
  const triggerToastUndo = () => {
    const fn = state.toastUndoFn;
    hideActionToast();
    if (typeof fn === 'function') fn();
  };
  els.btnActionToastUndo?.addEventListener('click', triggerToastUndo);
  els.btnGradeBatchUndo?.addEventListener('click', triggerToastUndo);
  els.btnActionToastClose?.addEventListener('click', hideActionToast);

  // Inspector controls
  els.btnCloseInspector.addEventListener('click', closeInspector);
  els.inspectorBackdrop.addEventListener('click', closeInspector);
  els.btnPrevKanji.addEventListener('click', () => stepKanji(-1));
  els.btnNextKanji.addEventListener('click', () => stepKanji(1));
  els.btnInspectorLearned?.addEventListener('click', () => toggleKanjiLearned(state.selectedChar));
  els.btnInspectorBookmark?.addEventListener('click', () => toggleKanjiBookmarked(state.selectedChar));
  bindInspectorSwipe();

  // Inspector Save-to-List popover
  els.btnInspectorLists?.addEventListener('click', () => {
    setInspectorListsOpen(!state.inspectorListsOpen);
  });
  els.btnCloseInspectorLists?.addEventListener('click', () => setInspectorListsOpen(false));

  els.inspectorListsItems?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-popover-toggle-list]');
    if (!btn || !state.selectedChar) return;
    const listId = btn.dataset.popoverToggleList;
    const list = state.kanjiLists.find((l) => l.id === listId);
    if (!list) return;

    if (list.chars.includes(state.selectedChar)) {
      state.kanjiLists = removeKanjiFromList(state.kanjiLists, listId, state.selectedChar);
    } else {
      const { lists } = addKanjiToList(state.kanjiLists, listId, [state.selectedChar]);
      state.kanjiLists = lists;
    }
    persistLists();
    if (state.activeSection === 'lists') {
      renderListsSection();
    }
    updateNavButtons();
  });

  els.popoverNewListForm?.addEventListener('submit', (e) => {
    e.preventDefault();
    const name = els.popoverNewListInput.value.trim();
    if (!name || !state.selectedChar) return;
    const { lists } = createKanjiList(state.kanjiLists, name, [state.selectedChar]);
    state.kanjiLists = lists;
    els.popoverNewListInput.value = '';
    persistLists();
    if (state.activeSection === 'lists') {
      renderListsSection();
    }
  });

  els.stageModeTabs.addEventListener('click', (e) => {
    const tab = e.target.closest('.stage-mode-tab');
    if (!tab || tab.dataset.mode === state.stageMode) return;
    setStageMode(tab.dataset.mode);
  });

  if (els.btnStageFullscreen) {
    els.btnStageFullscreen.addEventListener('click', () => {
      setStageFullscreen(!state.stageFullscreen);
    });
  }

  els.btnPracticeHint.addEventListener('click', () => practice.showHint());
  els.practiceGuideTabs.addEventListener('click', (e) => {
    const tab = e.target.closest('.guide-slider-tab');
    if (!tab) return;
    practice.setGuideMode(tab.dataset.guide);
  });
  els.btnPracticeReset.addEventListener('click', () => {
    animator.clear();
    practice.reset();
  });

  els.stageFrame.addEventListener('click', () => {
    if (!animator.total && state.selectedChar) {
      selectKanji(state.selectedChar, { updateHash: false });
      return;
    }
    if (state.stageMode === 'practice') return;
    if (state.lockedComponentKey) {
      state.lockedComponentKey = null;
      els.detailVgComponents.querySelectorAll('.comp-item.is-locked')
        .forEach((el) => el.classList.remove('is-locked'));
      animator.highlightStrokes([], '');
    }
    animator.replay();
  });

  els.btnPlay.addEventListener('click', () => animator.togglePlay());
  els.btnPrevStroke.addEventListener('click', () => animator.stepPrev());
  els.btnNextStroke.addEventListener('click', () => animator.stepNext());

  els.btnSpeed.addEventListener('click', () => {
    const nextIdx = (SPEEDS.indexOf(animator.speed) + 1) % SPEEDS.length;
    animator.setSpeed(SPEEDS[nextIdx]);
  });

  els.btnNumbers.addEventListener('click', () => {
    animator.setShowNumbers(!animator.showNumbers);
  });

  // Delegated component Filter / Open buttons inside inspector
  els.inspectorBody.addEventListener('click', (e) => {
    const filterBtn = e.target.closest('[data-filter-comp]');
    if (filterBtn) {
      const glyph = filterBtn.dataset.filterComp;
      setActiveSection('browse');
      addComponentFilter(glyph, glyph);
      return;
    }

    const openBtn = e.target.closest('[data-open-kanji]');
    if (openBtn) {
      selectKanji(openBtn.dataset.openKanji);
      return;
    }

    const kradChip = e.target.closest('.krad-chip');
    if (kradChip) {
      setActiveSection('browse');
      addComponentFilter(kradChip.dataset.kradRaw, kradChip.dataset.kradDisplay);
    }
  });

  // About / Offline Sync dialog
  els.btnAbout.addEventListener('click', () => {
    if (typeof els.aboutDialog.showModal === 'function') {
      els.aboutDialog.showModal();
    }
  });
  els.btnCloseAbout.addEventListener('click', () => els.aboutDialog.close());
  els.aboutDialog.addEventListener('click', (e) => {
    if (e.target === els.aboutDialog) els.aboutDialog.close();
  });
  els.btnOfflineSync.addEventListener('click', downloadAllForOffline);

  // Settings & Guided AI API Key Setup dialog
  if (els.btnSettings && els.settingsDialog) {
    els.btnSettings.addEventListener('click', openSettingsDialog);
    els.btnCloseSettings.addEventListener('click', closeSettingsDialog);
    els.settingsDialog.addEventListener('click', (e) => {
      if (e.target === els.settingsDialog) closeSettingsDialog();
    });

    els.aiVendorGrid?.addEventListener('click', (e) => {
      const card = e.target.closest('.vendor-card');
      if (!card) return;
      cancelPendingModelFetch();
      state.aiConfig.provider = card.dataset.vendor;
      state.aiCustomModelMode = false;
      saveAiConfig(state.aiConfig);
      setAiSettingsStatus('');
      syncAiSettingsUI();
      if (getActiveProviderState(state.aiConfig).hasAuth) {
        scheduleAutoFetchAiModels({ immediate: true });
      }
    });

    els.aiBaseUrl?.addEventListener('input', () => {
      state.aiConfig.customBaseUrl = els.aiBaseUrl.value.trim();
      delete state.fetchedModelsByProvider.custom;
      delete state.fetchedModelsKeyByProvider.custom;
      delete state.failedModelsKeyByProvider.custom;
      if (!getActiveProviderState(state.aiConfig).hasAuth) {
        cancelPendingModelFetch();
        state.aiConfig.models.custom = '';
        state.aiCustomModelMode = false;
      }
      saveAiConfig(state.aiConfig);
      setAiSettingsStatus('');
      syncAiSettingsUI();
      if (getActiveProviderState(state.aiConfig).hasAuth) {
        scheduleAutoFetchAiModels({ immediate: false });
      }
    });

    els.aiCustomNoKey?.addEventListener('change', () => {
      state.aiConfig.customLocalNoKey = els.aiCustomNoKey.checked;
      delete state.fetchedModelsKeyByProvider.custom;
      delete state.failedModelsKeyByProvider.custom;
      if (!getActiveProviderState(state.aiConfig).hasAuth) {
        cancelPendingModelFetch();
        state.aiConfig.models.custom = '';
        state.aiCustomModelMode = false;
      }
      saveAiConfig(state.aiConfig);
      setAiSettingsStatus('');
      syncAiSettingsUI();
      if (getActiveProviderState(state.aiConfig).hasAuth) {
        scheduleAutoFetchAiModels({ immediate: true });
      }
    });

    els.aiApiKey?.addEventListener('input', () => {
      const p = state.aiConfig.provider;
      state.aiConfig.apiKeys[p] = els.aiApiKey.value.trim();
      delete state.fetchedModelsKeyByProvider[p];
      delete state.failedModelsKeyByProvider[p];
      const ps = getActiveProviderState(state.aiConfig);
      if (!ps.hasAuth) {
        cancelPendingModelFetch();
        state.aiConfig.models[p] = '';
        delete state.fetchedModelsByProvider[p];
        state.aiCustomModelMode = false;
      }
      saveAiConfig(state.aiConfig);
      setAiSettingsStatus('');
      syncAiSettingsUI();
      if (ps.hasAuth) {
        scheduleAutoFetchAiModels({ immediate: false });
      }
    });

    els.aiApiKey?.addEventListener('paste', () => {
      setTimeout(() => {
        if (getActiveProviderState(state.aiConfig).hasAuth) {
          scheduleAutoFetchAiModels({ immediate: true });
        }
      }, 0);
    });

    els.btnAiToggleKey?.addEventListener('click', () => {
      const hidden = els.aiApiKey.type === 'password';
      els.aiApiKey.type = hidden ? 'text' : 'password';
      els.btnAiToggleKey.textContent = hidden ? 'Hide' : 'Show';
      els.btnAiToggleKey.setAttribute('aria-pressed', String(hidden));
    });

    els.btnAiRemoveKey?.addEventListener('click', handleRemoveAiKeys);

    els.aiModelSelect?.addEventListener('change', () => {
      const val = els.aiModelSelect.value;
      if (val === CUSTOM_MODEL_OPTION) {
        state.aiCustomModelMode = true;
        renderAiModelSelect(state.aiConfig.provider);
        els.aiModelCustom?.focus();
        els.aiModelCustom?.select();
        return;
      }
      state.aiCustomModelMode = false;
      const p = state.aiConfig.provider;
      state.aiConfig.models[p] = val;
      saveAiConfig(state.aiConfig);
      syncAiSettingsUI();
    });

    els.aiModelCustom?.addEventListener('input', () => {
      const p = state.aiConfig.provider;
      state.aiConfig.models[p] = els.aiModelCustom.value.trim();
      saveAiConfig(state.aiConfig);
      syncAiSettingsUI();
    });

    els.btnAiFetchModels?.addEventListener('click', () => handleFetchAiModels({ force: true }));

    els.btnSettingsTryScan?.addEventListener('click', () => {
      closeSettingsDialog();
      openScanDialog({ targetListId: state.activeSection === 'lists' ? state.activeListId : null });
    });
  }

  // Extract Kanji from Image (BYOK Vision AI) dialog
  if (els.scanDialog) {
    els.btnCloseScan.addEventListener('click', closeScanDialog);
    els.scanDialog.addEventListener('click', (e) => {
      if (e.target === els.scanDialog) closeScanDialog();
    });
    els.scanDialog.addEventListener('cancel', () => {
      if (state.scanAbortController) {
        state.scanAbortController.abort();
        state.scanAbortController = null;
        setScanBusy(false);
      }
    });

    els.btnScanOpenSettings?.addEventListener('click', () => {
      closeScanDialog();
      openSettingsDialog();
    });

    els.scanDropzone.addEventListener('click', () => els.scanFileInput.click());
    els.btnScanChangeImg.addEventListener('click', () => els.scanFileInput.click());

    els.scanFileInput.addEventListener('change', () => {
      const file = els.scanFileInput.files?.[0];
      if (file) handleScanFile(file);
      els.scanFileInput.value = '';
    });

    // Drag & drop image onto dropzone or dialog body
    ['dragenter', 'dragover'].forEach((evName) => {
      els.scanDialog.addEventListener(evName, (e) => {
        e.preventDefault();
        els.scanDropzone.classList.add('is-dragover');
      });
    });
    els.scanDialog.addEventListener('dragleave', (e) => {
      e.preventDefault();
      if (!e.relatedTarget || !els.scanDialog.contains(e.relatedTarget)) {
        els.scanDropzone.classList.remove('is-dragover');
      }
    });
    els.scanDialog.addEventListener('drop', (e) => {
      e.preventDefault();
      els.scanDropzone.classList.remove('is-dragover');
      const file = e.dataTransfer?.files?.[0];
      if (file) handleScanFile(file);
    });

    // Paste screenshot directly while Scan dialog is open
    document.addEventListener('paste', (e) => {
      if (!els.scanDialog.open) return;
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of items) {
        if (item.type && item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) {
            e.preventDefault();
            handleScanFile(file);
            return;
          }
        }
      }
    });

    els.btnScanExtract.addEventListener('click', runScanExtraction);
    els.btnScanCancel.addEventListener('click', () => {
      if (state.scanAbortController) {
        state.scanAbortController.abort();
        state.scanAbortController = null;
        setScanBusy(false);
      }
    });
    els.btnScanApplyGrid.addEventListener('click', applyScannedKanjiToGrid);

    // Switch active target list for per-kanji + / ✓ buttons and Add All
    els.scanTargetSelect?.addEventListener('change', () => {
      state.scanTargetListId = els.scanTargetSelect.value || null;
      if (els.scanSaveFeedback) els.scanSaveFeedback.hidden = true;
      if (state.scanResult) {
        renderScanResults(state.scanResult);
      }
    });

    // Toggle inline "+ New" list creation form
    els.btnScanToggleNewList?.addEventListener('click', () => {
      if (!els.scanSaveListPanel) return;
      const willOpen = els.scanSaveListPanel.hidden;
      els.scanSaveListPanel.hidden = !willOpen;
      els.btnScanToggleNewList.setAttribute('aria-expanded', String(willOpen));
      if (els.scanSaveFeedback) els.scanSaveFeedback.hidden = true;
      if (willOpen) {
        els.scanSaveNewInput?.focus();
      }
    });

    // Add all remaining extracted Jōyō kanji to the active target list
    els.btnScanSaveList?.addEventListener('click', () => {
      const joyo = getScanJoyoKanji();
      if (joyo.length === 0) return;

      const target = ensureScanTargetList();
      const { lists } = addKanjiToList(state.kanjiLists, target.id, joyo);
      state.kanjiLists = lists;
      persistLists();
      if (state.activeSection === 'lists') {
        renderListsSection();
      }
    });

    // Create a new list and select it as the active scan target
    els.scanSaveNewForm?.addEventListener('submit', (e) => {
      e.preventDefault();
      const name = els.scanSaveNewInput.value.trim();
      if (!name) return;
      const { list, lists } = createKanjiList(state.kanjiLists, name, []);
      state.kanjiLists = lists;
      state.scanTargetListId = list.id;
      els.scanSaveNewInput.value = '';
      if (els.scanSaveListPanel) els.scanSaveListPanel.hidden = true;
      els.btnScanToggleNewList?.setAttribute('aria-expanded', 'false');
      persistLists();
      if (state.activeSection === 'lists') {
        renderListsSection();
      }
    });

    // Per-kanji + / ✓ toggle button OR inspect kanji glyph
    els.scanKanjiGrid.addEventListener('click', (e) => {
      const toggleBtn = e.target.closest('[data-scan-toggle-char]');
      if (toggleBtn) {
        e.stopPropagation();
        toggleScanKanjiInTargetList(toggleBtn.dataset.scanToggleChar);
        return;
      }
      const chip = e.target.closest('[data-scan-open]');
      if (!chip) return;
      const char = chip.dataset.scanOpen;
      closeScanDialog();
      selectKanji(char);
    });
  }

  // Draw to Find Kanji dialog (Instant Offline KanjiVG + Optional Vision AI)
  if (els.btnDrawSearch && els.drawDialog && els.drawPad) {
    els.btnDrawSearch.addEventListener('click', openDrawDialog);
    els.btnCloseDraw?.addEventListener('click', closeDrawDialog);
    els.drawDialog.addEventListener('click', (e) => {
      if (e.target === els.drawDialog) closeDrawDialog();
    });
    els.drawDialog.addEventListener('cancel', () => {
      abortDrawAiRequest();
      state.drawActivePointerId = null;
      state.drawActivePoints = [];
      if (els.drawActivePath) els.drawActivePath.setAttribute('d', '');
    });

    const cancelDrawStroke = (e) => {
      if (state.drawActivePointerId !== e.pointerId) return;
      state.drawActivePointerId = null;
      state.drawActivePoints = [];
      if (els.drawActivePath) els.drawActivePath.setAttribute('d', '');
      try {
        els.drawPad.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore if capture was already released
      }
    };

    const finishDrawStroke = (e) => {
      if (state.drawActivePointerId !== e.pointerId) return;
      const pts = state.drawActivePoints;
      state.drawActivePointerId = null;
      state.drawActivePoints = [];
      if (els.drawActivePath) els.drawActivePath.setAttribute('d', '');
      try {
        els.drawPad.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore if capture was already released
      }

      if (pts.length === 0) return;
      abortDrawAiRequest();
      showDrawError('');
      state.drawStrokes.push(pts);
      const pathEl = document.createElementNS(DRAW_SVG_NS, 'path');
      pathEl.setAttribute('class', 'draw-stroke-path');
      pathEl.setAttribute('d', drawPointsToPathD(pts));
      els.drawStrokesLayer?.appendChild(pathEl);
      updateDrawToolbar();
      runOfflineDrawRecognition();
    };

    els.drawPad.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      e.preventDefault();
      window.getSelection?.()?.removeAllRanges?.();
      state.drawActivePointerId = e.pointerId;
      const pt = getDrawSvgPoint(e);
      state.drawActivePoints = [pt];
      if (els.drawActivePath) {
        els.drawActivePath.setAttribute('d', drawPointsToPathD(state.drawActivePoints));
      }
      try {
        els.drawPad.setPointerCapture(e.pointerId);
      } catch {
        // Ignore capture errors on synthetic events
      }
    });

    els.drawPad.addEventListener('pointermove', (e) => {
      if (state.drawActivePointerId !== e.pointerId) return;
      e.preventDefault();
      const pt = getDrawSvgPoint(e);
      const prev = state.drawActivePoints[state.drawActivePoints.length - 1];
      if (!prev || Math.hypot(pt.x - prev.x, pt.y - prev.y) >= 2.2) {
        state.drawActivePoints.push(pt);
        if (els.drawActivePath) {
          els.drawActivePath.setAttribute('d', drawPointsToPathD(state.drawActivePoints));
        }
      }
    });

    els.drawPad.addEventListener('pointerup', finishDrawStroke);
    els.drawPad.addEventListener('pointercancel', cancelDrawStroke);

    els.btnDrawUndo?.addEventListener('click', undoDrawStroke);
    els.btnDrawClear?.addEventListener('click', clearDrawCanvas);
    els.btnDrawAi?.addEventListener('click', runDrawAiRecognition);

    els.drawCandidates?.addEventListener('click', (e) => {
      const chip = e.target.closest('[data-draw-pick]');
      if (!chip) return;
      const char = chip.dataset.drawPick;
      clearDrawCanvas();
      closeDrawDialog();
      selectKanji(char);
    });
  }

  // Dismiss floating popovers / drawers on outside pointerdown
  document.addEventListener('pointerdown', (e) => {
    const target = e.target;
    if (!(target instanceof Element)) return;

    if (
      state.batchListPopoverOpen &&
      !target.closest('#batch-list-popover, #btn-batch-add-list')
    ) {
      setBatchListPopoverOpen(false);
    }

    if (
      state.pickerOpen &&
      !target.closest('#component-picker, #btn-component-picker')
    ) {
      closeComponentPicker();
    }
  });

  // Dismiss in-flow panels on click (not pointerdown) so collapsing them
  // does not shift elements beneath them before pointerup fires click.
  document.addEventListener('click', (e) => {
    const target = e.target;
    if (!(target instanceof Element)) return;
    const path = typeof e.composedPath === 'function' ? e.composedPath() : [];
    const isWithin = (...nodes) =>
      nodes.some((node) => node && (node.contains(target) || path.includes(node)));

    if (
      state.inspectorListsOpen &&
      !isWithin(els.inspectorListsPopover, els.btnInspectorLists)
    ) {
      setInspectorListsOpen(false);
    }

    if (
      els.listSettingsPanel &&
      !els.listSettingsPanel.hidden &&
      !isWithin(els.listSettingsPanel, els.btnListSettings)
    ) {
      setListSettingsOpen(false);
    }
  });

  // Keyboard shortcuts
  document.addEventListener('keydown', (e) => {
    const activeEl = document.activeElement;
    const tag = activeEl?.tagName;
    const isTyping = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
    const isInteractiveFocus = Boolean(
      activeEl instanceof Element &&
      activeEl.closest('button, a, [role="button"], [role="tab"], [role="radio"], [tabindex="0"], summary')
    );
    const modalOpen =
      els.aboutDialog.open ||
      Boolean(els.scanDialog?.open) ||
      Boolean(els.drawDialog?.open) ||
      Boolean(els.gradeBatchDialog?.open) ||
      Boolean(els.settingsDialog?.open);

    if (e.key === '/' && !isTyping && !modalOpen && state.activeSection === 'browse') {
      e.preventDefault();
      els.searchInput.focus();
      els.searchInput.select();
      return;
    }

    if (e.key === 'Escape') {
      if (els.gradeBatchDialog?.open) {
        closeGradeBatchDialog();
      } else if (els.settingsDialog?.open) {
        closeSettingsDialog();
      } else if (els.drawDialog?.open) {
        closeDrawDialog();
      } else if (els.scanDialog?.open) {
        closeScanDialog();
      } else if (els.aboutDialog.open) {
        els.aboutDialog.close();
      } else if (state.stageFullscreen) {
        setStageFullscreen(false);
      } else if (state.pickerOpen) {
        closeComponentPicker();
      } else if (state.batchListPopoverOpen) {
        setBatchListPopoverOpen(false);
      } else if (state.batchMode) {
        setBatchMode(false);
      } else if (state.inspectorListsOpen) {
        setInspectorListsOpen(false);
      } else if (state.selectedChar) {
        closeInspector();
      } else if (els.listSettingsPanel && !els.listSettingsPanel.hidden) {
        setListSettingsOpen(false);
      } else if (els.listCreateForm && !els.listCreateForm.hidden) {
        showCreateListForm(false);
      } else if (els.listAddTypeWrap && !els.listAddTypeWrap.hidden) {
        setListAddTypeOpen(false);
      } else if (document.activeElement === els.searchInput) {
        els.searchInput.blur();
      }
      return;
    }

    if (isTyping || modalOpen || !state.selectedChar) return;

    if ((e.key === 'f' || e.key === 'F') && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      setStageFullscreen(!state.stageFullscreen);
    } else if ((e.key === 'l' || e.key === 'L') && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      toggleKanjiLearned(state.selectedChar);
    } else if ((e.key === 'b' || e.key === 'B') && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      toggleKanjiBookmarked(state.selectedChar);
    } else if (e.key === ' ' && !isInteractiveFocus) {
      e.preventDefault();
      if (state.stageMode === 'practice') {
        practice.showHint();
      } else {
        animator.togglePlay();
      }
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      stepKanji(-1);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      stepKanji(1);
    }
  });

  // PWA install prompt
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    els.btnInstall.hidden = false;
  });

  els.btnInstall.addEventListener('click', async () => {
    if (!deferredInstallPrompt) return;
    deferredInstallPrompt.prompt();
    await deferredInstallPrompt.userChoice;
    deferredInstallPrompt = null;
    els.btnInstall.hidden = true;
  });

  window.addEventListener('appinstalled', () => {
    els.btnInstall.hidden = true;
    deferredInstallPrompt = null;
  });

  // Handle hash navigation
  window.addEventListener('hashchange', () => {
    const hashChar = safeDecodeHash();
    if (hashChar) {
      selectKanji(hashChar, { updateHash: false });
    } else if (state.selectedChar) {
      closeInspector();
    }
  });

  // Light / Dark theme toggle (Shōnen Print light & dark palettes)
  const applyTheme = (theme, { persist = false } = {}) => {
    const isDark = theme === 'dark';
    document.documentElement.dataset.theme = isDark ? 'dark' : 'light';
    if (els.iconThemeDark) els.iconThemeDark.toggleAttribute('hidden', isDark);
    if (els.iconThemeLight) els.iconThemeLight.toggleAttribute('hidden', !isDark);
    if (els.btnThemeToggle) {
      els.btnThemeToggle.setAttribute(
        'aria-label',
        isDark ? 'Switch to light theme' : 'Switch to dark theme'
      );
      els.btnThemeToggle.title = isDark ? 'Switch to light theme' : 'Switch to dark theme';
    }
    if (els.metaThemeColor) {
      els.metaThemeColor.setAttribute('content', isDark ? '#14130F' : '#FDF9F1');
    }
    if (persist) {
      try {
        localStorage.setItem('zukanji_theme_v1', isDark ? 'dark' : 'light');
      } catch {
        // Ignore storage errors
      }
    }
  };

  const initialTheme = document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
  applyTheme(initialTheme, { persist: false });

  els.btnThemeToggle?.addEventListener('click', () => {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    applyTheme(next, { persist: true });
  });

  // Initial sync of gated AI buttons, status filters, and custom lists badge
  renderListsNavBadge();
  syncStatusFilterPills();
  syncAiSettingsUI();
}

function scheduleServiceWorkerRegistration() {
  if (!('serviceWorker' in navigator)) return;

  // Register SW on HTTPS deployments for full offline PWA support.
  // On local HTTP dev/preview servers, unregister any stale SW so updates
  // are always fresh and local proxy tunnels never hit SW fetch conflicts.
  if (location.protocol !== 'https:') {
    navigator.serviceWorker.getRegistrations()
      .then((regs) => Promise.all(regs.map((r) => r.unregister())))
      .catch(() => {});
    return;
  }

  const register = () => {
    navigator.serviceWorker.register('./sw.js').catch((err) => {
      console.warn('Service worker registration failed:', err);
    });
  };
  // Defer registration until after initial grid has painted so it never competes with startup
  if ('requestIdleCallback' in window) {
    requestIdleCallback(register, { timeout: 2000 });
  } else {
    setTimeout(register, 1200);
  }
}

async function initLoad() {
  showSkeletons(28);
  els.resultCount.textContent = 'Loading…';

  try {
    // Load only meta (~2.4 KB gz) + Grade 1 (~5.1 KB gz) in parallel for instant startup
    const [metaPayload, g1Items] = await Promise.all([
      cachedFetchJson('data/meta.json'),
      cachedFetchJson('data/chunks/g1.json'),
    ]);

    state.meta = metaPayload.meta;
    state.radicals = metaPayload.radicals || {};
    state.componentsCatalog = (metaPayload.components || []).map(([raw, display, strokes, label]) => ({
      raw,
      display,
      strokes,
      label,
    }));
    state.allCharsList = Array.from(metaPayload.chars || '');
    state.allCharsSet = new Set(state.allCharsList);
    state.chunksManifest = metaPayload.meta.chunks || [];
    state.strokeShardCount = metaPayload.meta.strokeShards || 64;
    buildGradeCharsMap();
    syncSettingsProgressSummary();

    const g1Meta = state.chunksManifest.find((c) => c.id === 'g1') || { id: 'g1', offset: 0 };
    registerChunkItems(g1Meta, g1Items);

    const versionParts = [
      `KANJIDIC2 ${state.meta.kanjidic2Date || state.meta.kanjidic2Version}`,
      state.meta.kanjivgVersion,
    ];
    if (state.meta.jmdictDate) {
      versionParts.push(`JMdict ${state.meta.jmdictDate}`);
    }
    els.dialogVersion.textContent = `Data: ${versionParts.join(' · ')}`;

    applyFiltersAndSort();

    // Register SW only after first paint is done
    scheduleServiceWorkerRegistration();

    // Open kanji from URL hash if provided
    const initialChar = safeDecodeHash();
    if (initialChar) {
      selectKanji(initialChar, { updateHash: false });
    }
  } catch (err) {
    console.error('Failed to initialize ZuKanji:', err);
    els.grid.innerHTML = '';
    els.resultCount.textContent = 'Offline';
    els.errorCopy.textContent = 'Could not fetch initial kanji data. Check your connection and retry.';
    els.errorState.hidden = false;
  }
}

bindEvents();
initLoad();
