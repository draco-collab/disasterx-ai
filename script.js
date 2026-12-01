/**
 * DISASTERX AI — Main Tactical Command Centre Controller (Pure ES6+ JavaScript)
 * ISRO-DMSP & NavIC (IRNSS) Aligned · Zero External API Keys · Zero innerHTML Sinks
 *
 * Modular Architecture:
 *  - SecurityGuard: Input clamping, file MIME/size validation, XSS sanitization, safe DOM builders
 *  - NavICTelemetry: NavIC (IRNSS) datum management, UTC/IST formatting, flight-path anchoring
 *  - GeoProjection: Pinhole camera projection, GSD, <=10m accuracy gate, Leaflet GIS layer sync
 *  - AgentPipeline: 5-agent sequential orchestration with aria-live status updates
 *  - ExportManager: RFC-7946 GeoJSON & formula-safe RFC-4180 CSV generation & download
 *  - DiagnosticsRunner: 12-assertion unit & integration self-diagnostics (window.runDisasterXTests)
 */

import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import Chart from 'chart.js/auto';
import { createIcons, icons } from 'lucide';

import {
  STORAGE_KEY,
  DETECTION_CLASSES,
  DAMAGE_TIERS,
  DEFAULT_NAVIC_TELEMETRY,
  SecurityGuard,
  NavICTelemetry,
  GeoProjection,
  AgentPipeline,
  ExportManager,
  createSampleFloodScenario,
  createEmptyState,
} from './src/core.js';

import {
  drawAerialScene,
  drawCachedAerialVideoFrame,
  generateAerialSceneDataUrl,
} from './src/scenes.js';

/* ==========================================================================
   Safe DOM Construction Helpers (Zero innerHTML Sinks)
   ========================================================================== */

/**
 * Create a DOM element with attributes, safe textContent, and child nodes.
 * Never uses innerHTML.
 * @param {string} tag
 * @param {Record<string, string|number|boolean>} [attrs]
 * @param {...(Node|string|null|undefined)} children
 * @returns {HTMLElement}
 */
function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, val] of Object.entries(attrs)) {
    if (val === undefined || val === null || val === false) continue;
    if (key === 'className') node.className = String(val);
    else if (key === 'text') node.textContent = String(val);
    else if (key === 'style' && typeof val === 'string') node.style.cssText = val;
    else if (key.startsWith('data-')) node.setAttribute(key, String(val));
    else node.setAttribute(key, String(val));
  }
  for (const child of children) {
    if (child === null || child === undefined) continue;
    if (typeof child === 'string') node.appendChild(document.createTextNode(child));
    else node.appendChild(child);
  }
  return node;
}

/**
 * Remove all child nodes from an element safely without innerHTML.
 * @param {Element|null} parent
 */
function clearNode(parent) {
  if (!parent) return;
  while (parent.firstChild) {
    parent.removeChild(parent.firstChild);
  }
}

/**
 * Create a debounced wrapper that delays invocation by `waitMs`.
 * @template {(...args: any[]) => void} T
 * @param {T} fn
 * @param {number} waitMs
 * @returns {T}
 */
function debounce(fn, waitMs = 150) {
  let timerId = null;
  return /** @type {any} */ ((...args) => {
    if (timerId !== null) clearTimeout(timerId);
    timerId = setTimeout(() => {
      timerId = null;
      fn(...args);
    }, waitMs);
  });
}

/**
 * Build a safe HTMLElement popup body for Leaflet markers/overlays.
 * @param {string} title
 * @param {Array<string>} lines
 * @param {string} [metaLine]
 * @returns {HTMLElement}
 */
function createLeafletPopupNode(title, lines, metaLine = '') {
  const box = el('div');
  box.appendChild(el('div', { className: 'popup-title', text: SecurityGuard.sanitizeText(title, 120) }));
  for (const line of lines) {
    box.appendChild(el('div', { text: SecurityGuard.sanitizeText(line, 180) }));
  }
  if (metaLine) {
    box.appendChild(el('div', { className: 'popup-meta', text: SecurityGuard.sanitizeText(metaLine, 180) }));
  }
  return box;
}

/* ==========================================================================
   Cached Startup DOM Registry (Efficiency)
   ========================================================================== */

/** @type {Record<string, any>} */
let DOM = {};

function cacheDomElements() {
  const byId = (id) => document.getElementById(id);
  return {
    appShell: byId('appShell'),
    mobileMenuBtn: byId('mobileMenuBtn'),
    sidebarBackdrop: byId('sidebarBackdrop'),
    toastRegion: byId('toastRegion'),
    navItems: Array.from(document.querySelectorAll('.nav-item')),
    viewPanels: Array.from(document.querySelectorAll('.view-panel')),
    jumpButtons: Array.from(document.querySelectorAll('[data-jump-view]')),

    // Topbar
    topEdgeStatus: byId('topEdgeStatus'),
    topGeorefValue: byId('topGeorefValue'),
    topGeorefBadge: byId('topGeorefBadge'),
    loadSampleBtn: byId('loadSampleBtn'),
    emptyLoadSampleBtn: byId('emptyLoadSampleBtn'),
    runDiagnosticsBtn: byId('runDiagnosticsBtn'),
    resetDataBtn: byId('resetDataBtn'),

    // Overview
    overviewMissionSubtitle: byId('overviewMissionSubtitle'),
    overviewEmptyBanner: byId('overviewEmptyBanner'),
    kpiTotalDetections: byId('kpiTotalDetections'),
    kpiClassBreakdown: byId('kpiClassBreakdown'),
    kpiPersons: byId('kpiPersons'),
    kpiSevere: byId('kpiSevere'),
    kpiModerateSummary: byId('kpiModerateSummary'),
    kpiGeorefError: byId('kpiGeorefError'),
    kpiGeorefTarget: byId('kpiGeorefTarget'),
    kpiGsdSummary: byId('kpiGsdSummary'),
    damageDoughnutCanvas: byId('damageDoughnutCanvas'),
    sectorBarCanvas: byId('sectorBarCanvas'),
    damageTierSummary: byId('damageTierSummary'),
    overviewDetectionTbody: byId('overviewDetectionTbody'),

    // Data Ingestion
    preImageBadge: byId('preImageBadge'),
    preImageMeta: byId('preImageMeta'),
    preImagePreview: byId('preImagePreview'),
    preImageInput: byId('preImageInput'),
    postImageBadge: byId('postImageBadge'),
    postImageMeta: byId('postImageMeta'),
    postImagePreview: byId('postImagePreview'),
    postImageInput: byId('postImageInput'),
    uavVideoBadge: byId('uavVideoBadge'),
    uavVideoMeta: byId('uavVideoMeta'),
    uavVideoPreview: byId('uavVideoPreview'),
    uavVideoInput: byId('uavVideoInput'),
    geoCsvBadge: byId('geoCsvBadge'),
    geoCsvMeta: byId('geoCsvMeta'),
    geoCsvPreview: byId('geoCsvPreview'),
    geoCsvInput: byId('geoCsvInput'),
    downloadSampleCsvBtn: byId('downloadSampleCsvBtn'),
    compareStage: byId('compareStage'),
    compareBeforeCanvas: byId('compareBeforeCanvas'),
    compareAfterCanvas: byId('compareAfterCanvas'),
    compareBeforeClip: byId('compareBeforeClip'),
    compareDivider: byId('compareDivider'),
    compareSplitReadout: byId('compareSplitReadout'),
    compareRangeSlider: byId('compareRangeSlider'),

    // AI Vision & Video Lab
    visionModeBtns: Array.from(document.querySelectorAll('[data-vision-mode]')),
    visionStageTitle: byId('visionStageTitle'),
    visionStageSubtitle: byId('visionStageSubtitle'),
    visionImageViewport: byId('visionImageViewport'),
    visionVideoViewport: byId('visionVideoViewport'),
    visionImageCanvas: byId('visionImageCanvas'),
    uavVideoElement: byId('uavVideoElement'),
    uavSyntheticVideoCanvas: byId('uavSyntheticVideoCanvas'),
    uavVideoOverlayCanvas: byId('uavVideoOverlayCanvas'),
    runEdgeInferenceBtn: byId('runEdgeInferenceBtn'),
    videoPlayPauseBtn: byId('videoPlayPauseBtn'),
    videoPlayPauseLabel: byId('videoPlayPauseLabel'),
    videoScrubSlider: byId('videoScrubSlider'),
    videoTimeReadout: byId('videoTimeReadout'),
    classFilterCbs: Array.from(document.querySelectorAll('.class-filter-cb')),
    countClassPerson: byId('countClassPerson'),
    countClassVehicle: byId('countClassVehicle'),
    countClassBuilding: byId('countClassBuilding'),
    countClassFlood: byId('countClassFlood'),
    confidenceSlider: byId('confidenceSlider'),
    confidenceValueReadout: byId('confidenceValueReadout'),
    visibleCountReadout: byId('visibleCountReadout'),
    feedCountLabel: byId('feedCountLabel'),
    visionDetectionFeed: byId('visionDetectionFeed'),

    // NavIC Georeferencing & GIS Map
    telemetryForm: byId('telemetryForm'),
    telLat: byId('telLat'),
    telLon: byId('telLon'),
    telAlt: byId('telAlt'),
    telNavicTime: byId('telNavicTime'),
    syncNavicTimeBtn: byId('syncNavicTimeBtn'),
    navicUtcIstReadout: byId('navicUtcIstReadout'),
    telYaw: byId('telYaw'),
    telPitch: byId('telPitch'),
    telRoll: byId('telRoll'),
    telFocal: byId('telFocal'),
    telSensor: byId('telSensor'),
    telResW: byId('telResW'),
    telResH: byId('telResH'),
    georefGateBadge: byId('georefGateBadge'),
    accuracyMeanValue: byId('accuracyMeanValue'),
    accuracyGsdValue: byId('accuracyGsdValue'),
    accuracyBarFill: byId('accuracyBarFill'),
    accuracyBreakdown: byId('accuracyBreakdown'),
    gisMapContainer: byId('gisMapContainer'),
    recenterMapBtn: byId('recenterMapBtn'),
    gisTableCount: byId('gisTableCount'),
    gisLedgerTbody: byId('gisLedgerTbody'),
    layerFlightPath: byId('layerFlightPath'),
    layerDetections: byId('layerDetections'),
    layerFloodZones: byId('layerFloodZones'),
    layerRoads: byId('layerRoads'),
    layerFacilities: byId('layerFacilities'),
    layerOsmToggle: byId('layerOsmToggle'),

    // 5-Agent Pipeline
    executeWorkflowBtn: byId('executeWorkflowBtn'),
    resetAgentsBtn: byId('resetAgentsBtn'),
    pipelineSummaryText: byId('pipelineSummaryText'),
    pipelineTimestamp: byId('pipelineTimestamp'),
    pipelineProgressFill: byId('pipelineProgressFill'),
    agentGrid: byId('agentGrid'),

    // Response & Export
    downloadGeoJsonBtn: byId('downloadGeoJsonBtn'),
    downloadCsvBtn: byId('downloadCsvBtn'),
    toggleExportPreviewBtn: byId('toggleExportPreviewBtn'),
    responseCardsGrid: byId('responseCardsGrid'),
    exportPreviewPanel: byId('exportPreviewPanel'),
    exportCodePreview: byId('exportCodePreview'),
    previewFmtBtns: Array.from(document.querySelectorAll('[data-preview-fmt]')),

    // Self-Diagnostics Modal
    diagnosticsModal: byId('diagnosticsModal'),
    diagKpiStrip: byId('diagKpiStrip'),
    diagResultsList: byId('diagResultsList'),
    closeDiagnosticsBtn: byId('closeDiagnosticsBtn'),
    closeDiagnosticsFooterBtn: byId('closeDiagnosticsFooterBtn'),
    rerunDiagnosticsBtn: byId('rerunDiagnosticsBtn'),
  };
}

/* ==========================================================================
   Application State & Runtime Handles
   ========================================================================== */

let state = loadInitialState();
let activeView = 'overview';
let visionMode = 'image';
let confidenceThreshold = 0.5;
const enabledClasses = new Set(DETECTION_CLASSES.map((c) => c.id));
let exportPreviewFormat = 'geojson';
let comparePercent = 50;

const loadedImages = { pre: null, post: null };

let damageDoughnutChart = null;
let sectorBarChart = null;

let gisMap = null;
const gisLayers = {
  offlineBase: null,
  osmBase: null,
  flightPath: null,
  detections: null,
  floodZones: null,
  roads: null,
  facilities: null,
};

let scanAnimationProgress = null;
let isVideoPlaying = false;
let videoTimeSec = 0;
let videoDurationSec = 20;
let videoLastTs = 0;
let videoTimerId = null;
let workflowRunning = false;
let workflowTimers = [];

const EXTRA_INFERENCE_POOL = [
  {
    class: 'Person',
    confidence: 0.91,
    bboxNorm: [0.35, 0.44, 0.044, 0.072],
    damage_tier: 'Severe Damage',
    sector: 'Sector A (Riverfront)',
    note: 'Edge sweep detected stranded occupant near embankment wall [SIMULATED]',
  },
  {
    class: 'Vehicle',
    confidence: 0.87,
    bboxNorm: [0.53, 0.68, 0.08, 0.068],
    damage_tier: 'Moderate Damage',
    sector: 'Sector C (NH-37 Link)',
    note: 'Edge sweep detected immobilized recovery jeep in backwater [SIMULATED]',
  },
  {
    class: 'Building',
    confidence: 0.93,
    bboxNorm: [0.39, 0.12, 0.11, 0.12],
    damage_tier: 'Low Damage',
    sector: 'Sector B (Old Market)',
    note: 'Edge sweep detected minor perimeter waterlogging around depot [SIMULATED]',
  },
  {
    class: 'Flood_Affected_Area',
    confidence: 0.94,
    bboxNorm: [0.27, 0.66, 0.24, 0.22],
    damage_tier: 'Severe Damage',
    sector: 'Sector C (NH-37 Link)',
    note: 'Edge sweep detected expanding culvert overflow plume [SIMULATED]',
  },
  {
    class: 'Person',
    confidence: 0.88,
    bboxNorm: [0.68, 0.52, 0.042, 0.07],
    damage_tier: 'Moderate Damage',
    sector: 'Sector B (Old Market)',
    note: 'Edge sweep detected civilian awaiting boat pickup at market steps [SIMULATED]',
  },
  {
    class: 'Building',
    confidence: 0.9,
    bboxNorm: [0.81, 0.66, 0.11, 0.11],
    damage_tier: 'No Visible Damage',
    sector: 'Sector D (East Ward)',
    note: 'Edge sweep confirmed dry warehouse staging structure [SIMULATED]',
  },
];

/* ==========================================================================
   Utility & Persistence Helpers
   ========================================================================== */

function getClassColor(cls) {
  const found = DETECTION_CLASSES.find((c) => c.id === cls);
  return found ? found.color : '#00f0ff';
}

function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatTimeSec(sec) {
  const s = Math.max(0, Number(sec) || 0);
  const mins = Math.floor(s / 60);
  const rem = (s % 60).toFixed(1).padStart(4, '0');
  return `${String(mins).padStart(2, '0')}:${rem}`;
}

function showToast(message) {
  if (!DOM.toastRegion) return;
  const toast = el('div', {
    className: 'toast',
    text: SecurityGuard.sanitizeText(message, 220),
  });
  DOM.toastRegion.appendChild(toast);
  setTimeout(() => toast.remove(), 3600);
}

function renderIcons() {
  createIcons({ icons });
}

function loadInitialState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && parsed.telemetry) {
        parsed.telemetry = SecurityGuard.clampNavICTelemetry(parsed.telemetry);
        parsed.detections = GeoProjection.georeferenceDetections(
          Array.isArray(parsed.detections) ? parsed.detections : [],
          parsed.telemetry
        );
        if (!Array.isArray(parsed.flightPath) || !parsed.flightPath.length) {
          parsed.flightPath = parsed.scenarioLoaded
            ? NavICTelemetry.buildAnchoredFlightPath(parsed.telemetry)
            : [];
        }
        return parsed;
      }
    }
  } catch {
    // Fallback to clean NavIC sample scenario
  }
  const initial = createSampleFloodScenario();
  persistState(initial);
  return initial;
}

function persistState(targetState = state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(targetState));
  } catch {
    try {
      const compact = {
        ...targetState,
        media: {
          ...targetState.media,
          preImage: targetState.media?.preImage
            ? { ...targetState.media.preImage, dataUrl: null }
            : null,
          postImage: targetState.media?.postImage
            ? { ...targetState.media.postImage, dataUrl: null }
            : null,
          uavVideo: targetState.media?.uavVideo
            ? { ...targetState.media.uavVideo, objectUrl: null }
            : null,
        },
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(compact));
    } catch {
      // Restricted browser storage environment
    }
  }
}

/* ==========================================================================
   Navigation & View Orchestration
   ========================================================================== */

function switchView(viewId) {
  activeView = viewId;

  DOM.navItems.forEach((btn) => {
    const isActive = btn.dataset.view === viewId;
    btn.classList.toggle('active', isActive);
    btn.setAttribute('aria-selected', String(isActive));
  });

  DOM.viewPanels.forEach((panel) => {
    panel.classList.toggle('active', panel.id === `view-${viewId}`);
  });

  closeMobileSidebar();

  if (viewId !== 'vision' && isVideoPlaying) {
    setVideoPlaying(false);
  }

  // Render view-specific heavy surfaces only when active (resource efficiency)
  if (viewId === 'overview') {
    renderCharts();
  } else if (viewId === 'ingestion') {
    renderComparisonCanvases();
  } else if (viewId === 'vision') {
    renderVisionCanvas();
    if (visionMode === 'video') drawVideoFrame(videoTimeSec);
  } else if (viewId === 'gis') {
    ensureGisMap();
    refreshGisLayers();
    setTimeout(() => {
      if (gisMap) gisMap.invalidateSize();
    }, 50);
  } else if (viewId === 'response') {
    renderExportPreview();
  }
}

function closeMobileSidebar() {
  DOM.appShell?.classList.remove('sidebar-open');
  DOM.mobileMenuBtn?.setAttribute('aria-expanded', 'false');
}

/* ==========================================================================
   Global Scenario Actions
   ========================================================================== */

function handleLoadSampleScenario() {
  clearWorkflowTimers();
  loadedImages.pre = null;
  loadedImages.post = null;
  setVideoPlaying(false);
  videoTimeSec = 0;

  if (DOM.uavVideoElement) {
    DOM.uavVideoElement.pause();
    DOM.uavVideoElement.removeAttribute('src');
    DOM.uavVideoElement.classList.add('hidden');
  }
  DOM.uavSyntheticVideoCanvas?.classList.remove('hidden');

  state = createSampleFloodScenario();
  persistState();
  renderAll();
  showToast('Loaded Sample NavIC Flood Scenario (Brahmaputra Basin — 10 simulated detections).');
}

function handleResetDemoData() {
  clearWorkflowTimers();
  loadedImages.pre = null;
  loadedImages.post = null;
  setVideoPlaying(false);
  videoTimeSec = 0;

  if (DOM.uavVideoElement) {
    DOM.uavVideoElement.pause();
    DOM.uavVideoElement.removeAttribute('src');
    DOM.uavVideoElement.classList.add('hidden');
  }

  state = createEmptyState();
  persistState();
  renderAll();
  showToast('Mission records cleared from local storage.');
}

/* ==========================================================================
   Topbar & Command Overview (Module C)
   ========================================================================== */

function renderTopBar() {
  const acc = GeoProjection.estimateAccuracy(state.telemetry);

  if (DOM.topEdgeStatus) {
    DOM.topEdgeStatus.textContent =
      state.detections.length > 0
        ? `Active (${state.detections.length} objects · Sim)`
        : 'Standby (Local Sim)';
  }

  if (DOM.topGeorefValue && DOM.topGeorefBadge) {
    if (state.detections.length > 0 || state.scenarioLoaded) {
      DOM.topGeorefValue.textContent = `${acc.meanErrorM.toFixed(2)}m`;
      DOM.topGeorefBadge.textContent = acc.status;
      DOM.topGeorefBadge.className = `status-tag ${
        acc.status === 'PASS' ? 'status-pass' : 'status-warning'
      }`;
    } else {
      DOM.topGeorefValue.textContent = '—';
      DOM.topGeorefBadge.textContent = 'IDLE';
      DOM.topGeorefBadge.className = 'status-tag';
    }
  }
}

function renderOverview() {
  if (DOM.overviewMissionSubtitle) {
    DOM.overviewMissionSubtitle.textContent = state.missionName;
  }
  DOM.overviewEmptyBanner?.classList.toggle('hidden', state.detections.length > 0);

  const acc = GeoProjection.estimateAccuracy(state.telemetry);
  const dmg = AgentPipeline.summarizeDamage(state.detections);

  let persons = 0;
  let vehicles = 0;
  let buildings = 0;
  let floodAreas = 0;
  for (const d of state.detections) {
    if (d.class === 'Person') persons += 1;
    else if (d.class === 'Vehicle') vehicles += 1;
    else if (d.class === 'Building') buildings += 1;
    else if (d.class === 'Flood_Affected_Area') floodAreas += 1;
  }

  if (DOM.kpiTotalDetections) DOM.kpiTotalDetections.textContent = String(state.detections.length);
  if (DOM.kpiClassBreakdown) {
    DOM.kpiClassBreakdown.textContent = `${persons} Person · ${vehicles} Vehicle · ${buildings} Building · ${floodAreas} Flood`;
  }
  if (DOM.kpiPersons) DOM.kpiPersons.textContent = String(persons);
  if (DOM.kpiSevere) DOM.kpiSevere.textContent = String(dmg['Severe Damage']);
  if (DOM.kpiModerateSummary) {
    DOM.kpiModerateSummary.textContent = `${dmg['Moderate Damage']} Moderate · ${dmg['Low Damage']} Low · ${dmg['No Visible Damage']} None`;
  }

  if (state.detections.length > 0 || state.scenarioLoaded) {
    if (DOM.kpiGeorefError) DOM.kpiGeorefError.textContent = `${acc.meanErrorM.toFixed(2)}m`;
    if (DOM.kpiGeorefTarget) DOM.kpiGeorefTarget.textContent = acc.status;
    if (DOM.kpiGsdSummary) {
      DOM.kpiGsdSummary.textContent = `<= 10.0m gate · GSD ${acc.gsdCmPerPx.toFixed(2)} cm/px`;
    }
  } else {
    if (DOM.kpiGeorefError) DOM.kpiGeorefError.textContent = '—';
    if (DOM.kpiGeorefTarget) DOM.kpiGeorefTarget.textContent = 'target <= 10.0m';
    if (DOM.kpiGsdSummary) DOM.kpiGsdSummary.textContent = 'GSD: — cm/px (NavIC Simulated)';
  }

  // Damage tier summary strip (pure DOM creation)
  if (DOM.damageTierSummary) {
    clearNode(DOM.damageTierSummary);
    const tierColors = {
      'No Visible Damage': '#10b981',
      'Low Damage': '#3b82f6',
      'Moderate Damage': '#f59e0b',
      'Severe Damage': '#ef4444',
    };
    const frag = document.createDocumentFragment();
    for (const tier of DAMAGE_TIERS) {
      frag.appendChild(
        el(
          'div',
          { className: 'tier-stat' },
          el('span', { className: 'tier-stat-label', text: tier }),
          el('span', {
            className: 'tier-stat-val mono',
            style: `color:${tierColors[tier]}`,
            text: String(dmg[tier]),
          })
        )
      );
    }
    DOM.damageTierSummary.appendChild(frag);
  }

  // Overview detection telemetry table (pure DOM creation)
  if (DOM.overviewDetectionTbody) {
    clearNode(DOM.overviewDetectionTbody);
    if (!state.detections.length) {
      DOM.overviewDetectionTbody.appendChild(
        el(
          'tr',
          {},
          el('td', {
            colspan: 9,
            className: 'table-empty',
            text: 'No detections recorded. Click "Load Sample Flood Scenario" or upload mission files.',
          })
        )
      );
    } else {
      const frag = document.createDocumentFragment();
      for (const d of state.detections) {
        const tierClass =
          d.damage_tier === 'Severe Damage'
            ? 'status-critical'
            : d.damage_tier === 'Moderate Damage'
            ? 'status-warning'
            : d.damage_tier === 'Low Damage'
            ? 'status-moderate'
            : 'status-pass';
        const provenance = d.source === 'csv' ? 'User CSV' : 'NavIC Simulated';

        frag.appendChild(
          el(
            'tr',
            {},
            el('td', { className: 'mono', text: d.id }),
            el(
              'td',
              {},
              el('span', {
                className: 'class-text',
                style: `color:${getClassColor(d.class)}`,
                text: d.class,
              })
            ),
            el('td', { className: 'num', text: `${(d.confidence * 100).toFixed(0)}%` }),
            el('td', {}, el('span', { className: `status-tag ${tierClass}`, text: d.damage_tier })),
            el('td', { text: d.sector || 'Unassigned' }),
            el('td', { className: 'num', text: `${Number(d.lat).toFixed(5)}°` }),
            el('td', { className: 'num', text: `${Number(d.lon).toFixed(5)}°` }),
            el('td', { className: 'num', text: `±${Number(d.estimated_accuracy_m).toFixed(2)}m` }),
            el('td', { text: provenance })
          )
        );
      }
      DOM.overviewDetectionTbody.appendChild(frag);
    }
  }

  if (activeView === 'overview') {
    renderCharts();
  }
}

function renderCharts() {
  const dmg = AgentPipeline.summarizeDamage(state.detections);
  const sectors = AgentPipeline.summarizeSectors(state.detections, state.roadSegments);

  if (DOM.damageDoughnutCanvas) {
    const dataVals = DAMAGE_TIERS.map((t) => dmg[t]);
    const hasData = dataVals.some((v) => v > 0);
    const chartData = hasData ? dataVals : [1, 0, 0, 0];
    const chartColors = hasData
      ? ['#10b981', '#3b82f6', '#f59e0b', '#ef4444']
      : ['rgba(148, 163, 184, 0.2)', '#3b82f6', '#f59e0b', '#ef4444'];

    if (!damageDoughnutChart) {
      damageDoughnutChart = new Chart(DOM.damageDoughnutCanvas, {
        type: 'doughnut',
        data: {
          labels: DAMAGE_TIERS,
          datasets: [
            {
              data: chartData,
              backgroundColor: chartColors,
              borderColor: '#111c33',
              borderWidth: 2,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          cutout: '64%',
          plugins: {
            legend: {
              position: 'right',
              labels: {
                color: '#e2e8f0',
                font: { family: "'IBM Plex Sans', sans-serif", size: 12 },
                boxWidth: 12,
                padding: 14,
              },
            },
            tooltip: {
              enabled: true,
              backgroundColor: '#0d1526',
              borderColor: 'rgba(0, 240, 255, 0.35)',
              borderWidth: 1,
            },
          },
        },
      });
    } else {
      damageDoughnutChart.data.datasets[0].data = chartData;
      damageDoughnutChart.data.datasets[0].backgroundColor = chartColors;
      damageDoughnutChart.update('none');
    }
  }

  if (DOM.sectorBarCanvas) {
    const labels = sectors.map((s) => s.sector.replace(/\s*\([^)]*\)/, ''));
    const severeData = sectors.map((s) => s.severeCount);
    const moderateData = sectors.map((s) => s.moderateCount);
    const personsData = sectors.map((s) => s.persons);

    if (!sectorBarChart) {
      sectorBarChart = new Chart(DOM.sectorBarCanvas, {
        type: 'bar',
        data: {
          labels,
          datasets: [
            { label: 'Severe Damage', data: severeData, backgroundColor: '#ef4444', borderRadius: 4 },
            { label: 'Moderate Damage', data: moderateData, backgroundColor: '#f59e0b', borderRadius: 4 },
            { label: 'Stranded Persons', data: personsData, backgroundColor: '#00f0ff', borderRadius: 4 },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          scales: {
            x: {
              ticks: { color: '#b6c7dd', font: { size: 11.5 } },
              grid: { color: 'rgba(148, 163, 184, 0.08)' },
            },
            y: {
              beginAtZero: true,
              ticks: {
                stepSize: 1,
                color: '#b6c7dd',
                font: { family: "'JetBrains Mono', monospace", size: 11 },
              },
              grid: { color: 'rgba(148, 163, 184, 0.1)' },
            },
          },
          plugins: {
            legend: {
              position: 'top',
              align: 'end',
              labels: { color: '#e2e8f0', boxWidth: 11, font: { size: 11.5 } },
            },
            tooltip: {
              backgroundColor: '#0d1526',
              borderColor: 'rgba(0, 240, 255, 0.35)',
              borderWidth: 1,
            },
          },
        },
      });
    } else {
      sectorBarChart.data.labels = labels;
      sectorBarChart.data.datasets[0].data = severeData;
      sectorBarChart.data.datasets[1].data = moderateData;
      sectorBarChart.data.datasets[2].data = personsData;
      sectorBarChart.update('none');
    }
  }
}

/* ==========================================================================
   View 2: Data Ingestion & Multi-Temporal Comparison Slider (Module A)
   ========================================================================== */

function renderIngestionCards() {
  const media = state.media || {};

  // 1. Pre-Disaster Satellite Image
  clearNode(DOM.preImagePreview);
  if (media.preImage) {
    DOM.preImageBadge.textContent = media.preImage.status || 'LOADED';
    DOM.preImageBadge.className = 'status-tag status-pass';
    DOM.preImageMeta.textContent = `${media.preImage.name} · ${media.preImage.size} · ${media.preImage.timestamp}`;
    const src = media.preImage.dataUrl || generateAerialSceneDataUrl('pre', 480, 270);
    DOM.preImagePreview.appendChild(
      el('img', { src, alt: 'Pre-disaster satellite baseline preview' })
    );
  } else {
    DOM.preImageBadge.textContent = 'EMPTY';
    DOM.preImageBadge.className = 'status-tag';
    DOM.preImageMeta.textContent = 'Awaiting file selection (PNG/JPG/WebP <= 50 MB)';
    DOM.preImagePreview.appendChild(
      el('span', { className: 'preview-placeholder', text: 'No reference image loaded' })
    );
  }

  // 2. Post-Disaster UAV Image
  clearNode(DOM.postImagePreview);
  if (media.postImage) {
    DOM.postImageBadge.textContent = media.postImage.status || 'LOADED';
    DOM.postImageBadge.className = 'status-tag status-synced';
    DOM.postImageMeta.textContent = `${media.postImage.name} · ${media.postImage.size} · ${media.postImage.timestamp}`;
    const src = media.postImage.dataUrl || generateAerialSceneDataUrl('post', 480, 270);
    DOM.postImagePreview.appendChild(
      el('img', { src, alt: 'Post-disaster NavIC UAV flood preview' })
    );
  } else {
    DOM.postImageBadge.textContent = 'EMPTY';
    DOM.postImageBadge.className = 'status-tag';
    DOM.postImageMeta.textContent = 'Awaiting file selection (PNG/JPG/WebP <= 50 MB)';
    DOM.postImagePreview.appendChild(
      el('span', { className: 'preview-placeholder', text: 'No post-disaster UAV frame loaded' })
    );
  }

  // 3. UAV Video
  clearNode(DOM.uavVideoPreview);
  if (media.uavVideo) {
    DOM.uavVideoBadge.textContent = media.uavVideo.status || 'READY';
    DOM.uavVideoBadge.className = 'status-tag status-moderate';
    DOM.uavVideoMeta.textContent = `${media.uavVideo.name} · ${media.uavVideo.size} · ${media.uavVideo.timestamp}`;
    if (media.uavVideo.objectUrl) {
      const vid = el('video', { src: media.uavVideo.objectUrl, playsinline: true });
      vid.muted = true;
      DOM.uavVideoPreview.appendChild(vid);
    } else {
      const poster = generateAerialSceneDataUrl('post', 480, 270);
      DOM.uavVideoPreview.appendChild(
        el('img', { src: poster, alt: 'Simulated NavIC UAV patrol feed preview' })
      );
    }
  } else {
    DOM.uavVideoBadge.textContent = 'EMPTY';
    DOM.uavVideoBadge.className = 'status-tag';
    DOM.uavVideoMeta.textContent = 'Awaiting .mp4 / .webm file (<= 50 MB)';
    DOM.uavVideoPreview.appendChild(
      el('span', { className: 'preview-placeholder', text: 'No UAV video clip loaded' })
    );
  }

  // 4. Geospatial CSV
  clearNode(DOM.geoCsvPreview);
  if (media.geoCsv) {
    DOM.geoCsvBadge.textContent = media.geoCsv.status || 'SYNCED';
    DOM.geoCsvBadge.className = 'status-tag status-pass';
    DOM.geoCsvMeta.textContent = `${media.geoCsv.name} · ${media.geoCsv.size} · ${media.geoCsv.timestamp}`;
    DOM.geoCsvPreview.appendChild(
      el('span', {
        className: 'mono tone-cyan',
        text: `${media.geoCsv.rowCount ?? state.detections.length} NavIC georeferenced records active`,
      })
    );
  } else {
    DOM.geoCsvBadge.textContent = 'EMPTY';
    DOM.geoCsvBadge.className = 'status-tag';
    DOM.geoCsvMeta.textContent = 'Awaiting .csv file (<= 50 MB)';
    DOM.geoCsvPreview.appendChild(
      el('span', {
        className: 'preview-placeholder',
        text: 'Columns: id, class, confidence, lat, lon, damage_tier, sector',
      })
    );
  }

  if (activeView === 'ingestion') {
    renderComparisonCanvases();
  }
}

function renderComparisonCanvases() {
  if (!DOM.compareBeforeCanvas || !DOM.compareAfterCanvas) return;

  const bCtx = DOM.compareBeforeCanvas.getContext('2d');
  const aCtx = DOM.compareAfterCanvas.getContext('2d');

  if (loadedImages.pre) {
    bCtx.clearRect(0, 0, DOM.compareBeforeCanvas.width, DOM.compareBeforeCanvas.height);
    bCtx.drawImage(loadedImages.pre, 0, 0, DOM.compareBeforeCanvas.width, DOM.compareBeforeCanvas.height);
  } else if (state.media?.preImage) {
    drawAerialScene(bCtx, 'pre', DOM.compareBeforeCanvas.width, DOM.compareBeforeCanvas.height, 0);
  } else {
    drawEmptyCanvasPlaceholder(
      bCtx,
      DOM.compareBeforeCanvas.width,
      DOM.compareBeforeCanvas.height,
      'Pre-Disaster Satellite Reference — Load Sample or Upload Image'
    );
  }

  if (loadedImages.post) {
    aCtx.clearRect(0, 0, DOM.compareAfterCanvas.width, DOM.compareAfterCanvas.height);
    aCtx.drawImage(loadedImages.post, 0, 0, DOM.compareAfterCanvas.width, DOM.compareAfterCanvas.height);
  } else if (state.media?.postImage) {
    drawAerialScene(aCtx, 'post', DOM.compareAfterCanvas.width, DOM.compareAfterCanvas.height, 0);
  } else {
    drawEmptyCanvasPlaceholder(
      aCtx,
      DOM.compareAfterCanvas.width,
      DOM.compareAfterCanvas.height,
      'Post-Disaster NavIC UAV Frame — Load Sample or Upload Image'
    );
  }

  updateComparisonSlider(comparePercent);
}

function drawEmptyCanvasPlaceholder(ctx, w, h, message) {
  ctx.fillStyle = '#091020';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = 'rgba(0, 240, 255, 0.1)';
  ctx.lineWidth = 1;
  for (let x = 80; x < w; x += 80) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  for (let y = 80; y < h; y += 80) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }
  ctx.fillStyle = '#b6c7dd';
  ctx.font = '600 18px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(message, w / 2, h / 2);
  ctx.textAlign = 'left';
}

function updateComparisonSlider(pct) {
  comparePercent = Math.min(100, Math.max(0, Number(pct) || 0));
  if (DOM.compareBeforeClip) {
    DOM.compareBeforeClip.style.clipPath = `inset(0 ${100 - comparePercent}% 0 0)`;
  }
  if (DOM.compareDivider) DOM.compareDivider.style.left = `${comparePercent}%`;
  if (DOM.compareSplitReadout) {
    DOM.compareSplitReadout.textContent = `Split: ${Math.round(comparePercent)}%`;
  }
  if (DOM.compareRangeSlider && Number(DOM.compareRangeSlider.value) !== Math.round(comparePercent)) {
    DOM.compareRangeSlider.value = String(Math.round(comparePercent));
  }
}

function wireIngestionHandlers() {
  const handleImageUpload = (slot, file, inputEl) => {
    if (!file) return;
    const check = SecurityGuard.validateUploadedFile(file, 'image');
    if (!check.valid) {
      showToast(`Upload Rejected: ${check.error}`);
      if (inputEl) inputEl.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result);
      const img = new Image();
      img.onload = () => {
        loadedImages[slot === 'preImage' ? 'pre' : 'post'] = img;
        const safeName = SecurityGuard.sanitizeText(file.name, 96);
        state.media[slot] = {
          name: safeName,
          size: formatBytes(file.size),
          timestamp: `${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} Local`,
          status: 'Uploaded',
          type: 'user-image',
          dataUrl,
        };
        if (slot === 'postImage') {
          state.scenarioLoaded = true;
          state.missionName = `Custom NavIC UAV Mission — ${safeName}`;
        }
        persistState();
        renderAll();
        showToast(`Loaded ${safeName} into ${slot === 'preImage' ? 'Pre-Disaster' : 'Post-Disaster'} slot.`);
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  };

  DOM.preImageInput?.addEventListener('change', (e) => {
    handleImageUpload('preImage', e.target.files?.[0], e.target);
  });

  DOM.postImageInput?.addEventListener('change', (e) => {
    handleImageUpload('postImage', e.target.files?.[0], e.target);
  });

  DOM.uavVideoInput?.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const check = SecurityGuard.validateUploadedFile(file, 'video');
    if (!check.valid) {
      showToast(`Upload Rejected: ${check.error}`);
      e.target.value = '';
      return;
    }

    const url = URL.createObjectURL(file);
    const safeName = SecurityGuard.sanitizeText(file.name, 96);
    state.media.uavVideo = {
      name: safeName,
      size: formatBytes(file.size),
      timestamp: `${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} Local`,
      status: 'Video Loaded',
      type: 'user-video',
      objectUrl: url,
    };

    if (DOM.uavVideoElement) {
      DOM.uavVideoElement.src = url;
      DOM.uavVideoElement.classList.remove('hidden');
      DOM.uavVideoElement.onloadedmetadata = () => {
        videoDurationSec =
          Number.isFinite(DOM.uavVideoElement.duration) && DOM.uavVideoElement.duration > 0
            ? DOM.uavVideoElement.duration
            : 20;
        if (DOM.videoScrubSlider) DOM.videoScrubSlider.max = String(videoDurationSec.toFixed(1));
        drawVideoFrame(0);
      };
    }
    DOM.uavSyntheticVideoCanvas?.classList.add('hidden');
    persistState();
    renderIngestionCards();
    showToast(`UAV video "${safeName}" attached to Vision & Video Lab.`);
  });

  DOM.geoCsvInput?.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const check = SecurityGuard.validateUploadedFile(file, 'csv');
    if (!check.valid) {
      showToast(`Upload Rejected: ${check.error}`);
      e.target.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const parsed = SecurityGuard.parseGeospatialCsv(String(reader.result || ''));
      if (parsed.error) {
        showToast(`CSV Import Error: ${parsed.error}`);
        return;
      }
      const merged = GeoProjection.georeferenceDetections(
        [...state.detections, ...parsed.records],
        state.telemetry
      );
      const safeName = SecurityGuard.sanitizeText(file.name, 96);
      state.detections = merged;
      state.scenarioLoaded = true;
      state.media.geoCsv = {
        name: safeName,
        size: formatBytes(file.size),
        timestamp: `${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} Local`,
        status: `+${parsed.records.length} Imported`,
        rowCount: merged.length,
      };
      persistState();
      renderAll();
      showToast(`Imported ${parsed.records.length} NavIC geospatial records from ${safeName}.`);
    };
    reader.readAsText(file);
  });

  DOM.downloadSampleCsvBtn?.addEventListener('click', () => {
    const sampleCsv = [
      'id,class,confidence,lat,lon,damage_tier,sector',
      'CSV-201,Person,0.94,26.7518,94.2029,Severe Damage,Sector A (Riverfront)',
      'CSV-202,Vehicle,0.88,26.7501,94.2044,Moderate Damage,Sector C (NH-37 Link)',
      'CSV-203,Building,0.92,26.7525,94.2061,Low Damage,Sector B (Old Market)',
    ].join('\n');
    triggerFileDownload(sampleCsv, 'disasterx_navic_sample_template.csv', 'text/csv;charset=utf-8');
    showToast('Downloaded sample NavIC Geospatial CSV template.');
  });

  DOM.compareRangeSlider?.addEventListener('input', (e) => updateComparisonSlider(e.target.value));

  let draggingCompare = false;
  const applyPointerSplit = (clientX) => {
    const rect = DOM.compareStage.getBoundingClientRect();
    if (!rect.width) return;
    updateComparisonSlider(((clientX - rect.left) / rect.width) * 100);
  };
  DOM.compareStage?.addEventListener('pointerdown', (e) => {
    draggingCompare = true;
    DOM.compareStage.setPointerCapture(e.pointerId);
    applyPointerSplit(e.clientX);
  });
  DOM.compareStage?.addEventListener('pointermove', (e) => {
    if (draggingCompare) applyPointerSplit(e.clientX);
  });
  DOM.compareStage?.addEventListener('pointerup', () => {
    draggingCompare = false;
  });
}

/* ==========================================================================
   View 3: AI Vision & Annotated UAV Video Lab (Module B)
   ========================================================================== */

function getFilteredDetections() {
  return state.detections.filter(
    (d) => enabledClasses.has(d.class) && d.confidence >= confidenceThreshold
  );
}

function drawBoundingBoxes(ctx, detections, width, height, driftTimeSec = 0) {
  ctx.save();
  for (let i = 0; i < detections.length; i++) {
    const d = detections[i];
    const color = getClassColor(d.class);
    const [nx, ny, nw, nh] = d.bboxNorm;

    const driftX =
      driftTimeSec > 0
        ? Math.sin(driftTimeSec * 0.45) * 18 +
          (d.class === 'Person' || d.class === 'Vehicle'
            ? Math.sin(driftTimeSec * 1.1 + i) * 5
            : 0)
        : 0;
    const driftY = driftTimeSec > 0 ? Math.cos(driftTimeSec * 0.35) * 10 : 0;

    const x = nx * width + driftX;
    const y = ny * height + driftY;
    const w = nw * width;
    const h = nh * height;

    if (d.class === 'Flood_Affected_Area') {
      ctx.fillStyle = 'rgba(168, 85, 247, 0.16)';
      ctx.fillRect(x, y, w, h);
    }

    ctx.strokeStyle = color;
    ctx.lineWidth = 2.5;
    ctx.strokeRect(x, y, w, h);

    const corner = Math.min(12, w * 0.25, h * 0.25);
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(x, y + corner);
    ctx.lineTo(x, y);
    ctx.lineTo(x + corner, y);
    ctx.moveTo(x + w - corner, y);
    ctx.lineTo(x + w, y);
    ctx.lineTo(x + w, y + corner);
    ctx.moveTo(x, y + h - corner);
    ctx.lineTo(x, y + h);
    ctx.lineTo(x + corner, y + h);
    ctx.moveTo(x + w - corner, y + h);
    ctx.lineTo(x + w, y + h);
    ctx.lineTo(x + w, y + h - corner);
    ctx.stroke();

    const label = `${d.id} · ${d.class} ${(d.confidence * 100).toFixed(0)}%`;
    ctx.font = '600 12px "JetBrains Mono", monospace';
    const textW = ctx.measureText(label).width;
    const tagH = 22;
    const tagY = Math.max(4, y - tagH - 3);
    ctx.fillStyle = 'rgba(6, 11, 20, 0.9)';
    ctx.fillRect(x, tagY, textW + 14, tagH);
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;
    ctx.strokeRect(x, tagY, textW + 14, tagH);

    ctx.fillStyle = color;
    ctx.fillText(label, x + 7, tagY + 15);
  }
  ctx.restore();
}

function renderVisionCanvas() {
  const filtered = getFilteredDetections();
  renderVisionControlsAndFeed(filtered);

  if (!DOM.visionImageCanvas || activeView !== 'vision') return;
  const ctx = DOM.visionImageCanvas.getContext('2d');
  if (!ctx) return;

  const w = DOM.visionImageCanvas.width;
  const h = DOM.visionImageCanvas.height;
  ctx.clearRect(0, 0, w, h);

  if (loadedImages.post) {
    ctx.drawImage(loadedImages.post, 0, 0, w, h);
  } else if (state.media?.postImage || state.detections.length > 0) {
    drawAerialScene(ctx, 'post', w, h, 0);
  } else {
    drawEmptyCanvasPlaceholder(
      ctx,
      w,
      h,
      'No Post-Disaster Imagery Loaded — Click "Load Sample Flood Scenario"'
    );
  }

  drawBoundingBoxes(ctx, filtered, w, h, 0);

  if (scanAnimationProgress !== null) {
    const sy = scanAnimationProgress * h;
    const grad = ctx.createLinearGradient(0, sy - 60, 0, sy + 4);
    grad.addColorStop(0, 'rgba(0, 240, 255, 0)');
    grad.addColorStop(1, 'rgba(0, 240, 255, 0.35)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, sy - 60, w, 64);
    ctx.strokeStyle = '#00f0ff';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(0, sy);
    ctx.lineTo(w, sy);
    ctx.stroke();
  }
}

function renderVisionControlsAndFeed(filtered) {
  const counts = { Person: 0, Vehicle: 0, Building: 0, Flood_Affected_Area: 0 };
  for (const d of state.detections) {
    if (d.confidence >= confidenceThreshold && counts[d.class] !== undefined) {
      counts[d.class] += 1;
    }
  }
  if (DOM.countClassPerson) DOM.countClassPerson.textContent = String(counts.Person);
  if (DOM.countClassVehicle) DOM.countClassVehicle.textContent = String(counts.Vehicle);
  if (DOM.countClassBuilding) DOM.countClassBuilding.textContent = String(counts.Building);
  if (DOM.countClassFlood) DOM.countClassFlood.textContent = String(counts.Flood_Affected_Area);
  if (DOM.confidenceValueReadout) {
    DOM.confidenceValueReadout.textContent = `${Math.round(confidenceThreshold * 100)}%`;
  }
  if (DOM.visibleCountReadout) {
    DOM.visibleCountReadout.textContent = `${filtered.length} / ${state.detections.length} visible`;
  }
  if (DOM.feedCountLabel) DOM.feedCountLabel.textContent = `${filtered.length} items`;

  if (!DOM.visionDetectionFeed) return;
  clearNode(DOM.visionDetectionFeed);
  if (!filtered.length) {
    DOM.visionDetectionFeed.appendChild(
      el('p', {
        className: 'empty-inline',
        text: 'No detections match active class and confidence filters.',
      })
    );
    return;
  }

  const frag = document.createDocumentFragment();
  for (const d of filtered.slice().reverse()) {
    const timeStr = new Date(d.timestamp).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    frag.appendChild(
      el(
        'div',
        { className: 'feed-item' },
        el(
          'div',
          { className: 'feed-item-top' },
          el('span', { style: `color:${getClassColor(d.class)}`, text: `${d.id} · ${d.class}` }),
          el('span', { className: 'mono', text: `${(d.confidence * 100).toFixed(0)}%` })
        ),
        el('div', { className: 'feed-item-sub', text: `${d.damage_tier} · ${d.sector}` }),
        el('div', {
          className: 'feed-item-sub mono',
          text: `NavIC ${Number(d.lat).toFixed(5)}°N, ${Number(d.lon).toFixed(5)}°E · ${timeStr}`,
        })
      )
    );
  }
  DOM.visionDetectionFeed.appendChild(frag);
}

function drawVideoFrame(timeSec) {
  if (!DOM.uavVideoOverlayCanvas) return;

  const w = DOM.uavVideoOverlayCanvas.width;
  const h = DOM.uavVideoOverlayCanvas.height;
  const hasRealVideo = Boolean(
    state.media?.uavVideo?.objectUrl &&
      DOM.uavVideoElement &&
      !DOM.uavVideoElement.classList.contains('hidden')
  );

  if (!hasRealVideo && DOM.uavSyntheticVideoCanvas) {
    const sCtx = DOM.uavSyntheticVideoCanvas.getContext('2d');
    if (state.scenarioLoaded || state.detections.length > 0) {
      drawCachedAerialVideoFrame(sCtx, w, h, timeSec);
    } else {
      drawEmptyCanvasPlaceholder(
        sCtx,
        w,
        h,
        'Load Sample Flood Scenario or Upload UAV .mp4/.webm Video'
      );
    }
  }

  const oCtx = DOM.uavVideoOverlayCanvas.getContext('2d');
  oCtx.clearRect(0, 0, w, h);

  const filtered = getFilteredDetections();
  drawBoundingBoxes(oCtx, filtered, w, h, timeSec + 0.01);

  const acc = GeoProjection.estimateAccuracy(state.telemetry);
  const liveLat = (state.telemetry.lat + Math.sin(timeSec * 0.25) * 0.0004).toFixed(5);
  const liveLon = (state.telemetry.lon + Math.cos(timeSec * 0.25) * 0.0004).toFixed(5);
  const liveAlt = (state.telemetry.altitudeM + Math.sin(timeSec * 0.5) * 1.4).toFixed(1);

  oCtx.save();
  oCtx.fillStyle = 'rgba(6, 11, 20, 0.84)';
  oCtx.fillRect(14, 14, 490, 34);
  oCtx.strokeStyle = 'rgba(0, 240, 255, 0.42)';
  oCtx.strokeRect(14, 14, 490, 34);
  oCtx.fillStyle = '#00f0ff';
  oCtx.font = '600 12.5px "JetBrains Mono", monospace';
  oCtx.fillText(
    `NAVIC HUD · T+${formatTimeSec(timeSec)} · ALT ${liveAlt}m · GSD ${acc.gsdCmPerPx}cm/px`,
    24,
    35
  );

  oCtx.fillStyle = 'rgba(6, 11, 20, 0.84)';
  oCtx.fillRect(w - 375, 14, 361, 34);
  oCtx.strokeStyle = 'rgba(59, 130, 246, 0.45)';
  oCtx.strokeRect(w - 375, 14, 361, 34);
  oCtx.fillStyle = '#f1f5f9';
  oCtx.fillText(
    `NAVIC ${liveLat}°N ${liveLon}°E · ${filtered.length} TRACKS`,
    w - 363,
    35
  );

  oCtx.strokeStyle = 'rgba(0, 240, 255, 0.45)';
  oCtx.lineWidth = 1.5;
  oCtx.beginPath();
  oCtx.moveTo(w / 2 - 18, h / 2);
  oCtx.lineTo(w / 2 + 18, h / 2);
  oCtx.moveTo(w / 2, h / 2 - 18);
  oCtx.lineTo(w / 2, h / 2 + 18);
  oCtx.stroke();
  oCtx.restore();

  if (DOM.videoScrubSlider) DOM.videoScrubSlider.value = String(timeSec.toFixed(1));
  if (DOM.videoTimeReadout) {
    DOM.videoTimeReadout.textContent = `${formatTimeSec(timeSec)} / ${formatTimeSec(videoDurationSec)}`;
  }
}

function setVideoPlaying(playing) {
  isVideoPlaying = playing;
  const hasRealVideo = Boolean(
    state.media?.uavVideo?.objectUrl &&
      DOM.uavVideoElement &&
      !DOM.uavVideoElement.classList.contains('hidden')
  );

  if (DOM.videoPlayPauseLabel) {
    DOM.videoPlayPauseLabel.textContent = playing ? 'Pause Patrol Feed' : 'Play Patrol Feed';
  }

  if (playing) {
    if (hasRealVideo && DOM.uavVideoElement) {
      DOM.uavVideoElement.play().catch(() => {});
    }
    videoLastTs = performance.now();
    const tick = () => {
      if (!isVideoPlaying) return;
      const now = performance.now();
      const dt = Math.min(0.15, (now - videoLastTs) / 1000);
      videoLastTs = now;
      if (hasRealVideo && DOM.uavVideoElement) {
        videoTimeSec = DOM.uavVideoElement.currentTime || 0;
      } else {
        videoTimeSec = (videoTimeSec + dt) % videoDurationSec;
      }
      drawVideoFrame(videoTimeSec);
      videoTimerId = setTimeout(tick, 66);
    };
    videoTimerId = setTimeout(tick, 66);
  } else {
    if (videoTimerId) clearTimeout(videoTimerId);
    videoTimerId = null;
    if (hasRealVideo && DOM.uavVideoElement) {
      DOM.uavVideoElement.pause();
    }
  }
}

function runSimulatedEdgeInference() {
  if (scanAnimationProgress !== null) return;
  if (DOM.runEdgeInferenceBtn) DOM.runEdgeInferenceBtn.disabled = true;

  const startTime = performance.now();
  const durationMs = 680;

  const animateSweep = (now) => {
    const progress = Math.min(1, (now - startTime) / durationMs);
    scanAnimationProgress = progress;
    renderVisionCanvas();

    if (progress < 1) {
      requestAnimationFrame(animateSweep);
    } else {
      scanAnimationProgress = null;
      if (DOM.runEdgeInferenceBtn) DOM.runEdgeInferenceBtn.disabled = false;

      const baseIndex = state.detections.length;
      const additions = [0, 1].map((offset) => {
        const tpl = EXTRA_INFERENCE_POOL[(baseIndex + offset) % EXTRA_INFERENCE_POOL.length];
        const nextNum = 101 + state.detections.length + offset;
        return {
          ...tpl,
          id: `DET-${nextNum}`,
          bboxNorm: [
            Math.min(0.84, Math.max(0.05, tpl.bboxNorm[0] + ((baseIndex * 0.013) % 0.04))),
            Math.min(0.8, Math.max(0.06, tpl.bboxNorm[1] + ((baseIndex * 0.011) % 0.03))),
            tpl.bboxNorm[2],
            tpl.bboxNorm[3],
          ],
          timestamp: new Date().toISOString(),
          source: 'simulated',
        };
      });

      state.detections = GeoProjection.georeferenceDetections(
        [...state.detections, ...additions],
        state.telemetry
      );
      state.scenarioLoaded = true;
      if (!state.media.postImage) {
        state.media.postImage = {
          name: 'UAV_NavIC_EdgeSweep_SimulatedFrame.png',
          size: '5.40 MB',
          timestamp: `${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} Local`,
          status: 'Edge-Analyzed',
          type: 'synthetic-post',
          dataUrl: null,
        };
      }
      persistState();
      renderAll();
      showToast(
        `Simulated Edge Inference complete: +${additions.length} NavIC detections added (${additions.map((a) => a.id).join(', ')}).`
      );
    }
  };

  requestAnimationFrame(animateSweep);
}

function wireVisionHandlers() {
  DOM.visionModeBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      visionMode = btn.dataset.visionMode;
      DOM.visionModeBtns.forEach((b) => {
        b.classList.toggle('active', b.dataset.visionMode === visionMode);
      });

      if (visionMode === 'image') {
        setVideoPlaying(false);
        DOM.visionImageViewport?.classList.remove('hidden');
        DOM.visionVideoViewport?.classList.add('hidden');
        if (DOM.visionStageTitle) DOM.visionStageTitle.textContent = 'Aerial Detection Canvas';
        if (DOM.visionStageSubtitle) {
          DOM.visionStageSubtitle.textContent =
            'Showing filtered bounding boxes with class labels and simulated confidence scores';
        }
        renderVisionCanvas();
      } else {
        DOM.visionImageViewport?.classList.add('hidden');
        DOM.visionVideoViewport?.classList.remove('hidden');
        if (DOM.visionStageTitle) {
          DOM.visionStageTitle.textContent = 'Synchronized UAV Video & NavIC Detection HUD';
        }
        if (DOM.visionStageSubtitle) {
          DOM.visionStageSubtitle.textContent =
            'Transparent HTML5 canvas overlay synced to UAV patrol playback with NavIC telemetry';
        }
        drawVideoFrame(videoTimeSec);
      }
    });
  });

  DOM.classFilterCbs.forEach((cb) => {
    cb.addEventListener('change', () => {
      if (cb.checked) enabledClasses.add(cb.value);
      else enabledClasses.delete(cb.value);
      renderVisionCanvas();
      if (visionMode === 'video') drawVideoFrame(videoTimeSec);
    });
  });

  DOM.confidenceSlider?.addEventListener('input', (e) => {
    confidenceThreshold = Number(e.target.value) / 100;
    renderVisionCanvas();
    if (visionMode === 'video') drawVideoFrame(videoTimeSec);
  });

  DOM.runEdgeInferenceBtn?.addEventListener('click', runSimulatedEdgeInference);
  DOM.videoPlayPauseBtn?.addEventListener('click', () => setVideoPlaying(!isVideoPlaying));

  DOM.videoScrubSlider?.addEventListener('input', (e) => {
    const val = Number(e.target.value) || 0;
    videoTimeSec = val;
    if (
      state.media?.uavVideo?.objectUrl &&
      DOM.uavVideoElement &&
      !DOM.uavVideoElement.classList.contains('hidden')
    ) {
      DOM.uavVideoElement.currentTime = val;
    }
    drawVideoFrame(videoTimeSec);
  });
}

/* ==========================================================================
   View 4: NavIC Georeferencing Engine & Interactive Leaflet GIS Map
   ========================================================================== */

function createOfflineTacticalTileLayer() {
  const TacticalLayer = L.GridLayer.extend({
    createTile(coords) {
      const tile = document.createElement('canvas');
      const size = this.getTileSize();
      tile.width = size.x;
      tile.height = size.y;
      const ctx = tile.getContext('2d');
      if (!ctx) return tile;

      ctx.fillStyle = '#081223';
      ctx.fillRect(0, 0, size.x, size.y);

      const seed = Math.abs(coords.x * 31 + coords.y * 17 + coords.z * 7);
      ctx.strokeStyle = 'rgba(59, 130, 246, 0.12)';
      ctx.lineWidth = 1;
      for (let i = 0; i < 3; i++) {
        const cx = ((seed * (i + 3) * 29) % 200) + 28;
        const cy = ((seed * (i + 5) * 41) % 200) + 28;
        const r = 34 + i * 28;
        ctx.beginPath();
        ctx.ellipse(cx, cy, r * 1.3, r * 0.85, (seed % 10) * 0.3, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.strokeStyle = 'rgba(148, 163, 184, 0.06)';
      ctx.lineWidth = 1;
      for (let p = 64; p < size.x; p += 64) {
        ctx.beginPath();
        ctx.moveTo(p, 0);
        ctx.lineTo(p, size.y);
        ctx.moveTo(0, p);
        ctx.lineTo(size.x, p);
        ctx.stroke();
      }

      ctx.strokeStyle = 'rgba(0, 240, 255, 0.14)';
      ctx.strokeRect(0, 0, size.x, size.y);

      ctx.fillStyle = 'rgba(150, 171, 196, 0.42)';
      ctx.font = '500 10px "JetBrains Mono", monospace';
      ctx.fillText(`NAVIC Z${coords.z} · ${coords.x}/${coords.y}`, 8, 16);

      return tile;
    },
  });
  return new TacticalLayer({
    attribution: 'DISASTERX Offline Tactical Vector Basemap (NavIC / WGS-84)',
  });
}

function ensureGisMap() {
  if (gisMap || !DOM.gisMapContainer) return;

  gisMap = L.map(DOM.gisMapContainer, {
    center: [state.telemetry.lat, state.telemetry.lon],
    zoom: 15,
    zoomControl: true,
    preferCanvas: true,
  });

  gisLayers.offlineBase = createOfflineTacticalTileLayer().addTo(gisMap);
  gisLayers.osmBase = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; OpenStreetMap contributors',
    opacity: 0.72,
  });

  gisLayers.floodZones = L.layerGroup().addTo(gisMap);
  gisLayers.roads = L.layerGroup().addTo(gisMap);
  gisLayers.flightPath = L.layerGroup().addTo(gisMap);
  gisLayers.detections = L.layerGroup().addTo(gisMap);
  gisLayers.facilities = L.layerGroup().addTo(gisMap);
}

function refreshGisLayers() {
  if (!gisMap) return;

  gisLayers.floodZones.clearLayers();
  gisLayers.roads.clearLayers();
  gisLayers.flightPath.clearLayers();
  gisLayers.detections.clearLayers();
  gisLayers.facilities.clearLayers();

  const tsFmt = NavICTelemetry.formatUtcIst(state.telemetry.navicTimestamp);

  // 1. Flood-zone polygons
  for (const poly of state.floodPolygons || []) {
    const isSevere = poly.severity === 'Severe Damage';
    L.polygon(poly.coords, {
      color: isSevere ? '#a855f7' : '#3b82f6',
      fillColor: isSevere ? '#a855f7' : '#3b82f6',
      fillOpacity: 0.25,
      weight: 2,
    })
      .bindPopup(
        createLeafletPopupNode(
          poly.name,
          [`Severity: ${poly.severity}`],
          `Est. Depth: ${poly.depthM} · NavIC Datum`
        )
      )
      .addTo(gisLayers.floodZones);
  }

  // 2. Road network blockage overlays
  for (const road of state.roadSegments || []) {
    const isBlocked = road.status === 'BLOCKED';
    L.polyline(road.coords, {
      color: isBlocked ? '#ef4444' : '#10b981',
      weight: 4.5,
      dashArray: isBlocked ? '8 6' : null,
      opacity: 0.9,
    })
      .bindPopup(
        createLeafletPopupNode(
          road.name,
          [`Status: ${road.status}`, `Sector: ${road.sector}`],
          road.reason
        )
      )
      .addTo(gisLayers.roads);
  }

  // 3. NavIC Drone flight path + UAV current position marker
  if (state.flightPath?.length) {
    L.polyline(state.flightPath, {
      color: '#00f0ff',
      weight: 2.5,
      dashArray: '6 6',
      opacity: 0.9,
    })
      .bindPopup(
        createLeafletPopupNode(
          'NavIC (IRNSS) UAV Sortie Path [SIMULATED]',
          [`Ellipsoidal Alt: ${state.telemetry.altitudeM}m · Yaw: ${state.telemetry.yawDeg}°`],
          `Fix: ${tsFmt.utc}`
        )
      )
      .addTo(gisLayers.flightPath);
  }

  if (state.scenarioLoaded || state.detections.length > 0) {
    L.circleMarker([state.telemetry.lat, state.telemetry.lon], {
      radius: 8,
      color: '#00f0ff',
      fillColor: '#060b14',
      fillOpacity: 1,
      weight: 3,
    })
      .bindPopup(
        createLeafletPopupNode(
          'NavIC (IRNSS) UAV Fix [SIMULATED]',
          [
            `${state.telemetry.lat.toFixed(5)}°N, ${state.telemetry.lon.toFixed(5)}°E · ${state.telemetry.altitudeM}m Alt`,
          ],
          `Source: NavIC_Simulated · ${tsFmt.combined}`
        )
      )
      .addTo(gisLayers.flightPath);
  }

  // 4. Color-coded NavIC detection markers
  for (const d of state.detections) {
    const color = getClassColor(d.class);
    L.circleMarker([d.lat, d.lon], {
      radius: d.class === 'Person' ? 7 : 6,
      color: '#ffffff',
      fillColor: color,
      fillOpacity: 0.92,
      weight: 1.5,
    })
      .bindPopup(
        createLeafletPopupNode(
          `${d.id} · ${d.class}`,
          [
            `Damage: ${d.damage_tier} (${(d.confidence * 100).toFixed(0)}%)`,
            `Sector: ${d.sector}`,
          ],
          `NavIC ${Number(d.lat).toFixed(6)}°N, ${Number(d.lon).toFixed(6)}°E · ±${Number(d.estimated_accuracy_m).toFixed(2)}m`
        )
      )
      .addTo(gisLayers.detections);
  }

  // 5. Hospitals & Relief Shelters (safe DOM icon, zero innerHTML)
  for (const fac of state.facilities || []) {
    const color = fac.accessible ? '#10b981' : '#ff6b00';
    const iconNode = el('div', {
      style: `width:22px;height:22px;border-radius:4px;background:#0d1526;border:2px solid ${color};color:${color};display:grid;place-items:center;font-weight:800;font-size:12px;font-family:'JetBrains Mono',monospace;`,
      text: fac.type === 'Hospital' ? '+' : 'S',
    });
    const icon = L.divIcon({
      className: 'facility-div-icon',
      html: iconNode,
      iconSize: [22, 22],
      iconAnchor: [11, 11],
    });

    L.marker([fac.lat, fac.lon], { icon })
      .bindPopup(
        createLeafletPopupNode(
          fac.name,
          [`Type: ${fac.type} · ${fac.accessible ? 'Accessible' : 'Inundated / Blocked'}`],
          fac.capacity
        )
      )
      .addTo(gisLayers.facilities);
  }
}

function renderTelemetryAndGeoref() {
  const t = state.telemetry;
  const setVal = (input, val) => {
    if (input && document.activeElement !== input) {
      input.value = String(val);
    }
  };
  setVal(DOM.telLat, t.lat);
  setVal(DOM.telLon, t.lon);
  setVal(DOM.telAlt, t.altitudeM);
  setVal(DOM.telNavicTime, t.navicTimestamp);
  setVal(DOM.telYaw, t.yawDeg);
  setVal(DOM.telPitch, t.pitchDeg);
  setVal(DOM.telRoll, t.rollDeg);
  setVal(DOM.telFocal, t.focalLengthMm);
  setVal(DOM.telSensor, t.sensorWidthMm);
  setVal(DOM.telResW, t.imageWidthPx);
  setVal(DOM.telResH, t.imageHeightPx);

  const tsFmt = NavICTelemetry.formatUtcIst(t.navicTimestamp);
  if (DOM.navicUtcIstReadout) {
    DOM.navicUtcIstReadout.textContent = `NavIC Fix: ${tsFmt.combined}`;
  }

  const acc = GeoProjection.estimateAccuracy(t);
  if (DOM.georefGateBadge) {
    DOM.georefGateBadge.textContent = acc.status;
    DOM.georefGateBadge.className = `status-tag ${
      acc.status === 'PASS' ? 'status-pass' : 'status-warning'
    }`;
  }
  if (DOM.accuracyMeanValue) {
    DOM.accuracyMeanValue.textContent = acc.meanErrorM.toFixed(2);
    DOM.accuracyMeanValue.className = `kpi-value mono ${
      acc.status === 'PASS' ? 'tone-cyan' : 'tone-orange'
    }`;
  }
  if (DOM.accuracyGsdValue) DOM.accuracyGsdValue.textContent = `${acc.gsdCmPerPx.toFixed(2)} cm/px`;
  if (DOM.accuracyBarFill) {
    const fillPct = Math.min(100, (acc.meanErrorM / 15) * 100);
    DOM.accuracyBarFill.style.width = `${fillPct.toFixed(1)}%`;
    DOM.accuracyBarFill.classList.toggle('is-warning', acc.status !== 'PASS');
  }

  if (DOM.accuracyBreakdown) {
    clearNode(DOM.accuracyBreakdown);
    const items = [
      `NavIC L5/S: ${acc.components.navicM.toFixed(2)}m`,
      `Attitude: ${acc.components.attitudeM.toFixed(2)}m`,
      `Relief: ${acc.components.reliefM.toFixed(2)}m`,
      `GSD: ${acc.components.gsdM.toFixed(2)}m`,
    ];
    for (const txt of items) {
      DOM.accuracyBreakdown.appendChild(el('span', { text: txt }));
    }
  }

  if (DOM.gisTableCount) DOM.gisTableCount.textContent = `${state.detections.length} records`;

  if (DOM.gisLedgerTbody) {
    clearNode(DOM.gisLedgerTbody);
    if (!state.detections.length) {
      DOM.gisLedgerTbody.appendChild(
        el(
          'tr',
          {},
          el('td', {
            colspan: 7,
            className: 'table-empty',
            text: 'Load a scenario or import CSV records to compute projected NavIC ground coordinates.',
          })
        )
      );
    } else {
      const frag = document.createDocumentFragment();
      for (const d of state.detections) {
        const [bx, by, bw, bh] = d.bbox || [0, 0, 0, 0];
        const u = Math.round(bx + bw / 2);
        const v = Math.round(by + bh / 2);
        frag.appendChild(
          el(
            'tr',
            {},
            el('td', { className: 'mono', text: d.id }),
            el(
              'td',
              {},
              el('span', {
                className: 'class-text',
                style: `color:${getClassColor(d.class)}`,
                text: d.class,
              })
            ),
            el('td', { className: 'num', text: `(${u}, ${v})` }),
            el('td', { className: 'num', text: `${Number(d.lat).toFixed(6)}°` }),
            el('td', { className: 'num', text: `${Number(d.lon).toFixed(6)}°` }),
            el('td', { className: 'num', text: `±${Number(d.estimated_accuracy_m).toFixed(2)}m` }),
            el('td', { text: d.sector || 'Unassigned' })
          )
        );
      }
      DOM.gisLedgerTbody.appendChild(frag);
    }
  }

  if (gisMap && activeView === 'gis') {
    refreshGisLayers();
  }
}

function applyTelemetryUpdate(rawPatch, recenterIfMoved = false) {
  const prevLat = state.telemetry.lat;
  const prevLon = state.telemetry.lon;
  state.telemetry = SecurityGuard.clampNavICTelemetry({
    ...state.telemetry,
    ...rawPatch,
  });
  state.detections = GeoProjection.georeferenceDetections(state.detections, state.telemetry);
  if (state.scenarioLoaded || state.flightPath.length > 0) {
    state.flightPath = NavICTelemetry.buildAnchoredFlightPath(state.telemetry);
  }
  persistState();
  renderTopBar();
  renderOverview();
  renderTelemetryAndGeoref();
  renderAgents();
  renderResponsePlanner();

  if (
    recenterIfMoved &&
    gisMap &&
    (Math.abs(state.telemetry.lat - prevLat) > 0.005 ||
      Math.abs(state.telemetry.lon - prevLon) > 0.005)
  ) {
    gisMap.setView([state.telemetry.lat, state.telemetry.lon], 15, { animate: true });
  }
}

function wireGisHandlers() {
  const debouncedTelemetryRecalc = debounce(() => {
    const patch = {
      lat: DOM.telLat?.value,
      lon: DOM.telLon?.value,
      altitudeM: DOM.telAlt?.value,
      navicTimestamp: DOM.telNavicTime?.value,
      yawDeg: DOM.telYaw?.value,
      pitchDeg: DOM.telPitch?.value,
      rollDeg: DOM.telRoll?.value,
      focalLengthMm: DOM.telFocal?.value,
      sensorWidthMm: DOM.telSensor?.value,
      imageWidthPx: DOM.telResW?.value,
      imageHeightPx: DOM.telResH?.value,
    };
    applyTelemetryUpdate(patch, true);
  }, 150);

  DOM.telemetryForm?.addEventListener('input', debouncedTelemetryRecalc);

  DOM.syncNavicTimeBtn?.addEventListener('click', () => {
    const nowIso = new Date().toISOString();
    if (DOM.telNavicTime) DOM.telNavicTime.value = nowIso;
    applyTelemetryUpdate({ navicTimestamp: nowIso }, false);
    showToast('NavIC (IRNSS) fix timestamp synchronized to current UTC/IST time.');
  });

  DOM.recenterMapBtn?.addEventListener('click', () => {
    ensureGisMap();
    gisMap?.setView([state.telemetry.lat, state.telemetry.lon], 15, { animate: true });
  });

  const bindLayerToggle = (checkbox, layerKey) => {
    checkbox?.addEventListener('change', (e) => {
      ensureGisMap();
      const layer = gisLayers[layerKey];
      if (!layer || !gisMap) return;
      if (e.target.checked) layer.addTo(gisMap);
      else gisMap.removeLayer(layer);
    });
  };

  bindLayerToggle(DOM.layerFlightPath, 'flightPath');
  bindLayerToggle(DOM.layerDetections, 'detections');
  bindLayerToggle(DOM.layerFloodZones, 'floodZones');
  bindLayerToggle(DOM.layerRoads, 'roads');
  bindLayerToggle(DOM.layerFacilities, 'facilities');
  bindLayerToggle(DOM.layerOsmToggle, 'osmBase');
}

/* ==========================================================================
   View 5: 5-Agent Collaborative Control Centre (Module E)
   ========================================================================== */

function clearWorkflowTimers() {
  workflowTimers.forEach((id) => clearTimeout(id));
  workflowTimers = [];
  workflowRunning = false;
  if (DOM.executeWorkflowBtn) DOM.executeWorkflowBtn.disabled = false;
}

function renderAgents() {
  if (!DOM.agentGrid) return;

  const agents = AgentPipeline.buildPipelineData(
    state.detections,
    state.telemetry,
    state.roadSegments,
    state.facilities
  );

  const statesMap = state.agentStates || {
    vision: 'Idle',
    damage: 'Idle',
    geospatial: 'Idle',
    priority: 'Idle',
    response: 'Idle',
  };

  const completedCount = agents.filter((a) => statesMap[a.id] === 'Completed').length;
  const processingAgent = agents.find((a) => statesMap[a.id] === 'Processing');

  if (DOM.pipelineProgressFill) {
    const pct = processingAgent
      ? ((completedCount + 0.5) / agents.length) * 100
      : (completedCount / agents.length) * 100;
    DOM.pipelineProgressFill.style.width = `${pct}%`;
  }

  if (DOM.pipelineSummaryText) {
    if (processingAgent) {
      DOM.pipelineSummaryText.textContent = `Running Step ${processingAgent.step} of 5 — ${processingAgent.name} processing mission payload...`;
    } else if (completedCount === agents.length) {
      DOM.pipelineSummaryText.textContent =
        'All 5 collaborative agents completed successfully — NavIC response deployment orders updated.';
    } else {
      DOM.pipelineSummaryText.textContent =
        'Ready — Click "Execute Agentic Workflow" to run all 5 collaborative agents sequentially.';
    }
  }

  if (DOM.pipelineTimestamp) {
    DOM.pipelineTimestamp.textContent = state.lastWorkflowRun
      ? `Last run: ${new Date(state.lastWorkflowRun).toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        })}`
      : 'Last run: Never';
  }

  clearNode(DOM.agentGrid);
  const frag = document.createDocumentFragment();

  for (const agent of agents) {
    const st = statesMap[agent.id] || 'Idle';
    const stateClass =
      st === 'Completed' ? 'state-completed' : st === 'Processing' ? 'state-processing' : '';
    const badgeClass =
      st === 'Completed' ? 'status-completed' : st === 'Processing' ? 'status-processing' : '';
    const showOutputs = st === 'Completed' || st === 'Processing';

    const makeList = (items, emptyText, emptyClass = 'empty-inline') => {
      const ul = el('ul', { className: 'agent-list' });
      if (!items.length) {
        ul.appendChild(el('li', { className: emptyClass, text: emptyText }));
      } else {
        for (const item of items) ul.appendChild(el('li', { text: item }));
      }
      return ul;
    };

    const card = el(
      'article',
      {
        className: `panel agent-card ${stateClass}`,
        'data-agent-id': agent.id,
        'data-agent-state': st,
      },
      el(
        'div',
        { className: 'agent-card-header' },
        el(
          'div',
          {},
          el('span', { className: 'agent-step-index', text: `Agent 0${agent.step}` }),
          el('h2', { className: 'panel-title', text: agent.name }),
          el('p', { className: 'agent-role', text: agent.role })
        ),
        el('span', { className: `status-tag ${badgeClass}`, text: st })
      ),
      el(
        'div',
        { className: 'agent-columns' },
        el(
          'div',
          { className: 'agent-block' },
          el('div', { className: 'agent-block-title', text: 'Inputs' }),
          makeList(agent.inputs, 'No inputs yet')
        ),
        el(
          'div',
          { className: 'agent-block' },
          el('div', { className: 'agent-block-title', text: 'Transparent Reasoning Log' }),
          makeList(showOutputs ? agent.reasoning : [], 'Awaiting agent execution...')
        ),
        el(
          'div',
          { className: 'agent-block' },
          el('div', { className: 'agent-block-title', text: 'Outputs' }),
          makeList(
            st === 'Completed' ? agent.outputs : [],
            st === 'Processing' ? 'Synthesizing structured handoff payload...' : 'Pending completion',
            st === 'Processing' ? 'tone-orange' : 'empty-inline'
          )
        )
      )
    );

    frag.appendChild(card);
  }

  DOM.agentGrid.appendChild(frag);
}

function executeAgenticWorkflow() {
  if (workflowRunning) return;
  if (!state.detections.length) {
    showToast('Load Sample Flood Scenario or import data before executing the agentic workflow.');
    return;
  }

  clearWorkflowTimers();
  workflowRunning = true;
  if (DOM.executeWorkflowBtn) DOM.executeWorkflowBtn.disabled = true;

  const order = ['vision', 'damage', 'geospatial', 'priority', 'response'];
  state.agentStates = {
    vision: 'Idle',
    damage: 'Idle',
    geospatial: 'Idle',
    priority: 'Idle',
    response: 'Idle',
  };
  renderAgents();

  const stepDurationMs = 420;
  order.forEach((agentId, idx) => {
    const startTimer = setTimeout(() => {
      state.agentStates[agentId] = 'Processing';
      renderAgents();
    }, idx * stepDurationMs);

    const endTimer = setTimeout(() => {
      state.agentStates[agentId] = 'Completed';
      if (idx === order.length - 1) {
        workflowRunning = false;
        state.lastWorkflowRun = new Date().toISOString();
        if (DOM.executeWorkflowBtn) DOM.executeWorkflowBtn.disabled = false;
        persistState();
        renderResponsePlanner();
        showToast('5-Agent Collaborative Workflow completed. Emergency deployment orders updated.');
      }
      renderAgents();
    }, idx * stepDurationMs + stepDurationMs - 60);

    workflowTimers.push(startTimer, endTimer);
  });
}

function wireAgentHandlers() {
  DOM.executeWorkflowBtn?.addEventListener('click', executeAgenticWorkflow);
  DOM.resetAgentsBtn?.addEventListener('click', () => {
    clearWorkflowTimers();
    state.agentStates = {
      vision: 'Idle',
      damage: 'Idle',
      geospatial: 'Idle',
      priority: 'Idle',
      response: 'Idle',
    };
    state.lastWorkflowRun = null;
    persistState();
    renderAgents();
    showToast('Agent pipeline reset to Idle.');
  });
}

/* ==========================================================================
   View 6: Emergency Response Planner & Real File Exports (Module F)
   ========================================================================== */

function renderResponsePlanner() {
  if (!DOM.responseCardsGrid) return;
  clearNode(DOM.responseCardsGrid);

  const plans = AgentPipeline.generateResponsePlans(
    state.detections,
    state.roadSegments,
    state.facilities
  );

  if (!plans.length) {
    DOM.responseCardsGrid.appendChild(
      el(
        'section',
        { className: 'panel', style: 'grid-column: 1 / -1;' },
        el('h2', { className: 'panel-title', text: 'No Active Response Orders' }),
        el('p', {
          className: 'panel-desc',
          text: 'Load the sample flood scenario or ingest detection data to generate prioritized sector dispatch plans.',
        })
      )
    );
  } else {
    const frag = document.createDocumentFragment();
    for (const plan of plans) {
      const prioClass =
        plan.priority === 'CRITICAL'
          ? 'status-critical'
          : plan.priority === 'HIGH'
          ? 'status-high'
          : 'status-moderate';
      const routeClass =
        plan.routeTone === 'blocked'
          ? 'status-blocked'
          : plan.routeTone === 'partial'
          ? 'status-partial'
          : 'status-open';

      const eqList = el('ul', { className: 'equipment-list', style: 'margin-top:6px;' });
      for (const item of plan.equipment) {
        eqList.appendChild(el('li', { text: item }));
      }

      const locateBtn = el(
        'button',
        {
          type: 'button',
          className: 'btn btn-secondary btn-sm locate-zone-btn',
          'aria-label': `Locate ${plan.zone} on NavIC GIS Map`,
        },
        el('i', { 'data-lucide': 'map-pin', 'aria-hidden': 'true' }),
        el('span', { text: 'Locate on GIS Map' })
      );
      locateBtn.addEventListener('click', () => {
        switchView('gis');
        setTimeout(() => {
          if (gisMap && Number.isFinite(plan.centerLat) && Number.isFinite(plan.centerLon)) {
            gisMap.setView([plan.centerLat, plan.centerLon], 16, { animate: true });
          }
        }, 80);
      });

      const scoreRow = el(
        'div',
        { className: `risk-score-num mono ${plan.priority === 'CRITICAL' ? 'tone-danger' : 'tone-orange'}` },
        String(plan.riskScore),
        el('span', { style: 'font-size:13px;color:var(--text-muted)', text: '/100' })
      );

      const card = el(
        'article',
        { className: 'panel response-card' },
        el(
          'div',
          { className: 'response-card-head' },
          el(
            'div',
            {},
            el('span', { className: `status-tag ${prioClass}`, text: `${plan.priority} PRIORITY` }),
            el('h2', { className: 'panel-title', style: 'margin-top:8px;', text: plan.zone }),
            el('p', {
              className: 'panel-desc',
              text: `${plan.strandedPersons} Stranded Person(s) · ${plan.severeMarkers} Severe Damage Marker(s)`,
            })
          ),
          el(
            'div',
            { className: 'risk-score-box' },
            el('span', { className: 'kpi-label', text: 'Risk Score' }),
            scoreRow
          )
        ),
        el(
          'div',
          { className: 'response-meta-grid' },
          el(
            'div',
            { className: 'response-field' },
            el('span', { className: 'response-field-label', text: 'Assigned Response Team' }),
            el('span', { className: 'response-field-value', text: plan.assignedTeam })
          ),
          el(
            'div',
            { className: 'response-field' },
            el('span', {
              className: 'response-field-label',
              text: 'Nearest Accessible Hospital / Shelter',
            }),
            el('span', { className: 'response-field-value', text: plan.nearestFacility })
          )
        ),
        el(
          'div',
          {},
          el('span', { className: 'response-field-label', text: 'Required Equipment' }),
          eqList
        ),
        el(
          'div',
          { className: 'response-field' },
          el('span', { className: 'response-field-label', text: 'Route Accessibility Status' }),
          el(
            'div',
            { style: 'margin-top:4px;' },
            el('span', { className: `status-tag ${routeClass}`, text: plan.routeStatus })
          )
        ),
        el('div', { className: 'justification-box', text: plan.justification }),
        el(
          'div',
          { className: 'response-card-footer' },
          el('span', {
            className: 'mono meta-inline',
            text: `NavIC ${plan.centerLat.toFixed(5)}°N, ${plan.centerLon.toFixed(5)}°E`,
          }),
          locateBtn
        )
      );

      frag.appendChild(card);
    }

    DOM.responseCardsGrid.appendChild(frag);
    renderIcons();
  }

  if (activeView === 'response') {
    renderExportPreview();
  }
}

function triggerFileDownload(content, filename, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function renderExportPreview() {
  if (!DOM.exportCodePreview) return;
  if (exportPreviewFormat === 'geojson') {
    const geojson = ExportManager.buildGeoJson(state.detections, state.telemetry);
    DOM.exportCodePreview.textContent = JSON.stringify(geojson, null, 2);
  } else {
    DOM.exportCodePreview.textContent = ExportManager.buildCsv(state.detections, state.telemetry);
  }
}

function wireExportHandlers() {
  DOM.downloadGeoJsonBtn?.addEventListener('click', () => {
    const geojson = ExportManager.buildGeoJson(state.detections, state.telemetry);
    const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
    triggerFileDownload(
      JSON.stringify(geojson, null, 2),
      `disasterx_navic_detections_${stamp}.geojson`,
      'application/geo+json;charset=utf-8'
    );
    showToast(`Exported NavIC RFC-7946 GeoJSON (${geojson.features.length} features).`);
  });

  DOM.downloadCsvBtn?.addEventListener('click', () => {
    const csv = ExportManager.buildCsv(state.detections, state.telemetry);
    const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
    triggerFileDownload(
      csv,
      `disasterx_navic_detections_${stamp}.csv`,
      'text/csv;charset=utf-8'
    );
    showToast(`Exported formula-safe NavIC CSV (${state.detections.length} rows).`);
  });

  DOM.toggleExportPreviewBtn?.addEventListener('click', () => {
    if (!DOM.exportPreviewPanel) return;
    DOM.exportPreviewPanel.classList.toggle('hidden');
    if (!DOM.exportPreviewPanel.classList.contains('hidden')) {
      renderExportPreview();
      DOM.exportPreviewPanel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  });

  DOM.previewFmtBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      exportPreviewFormat = btn.dataset.previewFmt;
      DOM.previewFmtBtns.forEach((b) => {
        b.classList.toggle('active', b.dataset.previewFmt === exportPreviewFormat);
      });
      renderExportPreview();
    });
  });
}

/* ==========================================================================
   MODULE 6: DiagnosticsRunner — 12 In-Browser Unit & Integration Assertions
   ========================================================================== */

export const DiagnosticsRunner = {
  /**
   * Run all 12 automated unit & integration diagnostics across NavIC math, Security,
   * GeoJSON/CSV exports, 5-agent workflow, and localStorage persistence.
   * @returns {{ passed: number, failed: number, total: number, durationMs: number, results: Array<object> }}
   */
  runAll() {
    const started = performance.now();
    const results = [];

    const check = (name, category, fn) => {
      try {
        const detail = fn();
        results.push({ name, category, status: 'PASS', detail: detail || 'Assertion passed' });
      } catch (err) {
        results.push({
          name,
          category,
          status: 'FAIL',
          detail: err instanceof Error ? err.message : String(err),
        });
      }
    };

    const assert = (cond, msg) => {
      if (!cond) throw new Error(msg);
    };

    // 1. NavIC pinhole projection at nadir center
    check('NavIC Pinhole Principal Point Projection', 'NavIC Math', () => {
      const nadir = { ...DEFAULT_NAVIC_TELEMETRY, yawDeg: 0, pitchDeg: 0, rollDeg: 0 };
      const geo = GeoProjection.pixelToGeo(640, 360, nadir);
      assert(geo.lat === nadir.lat && geo.lon === nadir.lon, 'Center pixel must map to NavIC fix');
      assert(geo.positioningSource === 'NavIC_Simulated', 'Positioning source must be NavIC_Simulated');
      return `Center (640,360) -> ${geo.lat}°N, ${geo.lon}°E`;
    });

    // 2. NavIC off-nadir directional shift
    check('NavIC Directional & Yaw Projection Shift', 'NavIC Math', () => {
      const nadir = { ...DEFAULT_NAVIC_TELEMETRY, yawDeg: 0, pitchDeg: 0, rollDeg: 0 };
      const ur = GeoProjection.pixelToGeo(960, 180, nadir);
      assert(ur.lat > nadir.lat && ur.lon > nadir.lon, 'Upper-right pixel must shift North-East');
      return `ΔN=${ur.northM}m, ΔE=${ur.eastM}m`;
    });

    // 3. <= 10m Accuracy Gate PASS & WARNING
    check('<= 10m Accuracy Benchmark Threshold Gate', 'NavIC Accuracy', () => {
      const passAcc = GeoProjection.estimateAccuracy(DEFAULT_NAVIC_TELEMETRY);
      const warnAcc = GeoProjection.estimateAccuracy({
        ...DEFAULT_NAVIC_TELEMETRY,
        altitudeM: 320,
        pitchDeg: 35,
      });
      assert(passAcc.status === 'PASS' && passAcc.meanErrorM <= 10, 'Nominal NavIC fix must PASS');
      assert(warnAcc.status === 'WARNING' && warnAcc.meanErrorM > 10, 'High altitude/pitch must WARN');
      return `Nominal ${passAcc.meanErrorM}m (PASS) vs Extreme ${warnAcc.meanErrorM}m (WARNING)`;
    });

    // 4. XSS sanitization
    check('XSS Script & Event Handler Sanitization', 'Security', () => {
      const dirty = '<script>alert(1)</script><img src=x onerror=alert(2)>javascript:evil';
      const clean = SecurityGuard.sanitizeText(dirty);
      assert(!/[<>]/.test(clean) && !/script/i.test(clean) && !/javascript:/i.test(clean), 'XSS payload leaked');
      return `Sanitized cleanly -> "${clean}"`;
    });

    // 5. NavIC coordinate clamping
    check('NavIC Coordinate & Altitude Clamping', 'Security', () => {
      const clamped = SecurityGuard.clampNavICTelemetry({
        lat: 145,
        lon: -240,
        altitudeM: 999999,
      });
      assert(clamped.lat === 90 && clamped.lon === -180 && clamped.altitudeM === 10000, 'Clamping bounds failed');
      const minClamped = SecurityGuard.clampNavICTelemetry({
        lat: -120,
        lon: 220,
        altitudeM: -50,
      });
      assert(minClamped.lat === -90 && minClamped.lon === 180 && minClamped.altitudeM === 1, 'Lower clamping bounds failed');
      return 'Lat [-90,90], Lon [-180,180], Alt [1,10000]m enforced';
    });

    // 6. Invalid & oversized file rejection
    check('Upload MIME Type & 50 MB Size Rejection', 'Security', () => {
      const oversized = SecurityGuard.validateUploadedFile(
        { name: 'huge.png', type: 'image/png', size: 60 * 1024 * 1024 },
        'image'
      );
      const badMime = SecurityGuard.validateUploadedFile(
        { name: 'payload.exe', type: 'application/x-msdownload', size: 1024 },
        'image'
      );
      const validCsv = SecurityGuard.validateUploadedFile(
        { name: 'points.csv', type: 'text/csv', size: 2048 },
        'csv'
      );
      assert(!oversized.valid && !badMime.valid && validCsv.valid, 'File validation rules failed');
      return 'Rejected 60MB & .exe payload; accepted valid 2KB .csv';
    });

    // 7. Safe CSV parser without eval()
    check('Safe External CSV Parser Validation', 'Security', () => {
      const sample = 'id,class,confidence,lat,lon,damage_tier,sector\nT1,Person,0.95,26.75,94.20,Severe Damage,Sector A';
      const ok = SecurityGuard.parseGeospatialCsv(sample);
      const bad = SecurityGuard.parseGeospatialCsv('id,class\nX,Person');
      assert(ok.error === null && ok.records.length === 1, 'Valid CSV failed to parse');
      assert(Boolean(bad.error) && bad.records.length === 0, 'Malformed CSV was not rejected');
      return 'Parsed valid CSV safely; rejected malformed CSV';
    });

    // 8. RFC-7946 GeoJSON schema + NavIC fields
    check('RFC-7946 GeoJSON & NavIC Metadata Schema', 'Exports', () => {
      const scen = createSampleFloodScenario();
      const gj = ExportManager.buildGeoJson(scen.detections, scen.telemetry);
      assert(gj.type === 'FeatureCollection', 'Missing FeatureCollection type');
      assert(gj.metadata.positioning_source === 'NavIC_Simulated', 'Missing metadata positioning_source');
      assert(typeof gj.metadata.navic_timestamp === 'string', 'Missing metadata navic_timestamp');
      const props = gj.features[0].properties;
      assert(props.positioning_source === 'NavIC_Simulated' && Boolean(props.navic_timestamp), 'Missing feature NavIC properties');
      return `Validated ${gj.features.length} RFC-7946 Point features with NavIC_Simulated`;
    });

    // 9. CSV formula-injection neutralization (=, +, -, @)
    check('CSV Formula-Injection Prefix Neutralization', 'Security & Exports', () => {
      const c1 = SecurityGuard.escapeCsvCell('=CMD|"/C calc"!A0');
      const c2 = SecurityGuard.escapeCsvCell('+SUM(A1:A5)');
      const c3 = SecurityGuard.escapeCsvCell('-2+3');
      const c4 = SecurityGuard.escapeCsvCell('@HYPERLINK("http://x")');
      assert(c1.startsWith(`"'=`) || c1.startsWith(`'=`), 'Failed to escape = prefix');
      assert(c2.startsWith(`'+`), 'Failed to escape + prefix');
      assert(c3.startsWith(`'-`), 'Failed to escape - prefix');
      assert(c4.startsWith(`"'@`) || c4.startsWith(`'@`), 'Failed to escape @ prefix');
      return 'Escaped leading =, +, -, and @ prefixes cleanly';
    });

    // 10. CSV NavIC columns presence
    check('CSV Export NavIC Columns & Escaping', 'Exports', () => {
      const scen = createSampleFloodScenario();
      const csv = ExportManager.buildCsv(scen.detections, scen.telemetry);
      const header = csv.split('\n')[0];
      assert(
        header.includes('positioning_source') && header.includes('navic_timestamp'),
        'CSV missing NavIC export columns'
      );
      assert(csv.includes('NavIC_Simulated'), 'CSV missing NavIC_Simulated values');
      return 'Verified positioning_source & navic_timestamp columns';
    });

    // 11. 5-Agent sequential workflow & triage
    check('5-Agent Pipeline Reasoning & Priority Triage', 'Agentic AI', () => {
      const scen = createSampleFloodScenario();
      const agents = AgentPipeline.buildPipelineData(
        scen.detections,
        scen.telemetry,
        scen.roadSegments,
        scen.facilities
      );
      assert(agents.length === 5, 'Expected 5 collaborative agents');
      assert(agents[2].name.includes('NavIC'), 'Geospatial Agent must reference NavIC');
      const plans = AgentPipeline.generateResponsePlans(
        scen.detections,
        scen.roadSegments,
        scen.facilities
      );
      assert(plans[0].priority === 'CRITICAL', 'Riverfront must rank CRITICAL');
      assert(plans[0].justification.includes('[SIMULATED RECOMMENDATION]'), 'Missing simulated tag');
      return `5 agents verified; top priority ${plans[0].zone} (${plans[0].riskScore}/100)`;
    });

    // 12. localStorage persistence round-trip
    check('localStorage Mission Persistence Round-Trip', 'Integration', () => {
      const probeKey = `${STORAGE_KEY}_diag_probe`;
      const payload = { mission: 'NavIC_Probe', count: state.detections.length };
      localStorage.setItem(probeKey, JSON.stringify(payload));
      const readBack = JSON.parse(localStorage.getItem(probeKey) || '{}');
      localStorage.removeItem(probeKey);
      assert(readBack.mission === 'NavIC_Probe' && readBack.count === payload.count, 'localStorage round-trip mismatch');
      return `Verified localStorage read/write (${state.detections.length} active records)`;
    });

    const passed = results.filter((r) => r.status === 'PASS').length;
    const failed = results.length - passed;
    const durationMs = Number((performance.now() - started).toFixed(2));

    return { passed, failed, total: results.length, durationMs, results };
  },

  /**
   * Render diagnostics results into the accessible <dialog> modal and open it.
   */
  openModalWithResults() {
    const report = DiagnosticsRunner.runAll();
    if (!DOM.diagnosticsModal || !DOM.diagKpiStrip || !DOM.diagResultsList) {
      return report;
    }

    clearNode(DOM.diagKpiStrip);
    const kpis = [
      { label: 'Total Assertions', value: String(report.total), cls: 'tone-cyan' },
      { label: 'Passed', value: String(report.passed), cls: 'tone-success' },
      {
        label: 'Failed / Duration',
        value: `${report.failed} · ${report.durationMs}ms`,
        cls: report.failed === 0 ? 'tone-cyan' : 'tone-danger',
      },
    ];
    for (const k of kpis) {
      DOM.diagKpiStrip.appendChild(
        el(
          'div',
          { className: 'diag-kpi' },
          el('span', { className: 'kpi-label', text: k.label }),
          el('span', { className: `mono ${k.cls}`, style: 'font-size:18px;font-weight:700;', text: k.value })
        )
      );
    }

    clearNode(DOM.diagResultsList);
    const frag = document.createDocumentFragment();
    report.results.forEach((item, idx) => {
      frag.appendChild(
        el(
          'div',
          { className: 'diag-row', role: 'listitem' },
          el(
            'div',
            { className: 'diag-row-copy' },
            el('span', {
              className: 'diag-row-title',
              text: `${String(idx + 1).padStart(2, '0')}. ${item.name}`,
            }),
            el('span', { className: 'diag-row-detail mono', text: `${item.category} · ${item.detail}` })
          ),
          el('span', {
            className: `status-tag ${item.status === 'PASS' ? 'status-pass' : 'status-critical'}`,
            text: item.status,
          })
        )
      );
    });
    DOM.diagResultsList.appendChild(frag);

    if (!DOM.diagnosticsModal.open) {
      DOM.diagnosticsModal.showModal();
    }
    return report;
  },
};

/* ==========================================================================
   Master Render & Application Bootstrap
   ========================================================================== */

function renderAll() {
  renderTopBar();
  renderOverview();
  renderIngestionCards();
  renderVisionCanvas();
  if (visionMode === 'video' && activeView === 'vision') drawVideoFrame(videoTimeSec);
  renderTelemetryAndGeoref();
  renderAgents();
  renderResponsePlanner();
  renderIcons();
}

function wireDiagnosticsHandlers() {
  const closeDialog = () => {
    if (DOM.diagnosticsModal?.open) DOM.diagnosticsModal.close();
  };

  DOM.runDiagnosticsBtn?.addEventListener('click', () => {
    const report = DiagnosticsRunner.openModalWithResults();
    showToast(`Self-Diagnostics finished: ${report.passed}/${report.total} assertions passed.`);
  });
  DOM.rerunDiagnosticsBtn?.addEventListener('click', () => {
    const report = DiagnosticsRunner.openModalWithResults();
    showToast(`Re-ran suite: ${report.passed}/${report.total} passed in ${report.durationMs}ms.`);
  });
  DOM.closeDiagnosticsBtn?.addEventListener('click', closeDialog);
  DOM.closeDiagnosticsFooterBtn?.addEventListener('click', closeDialog);
  DOM.diagnosticsModal?.addEventListener('click', (e) => {
    if (e.target === DOM.diagnosticsModal) closeDialog();
  });
}

function bootstrap() {
  DOM = cacheDomElements();

  DOM.navItems.forEach((btn) => {
    btn.addEventListener('click', () => switchView(btn.dataset.view));
  });

  DOM.jumpButtons.forEach((btn) => {
    btn.addEventListener('click', () => switchView(btn.dataset.jumpView));
  });

  DOM.mobileMenuBtn?.addEventListener('click', () => {
    const isOpen = DOM.appShell?.classList.toggle('sidebar-open');
    DOM.mobileMenuBtn.setAttribute('aria-expanded', String(Boolean(isOpen)));
  });
  DOM.sidebarBackdrop?.addEventListener('click', closeMobileSidebar);

  DOM.loadSampleBtn?.addEventListener('click', handleLoadSampleScenario);
  DOM.emptyLoadSampleBtn?.addEventListener('click', handleLoadSampleScenario);
  DOM.resetDataBtn?.addEventListener('click', handleResetDemoData);

  wireIngestionHandlers();
  wireVisionHandlers();
  wireGisHandlers();
  wireAgentHandlers();
  wireExportHandlers();
  wireDiagnosticsHandlers();

  if (state.media?.preImage?.dataUrl) {
    const img = new Image();
    img.onload = () => {
      loadedImages.pre = img;
      if (activeView === 'ingestion') renderComparisonCanvases();
    };
    img.src = state.media.preImage.dataUrl;
  }
  if (state.media?.postImage?.dataUrl) {
    const img = new Image();
    img.onload = () => {
      loadedImages.post = img;
      if (activeView === 'ingestion') renderComparisonCanvases();
      if (activeView === 'vision') renderVisionCanvas();
    };
    img.src = state.media.postImage.dataUrl;
  }

  window.addEventListener(
    'resize',
    debounce(() => {
      if (gisMap && activeView === 'gis') {
        gisMap.invalidateSize();
      }
    }, 150)
  );

  // Expose automated test runner on window for external evaluators & CLI scripts
  window.runDisasterXTests = () => DiagnosticsRunner.runAll();

  renderAll();
}

document.addEventListener('DOMContentLoaded', bootstrap);
