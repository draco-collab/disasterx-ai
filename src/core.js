/**
 * DISASTERX AI — Core Pure Logic Modules (ISRO-DMSP & NavIC/IRNSS Aligned)
 * Modular ES6+ architecture decoupled from DOM for unit/integration testing and offline execution.
 * Exports: CONFIG, escapeHtml, SecurityGuard, NavICTelemetry, GeoProjection,
 *          MultiTemporalAnalysis, AgentPipeline, ExportManager.
 */

/**
 * Recursively freeze a configuration object graph so thresholds cannot be mutated at runtime.
 * @template T
 * @param {T} obj - Configuration object or array to freeze.
 * @returns {Readonly<T>} Deeply frozen object reference.
 */
function deepFreeze(obj) {
  if (obj && typeof obj === 'object') {
    Object.freeze(obj);
    for (const value of Object.values(obj)) {
      if (value && typeof value === 'object' && !Object.isFrozen(value)) {
        deepFreeze(value);
      }
    }
  }
  return obj;
}

/**
 * Centralized, deeply frozen runtime configuration & thresholds (zero magic numbers).
 */
export const CONFIG = deepFreeze({
  STORAGE_KEY: 'disasterx_ai_state_v2_navic',
  NAVIC_ACCURACY_TARGET_M: 10.0,
  MAX_UPLOAD_MB: 5,
  MAX_UPLOAD_BYTES: 5 * 1024 * 1024,
  TELEMETRY_DEBOUNCE_MS: 150,
  AGENT_STEP_DELAY_MS: 420,
  AGENT_STEP_BUFFER_MS: 60,
  TOAST_DURATION_MS: 3600,
  VIDEO_FPS_INTERVAL_MS: 66,
  VIDEO_DEFAULT_DURATION_SEC: 20,
  EDGE_SCAN_DURATION_MS: 680,
  DEFAULT_MAP_ZOOM: 15,
  FOCUSED_MAP_ZOOM: 16,
  MAP_RECENTER_THRESHOLD_DEG: 0.005,
  METERS_PER_DEG_LAT: 111320,
  EARTH_RADIUS_KM: 6371,
  IST_OFFSET_MINUTES: 330,
  ACCURACY_MODEL: {
    NAVIC_L5_S_UNCERTAINTY_M: 1.85,
    IMU_ATTITUDE_ERROR_DEG: 0.75,
    PITCH_SENSITIVITY_DEG: 16,
    ROLL_SENSITIVITY_DEG: 20,
    RELIEF_DISPLACEMENT_COEFF: 0.018,
    RELIEF_ANGLE_DIVISOR_DEG: 14,
    RELIEF_RADIAL_BASE: 0.65,
    DEFAULT_RADIAL_FRACTION: 0.25,
    GSD_QUANTIZATION_FACTOR: 9.0,
    CSV_IMPORT_MAX_ERROR_M: 4.2,
    GAUGE_MAX_ERROR_M: 15.0,
    MAX_RAY_ANGLE_RAD: 1.25,
    MIN_COS_FLOOR: 0.25,
    MIN_LAT_COS_FLOOR: 0.1,
  },
  NAVIC_BOUNDS: {
    LAT_MIN: -90,
    LAT_MAX: 90,
    LON_MIN: -180,
    LON_MAX: 180,
    ALT_MIN_M: 1,
    ALT_MAX_M: 10000,
    YAW_MIN_DEG: -180,
    YAW_MAX_DEG: 360,
    TILT_MIN_DEG: -60,
    TILT_MAX_DEG: 60,
    FOCAL_MIN_MM: 1,
    FOCAL_MAX_MM: 500,
    SENSOR_MIN_MM: 1,
    SENSOR_MAX_MM: 100,
    RES_MIN_PX: 64,
    RES_MAX_PX: 16384,
  },
  CONFIDENCE: {
    MIN: 0.5,
    MAX: 0.99,
    DEFAULT: 0.88,
  },
  SEVERITY_TIER_WEIGHTS: {
    'No Visible Damage': 0,
    'Low Damage': 1,
    'Moderate Damage': 2,
    'Severe Damage': 4,
  },
  TIER_COLORS: {
    'No Visible Damage': '#10b981',
    'Low Damage': '#3b82f6',
    'Moderate Damage': '#f59e0b',
    'Severe Damage': '#ef4444',
  },
  PRIORITY_WEIGHTS: {
    PERSON: 22,
    SEVERE: 16,
    BLOCKED_ROAD: 14,
    FLOOD_ZONE: 10,
    MODERATE: 7,
    VEHICLE: 4,
  },
  PRIORITY_THRESHOLDS: {
    CRITICAL_SCORE: 72,
    CRITICAL_MIN_PERSONS: 2,
    CRITICAL_MIN_SEVERE: 2,
    HIGH_SCORE: 42,
    HIGH_MIN_SEVERE: 1,
    MAX_SCORE: 100,
  },
  DEFAULT_SECTORS: [
    'Sector A (Riverfront)',
    'Sector B (Old Market)',
    'Sector C (NH-37 Link)',
    'Sector D (East Ward)',
  ],
  DETECTION_CLASSES: [
    { id: 'Person', label: 'Person', color: '#ef4444' },
    { id: 'Vehicle', label: 'Vehicle', color: '#f59e0b' },
    { id: 'Building', label: 'Building', color: '#00f0ff' },
    { id: 'Flood_Affected_Area', label: 'Flood_Affected_Area', color: '#a855f7' },
  ],
  DAMAGE_TIERS: [
    'No Visible Damage',
    'Low Damage',
    'Moderate Damage',
    'Severe Damage',
  ],
  ALLOWED_FILE_RULES: {
    image: {
      mimes: ['image/png', 'image/jpeg', 'image/webp'],
      exts: ['.png', '.jpg', '.jpeg', '.webp'],
      label: 'PNG, JPEG, or WebP image',
    },
    video: {
      mimes: ['video/mp4', 'video/webm'],
      exts: ['.mp4', '.webm'],
      label: 'MP4 or WebM video',
    },
    csv: {
      mimes: ['text/csv', 'application/csv', 'application/vnd.ms-excel', 'text/plain', ''],
      exts: ['.csv'],
      label: 'CSV spreadsheet (.csv)',
    },
    json: {
      mimes: ['application/json', 'application/geo+json', 'text/plain', ''],
      exts: ['.geojson', '.json'],
      label: 'GeoJSON / JSON (.geojson, .json)',
    },
    geo: {
      mimes: [
        'text/csv',
        'application/csv',
        'application/vnd.ms-excel',
        'application/json',
        'application/geo+json',
        'text/plain',
        '',
      ],
      exts: ['.csv', '.geojson', '.json'],
      label: 'CSV or GeoJSON (.csv, .geojson, .json)',
    },
  },
  DEFAULT_NAVIC_TELEMETRY: {
    lat: 26.7509,
    lon: 94.2037,
    altitudeM: 120,
    yawDeg: 28,
    pitchDeg: 9,
    rollDeg: -2,
    focalLengthMm: 24,
    sensorWidthMm: 36,
    imageWidthPx: 1280,
    imageHeightPx: 720,
    navicTimestamp: '2026-07-19T08:15:00Z',
    positioningSource: 'NavIC_Simulated',
  },
  FLIGHT_PATH_OFFSETS: [
    [-0.0024, -0.0042],
    [-0.0011, -0.0021],
    [0.0, 0.0],
    [0.0015, 0.0017],
    [0.0027, 0.0035],
  ],
});

export const STORAGE_KEY = CONFIG.STORAGE_KEY;
export const DETECTION_CLASSES = CONFIG.DETECTION_CLASSES;
export const DAMAGE_TIERS = CONFIG.DAMAGE_TIERS;
export const ACCURACY_THRESHOLD_M = CONFIG.NAVIC_ACCURACY_TARGET_M;
export const MAX_UPLOAD_BYTES = CONFIG.MAX_UPLOAD_BYTES;
export const ALLOWED_FILE_RULES = CONFIG.ALLOWED_FILE_RULES;
export const DEFAULT_NAVIC_TELEMETRY = CONFIG.DEFAULT_NAVIC_TELEMETRY;

/**
 * Clamp a numeric value strictly into [min, max], returning fallback if non-finite.
 * @param {number|string|unknown} value - Candidate numeric input.
 * @param {number} min - Inclusive lower bound.
 * @param {number} max - Inclusive upper bound.
 * @param {number} [fallback=min] - Fallback used when value is non-finite.
 * @returns {number} Clamped finite number.
 */
export function clampNumber(value, min, max, fallback = min) {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, num));
}

/**
 * Convert degrees to radians.
 * @param {number} deg - Angle in degrees.
 * @returns {number} Angle in radians.
 */
export function degToRad(deg) {
  return (deg * Math.PI) / 180;
}

/**
 * Escape HTML metacharacters so untrusted strings (filenames, metadata, imported CSV/GeoJSON
 * properties) can never inject executable markup or attributes into the DOM.
 * @param {unknown} raw - Untrusted input value.
 * @param {number} [maxLen=500] - Maximum allowed output length prior to entity expansion.
 * @returns {string} HTML-entity-escaped string safe against markup injection.
 */
export function escapeHtml(raw, maxLen = 500) {
  const cleaned = String(raw ?? '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .slice(0, maxLen);

  return cleaned.replace(/[&<>"'/]/g, (ch) => {
    switch (ch) {
      case '&':
        return '&amp;';
      case '<':
        return '&lt;';
      case '>':
        return '&gt;';
      case '"':
        return '&quot;';
      case "'":
        return '&#39;';
      case '/':
        return '&#x2F;';
      default:
        return ch;
    }
  });
}

/* ==========================================================================
   Internal Helpers for CSV & GeoJSON Schema Parsing
   ========================================================================== */

/**
 * Split a single RFC-4180 CSV line while respecting quoted commas and escaped quotes.
 * @param {string} line - Raw CSV line.
 * @returns {Array<string>} Array of trimmed cell strings.
 */
function splitCsvLine(line) {
  const result = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

/**
 * Normalize a validated geospatial detection row (from CSV or GeoJSON import).
 * @param {Record<string, unknown>} rawRow - Raw key-value map.
 * @param {number} index - 1-based record index.
 * @param {'csv'|'geojson'} sourceKind - Source ingestion tag.
 * @returns {object | null} Normalized detection record or null if coordinates are invalid.
 */
function normalizeImportedDetection(rawRow, index, sourceKind) {
  const bounds = CONFIG.NAVIC_BOUNDS;
  const rawLat = Number.parseFloat(String(rawRow.lat ?? rawRow.latitude ?? rawRow.navic_lat ?? ''));
  const rawLon = Number.parseFloat(String(rawRow.lon ?? rawRow.longitude ?? rawRow.navic_lon ?? ''));
  if (!Number.isFinite(rawLat) || !Number.isFinite(rawLon)) {
    return null;
  }

  const lat = Number(clampNumber(rawLat, bounds.LAT_MIN, bounds.LAT_MAX, 0).toFixed(6));
  const lon = Number(clampNumber(rawLon, bounds.LON_MIN, bounds.LON_MAX, 0).toFixed(6));
  const rawConf = Number.parseFloat(String(rawRow.confidence ?? CONFIG.CONFIDENCE.DEFAULT));
  const confNorm = Number.isFinite(rawConf)
    ? clampNumber(
        rawConf > 1 ? rawConf / 100 : rawConf,
        CONFIG.CONFIDENCE.MIN,
        CONFIG.CONFIDENCE.MAX,
        CONFIG.CONFIDENCE.DEFAULT
      )
    : CONFIG.CONFIDENCE.DEFAULT;

  const validClasses = new Set(CONFIG.DETECTION_CLASSES.map((c) => c.id));
  const safeClass = SecurityGuard.sanitizeText(rawRow.class, 40);
  const safeTier = SecurityGuard.sanitizeText(rawRow.damage_tier, 40);
  const prefix = sourceKind === 'geojson' ? 'GEO' : 'CSV';

  return {
    id: SecurityGuard.sanitizeText(rawRow.id, 32) || `${prefix}-${String(index).padStart(3, '0')}`,
    class: validClasses.has(safeClass) ? safeClass : 'Building',
    confidence: Number(confNorm.toFixed(2)),
    bboxNorm: [
      clampNumber(0.12 + ((index * 0.17) % 0.68), 0.05, 0.8, 0.2),
      clampNumber(0.14 + ((index * 0.13) % 0.62), 0.05, 0.78, 0.2),
      0.1,
      0.11,
    ],
    damage_tier: CONFIG.DAMAGE_TIERS.includes(safeTier) ? safeTier : 'Moderate Damage',
    sector: SecurityGuard.sanitizeText(rawRow.sector, 64) || CONFIG.DEFAULT_SECTORS[1],
    timestamp:
      SecurityGuard.sanitizeText(rawRow.timestamp || rawRow.navic_timestamp, 48) ||
      new Date().toISOString(),
    source: sourceKind === 'geojson' ? 'csv' : 'csv',
    importFormat: sourceKind,
    csvLat: lat,
    csvLon: lon,
    note: sourceKind === 'geojson' ? 'Imported from GeoJSON' : 'Imported from Geospatial CSV',
  };
}

/* ==========================================================================
   MODULE 1: SecurityGuard — Input Validation, Sanitization & Safe Parsing
   ========================================================================== */

export const SecurityGuard = {
  escapeHtml,

  /**
   * Strip dangerous markup, script vectors, control chars, and javascript: schemes.
   * Used alongside escapeHtml() and safe DOM textContent bindings for defense-in-depth.
   * @param {unknown} raw - Untrusted text input.
   * @param {number} [maxLen=500] - Maximum length of returned string.
   * @returns {string} Sanitized plain text string.
   */
  sanitizeText(raw, maxLen = 500) {
    return String(raw ?? '')
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
      .replace(/<\s*\/?\s*script[^>]*>/gi, '')
      .replace(/[<>]/g, '')
      .replace(/javascript\s*:/gi, '')
      .replace(/on[a-z]+\s*=/gi, '')
      .trim()
      .slice(0, maxLen);
  },

  /**
   * Strictly validate and clamp NavIC UAV telemetry & camera intrinsic inputs.
   * Enforces CONFIG.NAVIC_BOUNDS (Lat [-90, 90], Lon [-180, 180], Alt [1, 10000]m).
   * @param {Record<string, unknown>} [raw={}] - Unvalidated telemetry key-value map.
   * @returns {typeof CONFIG.DEFAULT_NAVIC_TELEMETRY} Clamped NavIC telemetry object.
   */
  clampNavICTelemetry(raw = {}) {
    const base = CONFIG.DEFAULT_NAVIC_TELEMETRY;
    const b = CONFIG.NAVIC_BOUNDS;
    const rawTs = typeof raw.navicTimestamp === 'string' ? raw.navicTimestamp.trim() : '';
    const safeTs = rawTs ? SecurityGuard.sanitizeText(rawTs, 64) : base.navicTimestamp;

    return {
      lat: Number(clampNumber(raw.lat, b.LAT_MIN, b.LAT_MAX, base.lat).toFixed(6)),
      lon: Number(clampNumber(raw.lon, b.LON_MIN, b.LON_MAX, base.lon).toFixed(6)),
      altitudeM: Number(clampNumber(raw.altitudeM, b.ALT_MIN_M, b.ALT_MAX_M, base.altitudeM).toFixed(2)),
      yawDeg: Number(clampNumber(raw.yawDeg, b.YAW_MIN_DEG, b.YAW_MAX_DEG, base.yawDeg).toFixed(2)),
      pitchDeg: Number(clampNumber(raw.pitchDeg, b.TILT_MIN_DEG, b.TILT_MAX_DEG, base.pitchDeg).toFixed(2)),
      rollDeg: Number(clampNumber(raw.rollDeg, b.TILT_MIN_DEG, b.TILT_MAX_DEG, base.rollDeg).toFixed(2)),
      focalLengthMm: Number(clampNumber(raw.focalLengthMm, b.FOCAL_MIN_MM, b.FOCAL_MAX_MM, base.focalLengthMm).toFixed(2)),
      sensorWidthMm: Number(clampNumber(raw.sensorWidthMm, b.SENSOR_MIN_MM, b.SENSOR_MAX_MM, base.sensorWidthMm).toFixed(2)),
      imageWidthPx: Math.round(clampNumber(raw.imageWidthPx, b.RES_MIN_PX, b.RES_MAX_PX, base.imageWidthPx)),
      imageHeightPx: Math.round(clampNumber(raw.imageHeightPx, b.RES_MIN_PX, b.RES_MAX_PX, base.imageHeightPx)),
      navicTimestamp: safeTs,
      positioningSource: 'NavIC_Simulated',
    };
  },

  /**
   * Validate an uploaded File-like object against strict MIME, extension, and <= 5 MB size rules.
   * @param {{ name?: string, type?: string, size?: number } | null | undefined} file - File metadata.
   * @param {'image'|'video'|'csv'|'json'|'geo'} kind - Upload slot category.
   * @returns {{ valid: boolean, error: string | null }} Validation status and message.
   */
  validateUploadedFile(file, kind) {
    const rule = CONFIG.ALLOWED_FILE_RULES[kind];
    if (!rule) return { valid: false, error: 'Unsupported upload category.' };
    if (!file || typeof file.name !== 'string') return { valid: false, error: 'No file selected.' };

    const size = Number(file.size);
    if (!Number.isFinite(size) || size <= 0) {
      return { valid: false, error: 'Uploaded file is empty or unreadable.' };
    }
    if (size > CONFIG.MAX_UPLOAD_BYTES) {
      return {
        valid: false,
        error: `File exceeds the ${CONFIG.MAX_UPLOAD_MB} MB maximum limit (${(size / (1024 * 1024)).toFixed(2)} MB).`,
      };
    }

    const lowerName = file.name.toLowerCase();
    const hasAllowedExt = rule.exts.some((ext) => lowerName.endsWith(ext));
    const mime = String(file.type || '').toLowerCase();
    const hasAllowedMime = rule.mimes.includes(mime);

    if (!hasAllowedExt || !hasAllowedMime) {
      return {
        valid: false,
        error: `Invalid file type "${SecurityGuard.sanitizeText(file.name, 80)}". Expected ${rule.label}.`,
      };
    }
    return { valid: true, error: null };
  },

  /**
   * Escape a CSV cell per RFC-4180 and neutralize spreadsheet formula injection
   * by prefixing leading =, +, -, @, tab, or carriage return with a single quote.
   * @param {unknown} value - Raw cell value.
   * @returns {string} Formula-safe RFC-4180 escaped CSV cell.
   */
  escapeCsvCell(value) {
    let str = String(value ?? '');
    if (/^[=+\-@\t\r]/.test(str)) {
      str = `'${str}`;
    }
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  },

  /**
   * Safely parse an external geospatial CSV string without eval(), wrapped in try...catch.
   * @param {string} csvText - Raw CSV file text.
   * @returns {{ records: Array<object>, skipped: number, error: string | null }} Parsed records or schema error.
   */
  parseGeospatialCsv(csvText) {
    try {
      if (typeof csvText !== 'string' || !csvText.trim()) {
        return { records: [], skipped: 0, error: 'CSV content is empty.' };
      }
      const lines = csvText
        .replace(/\r\n/g, '\n')
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean);

      if (lines.length < 2) {
        return {
          records: [],
          skipped: 0,
          error: 'CSV must contain a header row and at least one data row.',
        };
      }

      const headers = splitCsvLine(lines[0]).map((h) => SecurityGuard.sanitizeText(h, 48).toLowerCase());
      const records = [];
      let skipped = 0;

      for (let i = 1; i < lines.length; i++) {
        const cols = splitCsvLine(lines[i]);
        const row = {};
        headers.forEach((h, idx) => {
          row[h] = cols[idx] ?? '';
        });
        const normalized = normalizeImportedDetection(row, i, 'csv');
        if (normalized) records.push(normalized);
        else skipped += 1;
      }

      if (!records.length) {
        return {
          records: [],
          skipped,
          error: 'No valid rows with numeric NavIC lat/lon coordinates were found in the CSV.',
        };
      }
      return { records, skipped, error: null };
    } catch (err) {
      return {
        records: [],
        skipped: 0,
        error: `Malformed CSV payload: ${err instanceof Error ? err.message : 'parse failure'}`,
      };
    }
  },

  /**
   * Safely parse and schema-validate an external RFC-7946 GeoJSON FeatureCollection or
   * detection JSON array inside a defensive try...catch block.
   * @param {string} jsonText - Raw JSON/GeoJSON string.
   * @returns {{ records: Array<object>, skipped: number, error: string | null }} Parsed records or validation error.
   */
  parseGeospatialJson(jsonText) {
    try {
      if (typeof jsonText !== 'string' || !jsonText.trim()) {
        return { records: [], skipped: 0, error: 'JSON/GeoJSON content is empty.' };
      }
      const parsed = JSON.parse(jsonText);
      if (!parsed || typeof parsed !== 'object') {
        return { records: [], skipped: 0, error: 'Root JSON value must be an object or array.' };
      }

      let rawItems = [];
      if (parsed.type === 'FeatureCollection' && Array.isArray(parsed.features)) {
        rawItems = parsed.features.map((feat) => {
          const coords = feat?.geometry?.type === 'Point' && Array.isArray(feat.geometry.coordinates)
            ? feat.geometry.coordinates
            : [];
          const props = feat?.properties && typeof feat.properties === 'object' ? feat.properties : {};
          return { ...props, lon: coords[0], lat: coords[1] };
        });
      } else if (Array.isArray(parsed)) {
        rawItems = parsed;
      } else {
        return {
          records: [],
          skipped: 0,
          error: 'Invalid schema: expected RFC-7946 FeatureCollection or array of detection objects.',
        };
      }

      const records = [];
      let skipped = 0;
      rawItems.forEach((item, idx) => {
        if (!item || typeof item !== 'object') {
          skipped += 1;
          return;
        }
        const normalized = normalizeImportedDetection(item, idx + 1, 'geojson');
        if (normalized) records.push(normalized);
        else skipped += 1;
      });

      if (!records.length) {
        return {
          records: [],
          skipped,
          error: 'No valid features with finite Point coordinates [lon, lat] found in GeoJSON.',
        };
      }
      return { records, skipped, error: null };
    } catch (err) {
      return {
        records: [],
        skipped: 0,
        error: `Invalid JSON syntax: ${err instanceof Error ? err.message : 'parse failure'}`,
      };
    }
  },
};

/* ==========================================================================
   MODULE 2: NavICTelemetry — IRNSS Datum Formatting & Flight Path Anchoring
   ========================================================================== */

export const NavICTelemetry = {
  /**
   * Format an ISO-8601 timestamp into dual UTC and IST (UTC+05:30) display strings.
   * @param {string} isoString - ISO-8601 timestamp string.
   * @returns {{ utc: string, ist: string, combined: string, iso: string }} Dual formatted timestamps.
   */
  formatUtcIst(isoString) {
    const parsed = new Date(isoString);
    const date = Number.isNaN(parsed.getTime())
      ? new Date(CONFIG.DEFAULT_NAVIC_TELEMETRY.navicTimestamp)
      : parsed;
    const pad = (n) => String(n).padStart(2, '0');

    const utc =
      `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())} ` +
      `${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}:${pad(date.getUTCSeconds())} UTC`;

    const istDate = new Date(date.getTime() + CONFIG.IST_OFFSET_MINUTES * 60 * 1000);
    const ist =
      `${istDate.getUTCFullYear()}-${pad(istDate.getUTCMonth() + 1)}-${pad(istDate.getUTCDate())} ` +
      `${pad(istDate.getUTCHours())}:${pad(istDate.getUTCMinutes())}:${pad(istDate.getUTCSeconds())} IST`;

    return { utc, ist, combined: `${utc} / ${ist}`, iso: date.toISOString() };
  },

  /**
   * Generate a simulated UAV NavIC sortie flight path anchored around the current NavIC datum.
   * @param {typeof CONFIG.DEFAULT_NAVIC_TELEMETRY} telemetry - NavIC UAV telemetry.
   * @returns {Array<[number, number]>} Waypoint coordinates `[lat, lon]` in WGS-84/NavIC datum.
   */
  buildAnchoredFlightPath(telemetry) {
    const t = SecurityGuard.clampNavICTelemetry(telemetry);
    const b = CONFIG.NAVIC_BOUNDS;
    return CONFIG.FLIGHT_PATH_OFFSETS.map(([dLat, dLon]) => [
      Number(clampNumber(t.lat + dLat, b.LAT_MIN, b.LAT_MAX, t.lat).toFixed(6)),
      Number(clampNumber(t.lon + dLon, b.LON_MIN, b.LON_MAX, t.lon).toFixed(6)),
    ]);
  },
};

/* ==========================================================================
   MODULE 3: GeoProjection — NavIC Pinhole Camera Projection & <=10m Gate
   ========================================================================== */

export const GeoProjection = {
  /**
   * Compute nadir Ground Sample Distance (GSD) in meters per pixel from NavIC altitude and optics.
   * @param {typeof CONFIG.DEFAULT_NAVIC_TELEMETRY} telemetry - Clamped NavIC telemetry & intrinsics.
   * @returns {number} Ground Sample Distance in meters/pixel.
   * @throws {RangeError} Never throws on valid inputs; values are safely clamped.
   */
  computeGSD(telemetry) {
    const t = SecurityGuard.clampNavICTelemetry(telemetry);
    return (t.altitudeM * t.sensorWidthMm) / (t.focalLengthMm * t.imageWidthPx);
  },

  /**
   * Project pixel center (u, v) to NavIC/WGS-84 ground coordinates (lat, lon)
   * using pinhole camera geometry and UAV attitude (yaw, pitch, roll).
   * @param {number} u - Horizontal pixel coordinate in `[0, imageWidthPx]`.
   * @param {number} v - Vertical pixel coordinate in `[0, imageHeightPx]`.
   * @param {typeof CONFIG.DEFAULT_NAVIC_TELEMETRY} telemetry - NavIC UAV telemetry & camera intrinsics.
   * @returns {{ lat: number, lon: number, eastM: number, northM: number, gsdMPerPx: number, positioningSource: string, navicTimestamp: string }} Projected NavIC ground point.
   * @throws {TypeError} If `u` or `v` are non-numeric (`NaN`).
   */
  pixelToGeo(u, v, telemetry) {
    if (!Number.isFinite(Number(u)) || !Number.isFinite(Number(v))) {
      throw new TypeError('Pixel coordinates (u, v) must be finite numbers.');
    }
    const t = SecurityGuard.clampNavICTelemetry(telemetry);
    const m = CONFIG.ACCURACY_MODEL;
    const b = CONFIG.NAVIC_BOUNDS;

    const focalPx = (t.focalLengthMm / t.sensorWidthMm) * t.imageWidthPx;
    const alphaX = Math.atan2(Number(u) - t.imageWidthPx / 2, focalPx);
    const alphaY = Math.atan2(t.imageHeightPx / 2 - Number(v), focalPx);

    const effAngleY = clampNumber(alphaY + degToRad(t.pitchDeg), -m.MAX_RAY_ANGLE_RAD, m.MAX_RAY_ANGLE_RAD, 0);
    const effAngleX = clampNumber(alphaX + degToRad(t.rollDeg), -m.MAX_RAY_ANGLE_RAD, m.MAX_RAY_ANGLE_RAD, 0);

    const groundForwardM = t.altitudeM * Math.tan(effAngleY);
    const groundRightM =
      (t.altitudeM * Math.tan(effAngleX)) / Math.max(m.MIN_COS_FLOOR, Math.cos(effAngleY));

    const yawRad = degToRad(t.yawDeg);
    const eastM = groundForwardM * Math.sin(yawRad) + groundRightM * Math.cos(yawRad);
    const northM = groundForwardM * Math.cos(yawRad) - groundRightM * Math.sin(yawRad);

    const metersPerDegLon =
      CONFIG.METERS_PER_DEG_LAT * Math.max(m.MIN_LAT_COS_FLOOR, Math.cos(degToRad(t.lat)));

    return {
      lat: Number(clampNumber(t.lat + northM / CONFIG.METERS_PER_DEG_LAT, b.LAT_MIN, b.LAT_MAX, t.lat).toFixed(6)),
      lon: Number(clampNumber(t.lon + eastM / metersPerDegLon, b.LON_MIN, b.LON_MAX, t.lon).toFixed(6)),
      eastM: Number(eastM.toFixed(2)),
      northM: Number(northM.toFixed(2)),
      gsdMPerPx: Number(GeoProjection.computeGSD(t).toFixed(4)),
      positioningSource: 'NavIC_Simulated',
      navicTimestamp: t.navicTimestamp,
    };
  },

  /**
   * Estimate root-sum-square (RSS) horizontal positional error (m) from NavIC L5/S-band SPS,
   * IMU attitude jitter, terrain relief displacement, and GSD quantization.
   * Benchmarked against `CONFIG.NAVIC_ACCURACY_TARGET_M` (<= 10.0m).
   * @param {typeof CONFIG.DEFAULT_NAVIC_TELEMETRY} telemetry - NavIC UAV telemetry.
   * @param {number} [radialFraction=0.25] - Normalized radial offset from image principal point.
   * @returns {{ meanErrorM: number, gsdCmPerPx: number, thresholdM: number, status: 'PASS'|'WARNING', positioningSource: string, components: { navicM: number, attitudeM: number, reliefM: number, gsdM: number } }} Accuracy benchmark breakdown.
   */
  estimateAccuracy(telemetry, radialFraction = CONFIG.ACCURACY_MODEL.DEFAULT_RADIAL_FRACTION) {
    const t = SecurityGuard.clampNavICTelemetry(telemetry);
    const m = CONFIG.ACCURACY_MODEL;
    const pitchAbs = Math.abs(t.pitchDeg);
    const rollAbs = Math.abs(t.rollDeg);
    const gsd = GeoProjection.computeGSD(t);

    const navicUncertaintyM = m.NAVIC_L5_S_UNCERTAINTY_M;
    const attitudeErrM =
      t.altitudeM *
      Math.tan(degToRad(m.IMU_ATTITUDE_ERROR_DEG)) *
      (1 + pitchAbs / m.PITCH_SENSITIVITY_DEG + rollAbs / m.ROLL_SENSITIVITY_DEG);
    const reliefDisplacementM =
      m.RELIEF_DISPLACEMENT_COEFF *
      t.altitudeM *
      (1 + (pitchAbs + rollAbs) / m.RELIEF_ANGLE_DIVISOR_DEG) *
      (m.RELIEF_RADIAL_BASE + radialFraction);
    const gsdQuantizationM = gsd * m.GSD_QUANTIZATION_FACTOR;

    const meanErrorM = Number(
      Math.sqrt(
        navicUncertaintyM ** 2 +
          attitudeErrM ** 2 +
          reliefDisplacementM ** 2 +
          gsdQuantizationM ** 2
      ).toFixed(2)
    );

    return {
      meanErrorM,
      gsdCmPerPx: Number((gsd * 100).toFixed(2)),
      thresholdM: CONFIG.NAVIC_ACCURACY_TARGET_M,
      status: meanErrorM <= CONFIG.NAVIC_ACCURACY_TARGET_M ? 'PASS' : 'WARNING',
      positioningSource: 'NavIC_Simulated',
      components: {
        navicM: Number(navicUncertaintyM.toFixed(2)),
        attitudeM: Number(attitudeErrM.toFixed(2)),
        reliefM: Number(reliefDisplacementM.toFixed(2)),
        gsdM: Number(gsdQuantizationM.toFixed(2)),
      },
    };
  },

  /**
   * Recompute NavIC georeferenced coordinates and error bounds for every detection record.
   * @param {Array<object>} detections - Array of raw or existing detection records.
   * @param {typeof CONFIG.DEFAULT_NAVIC_TELEMETRY} telemetry - Current NavIC UAV telemetry.
   * @returns {Array<object>} Georeferenced detections tagged with `positioning_source` and `navic_timestamp`.
   */
  georeferenceDetections(detections, telemetry) {
    const t = SecurityGuard.clampNavICTelemetry(telemetry);
    const baseAcc = GeoProjection.estimateAccuracy(t, CONFIG.ACCURACY_MODEL.DEFAULT_RADIAL_FRACTION);

    return (Array.isArray(detections) ? detections : []).map((det) => {
      const [nx, ny, nw, nh] = Array.isArray(det.bboxNorm) ? det.bboxNorm : [0.2, 0.2, 0.1, 0.1];
      const x = Math.round(nx * t.imageWidthPx);
      const y = Math.round(ny * t.imageHeightPx);
      const w = Math.round(nw * t.imageWidthPx);
      const h = Math.round(nh * t.imageHeightPx);
      const radialFraction = Math.hypot(nx + nw / 2 - 0.5, ny + nh / 2 - 0.5);

      const hasImportedCoords =
        det.source === 'csv' && typeof det.csvLat === 'number' && typeof det.csvLon === 'number';
      const geo = hasImportedCoords
        ? { lat: det.csvLat, lon: det.csvLon, eastM: 0, northM: 0 }
        : GeoProjection.pixelToGeo(x + w / 2, y + h / 2, t);

      const objAcc = GeoProjection.estimateAccuracy(t, radialFraction);
      return {
        ...det,
        bbox: [x, y, w, h],
        lat: geo.lat,
        lon: geo.lon,
        positioning_source: 'NavIC_Simulated',
        navic_timestamp: t.navicTimestamp,
        estimated_accuracy_m: hasImportedCoords
          ? Number(Math.min(baseAcc.meanErrorM, CONFIG.ACCURACY_MODEL.CSV_IMPORT_MAX_ERROR_M).toFixed(2))
          : objAcc.meanErrorM,
      };
    });
  },

  /**
   * Compute great-circle Haversine distance in kilometers between two NavIC/WGS-84 points.
   * @param {number} lat1 - Origin latitude in degrees.
   * @param {number} lon1 - Origin longitude in degrees.
   * @param {number} lat2 - Destination latitude in degrees.
   * @param {number} lon2 - Destination longitude in degrees.
   * @returns {number} Distance in kilometers rounded to 2 decimal places.
   */
  haversineKm(lat1, lon1, lat2, lon2) {
    const dLat = degToRad(lat2 - lat1);
    const dLon = degToRad(lon2 - lon1);
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(degToRad(lat1)) * Math.cos(degToRad(lat2)) * Math.sin(dLon / 2) ** 2;
    return Number(
      (2 * CONFIG.EARTH_RADIUS_KM * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))).toFixed(2)
    );
  },
};

/* ==========================================================================
   MODULE 3B: MultiTemporalAnalysis — Pre/Post Change & Severity Index
   ========================================================================== */

export const MultiTemporalAnalysis = {
  /**
   * Compute multi-temporal structural impact and weighted severity index across active detections.
   * @param {Array<object>} detections - Georeferenced post-disaster detections.
   * @param {Array<object>} [floodPolygons=[]] - Inundated zone polygons.
   * @returns {{ totalAssets: number, impactedAssets: number, weightedSeverityIndex: number, floodedZoneCount: number }} Multi-temporal change metrics.
   * @throws {TypeError} If `detections` is not an array.
   */
  computeChangeMetrics(detections, floodPolygons = []) {
    if (!Array.isArray(detections)) {
      throw new TypeError('detections must be an array for multi-temporal analysis.');
    }
    const weights = CONFIG.SEVERITY_TIER_WEIGHTS;
    const maxWeight = weights['Severe Damage'];
    let weightSum = 0;
    let impactedAssets = 0;

    for (const d of detections) {
      const w = Object.prototype.hasOwnProperty.call(weights, d.damage_tier)
        ? weights[d.damage_tier]
        : weights['Moderate Damage'];
      weightSum += w;
      if (w > 0) impactedAssets += 1;
    }

    const weightedSeverityIndex = detections.length
      ? Number(((weightSum / (detections.length * maxWeight)) * 100).toFixed(1))
      : 0;

    return {
      totalAssets: detections.length,
      impactedAssets,
      weightedSeverityIndex,
      floodedZoneCount: Array.isArray(floodPolygons) ? floodPolygons.length : 0,
    };
  },
};

/* ==========================================================================
   MODULE 4: AgentPipeline — Damage Analytics, Triage & 5-Agent Reasoning
   ========================================================================== */

/**
 * Create an empty sector accumulator entry.
 * @param {string} sectorName - Operational sector label.
 * @returns {object} Initialized sector tally object.
 */
function createSectorAccumulator(sectorName) {
  return {
    sector: sectorName,
    total: 0,
    persons: 0,
    vehicles: 0,
    buildings: 0,
    floodZones: 0,
    severeCount: 0,
    moderateCount: 0,
    lowCount: 0,
    noneCount: 0,
    blockedRoads: 0,
    openRoads: 0,
    latSum: 0,
    lonSum: 0,
  };
}

/**
 * Determine route accessibility copy and status tone for a sector.
 * @param {object} sector - Sector summary record.
 * @returns {{ routeStatus: string, routeTone: 'blocked'|'partial'|'open' }} Route status metadata.
 */
function classifySectorRouteStatus(sector) {
  if (sector.blockedRoads > 0 && sector.openRoads === 0) {
    return {
      routeStatus: 'Submerged — Waterborne / Aerial Insertion Required',
      routeTone: 'blocked',
    };
  }
  if (sector.blockedRoads > 0 && sector.openRoads > 0) {
    return {
      routeStatus: 'Partially Blocked — Alternate Bypass Corridor Open',
      routeTone: 'partial',
    };
  }
  return {
    routeStatus: 'Open — Surface Ambulance & Truck Access Verified',
    routeTone: 'open',
  };
}

/**
 * Assign simulated NDRF/SDRF dispatch team and equipment loadout based on sector priority.
 * @param {'CRITICAL'|'HIGH'|'MODERATE'} priority - Computed sector priority tier.
 * @param {number} idx - Zero-based rank index.
 * @returns {{ assignedTeam: string, equipment: Array<string> }} Team & equipment bundle.
 */
function selectDispatchPackage(priority, idx) {
  if (priority === 'CRITICAL') {
    return {
      assignedTeam: `NDRF Swift-Water Team ${idx + 1} + Trauma Medics`,
      equipment: [
        '2x Inflatable Rescue Boats (OBM)',
        'NavIC-Guided Thermal Drone Relay',
        'Life Jackets & Rope Throw Bags',
        'Field Trauma Stabilisation Kit',
      ],
    };
  }
  if (priority === 'HIGH') {
    return {
      assignedTeam: `NDRF/SDRF Evacuation Squad ${idx + 1}`,
      equipment: [
        '1x Motorized Rescue Dinghy',
        'High-Clearance Troop Carrier',
        'Portable Dewatering Pump',
        'Drinking Water & Ration Packs',
      ],
    };
  }
  return {
    assignedTeam: 'SDRF Rapid Assessment Unit',
    equipment: ['4x4 Utility Vehicle', 'Emergency Medical Kit', 'NavIC VHF Comms Relay'],
  };
}

/**
 * Build Vision & Damage agent steps (Agents 01 and 02).
 * @param {object} ctx - Aggregated pipeline context.
 * @returns {Array<object>} Agent 1 and Agent 2 structured reasoning records.
 */
function buildVisionAndDamageAgents(ctx) {
  return [
    {
      id: 'vision',
      step: 1,
      name: 'Vision Agent',
      role: 'Multi-class Edge Object Detection & Confidence Triage',
      inputs: [
        `Active UAV RGB frame (${ctx.t.imageWidthPx}x${ctx.t.imageHeightPx} px) synced to NavIC fix ${ctx.tsFmt.utc}`,
        'Classes enabled: Person, Vehicle, Building, Flood_Affected_Area',
        `Total candidate detections ingested: ${ctx.detections.length}`,
      ],
      reasoning: [
        'Ran simulated edge detector sweep across orthorectified frame quadrants.',
        `Extracted ${ctx.classCounts.Person} Person, ${ctx.classCounts.Vehicle} Vehicle, ${ctx.classCounts.Building} Building, and ${ctx.classCounts.Flood_Affected_Area} Flood_Affected_Area detections.`,
        `Mean detection confidence calibrated at ${ctx.avgConf}% with non-maximum suppression applied.`,
      ],
      outputs: [
        `Structured detection payload (${ctx.detections.length} objects)`,
        `High-urgency human detections flagged: ${ctx.classCounts.Person}`,
        `Mean model confidence: ${ctx.avgConf}% [SIMULATED]`,
      ],
    },
    {
      id: 'damage',
      step: 2,
      name: 'Damage Assessment Agent',
      role: 'Inundation Depth & 4-Tier Structural Severity Classification',
      inputs: [
        `Pre- vs. Post-disaster change footprint & ${ctx.detections.length} Vision Agent detections`,
        `ISRO-DMSP 4-tier structural impact rubric (Severity Index: ${ctx.change.weightedSeverityIndex}/100)`,
      ],
      reasoning: [
        'Cross-referenced flooded water mask against building footprints and stalled vehicle signatures.',
        `Classified ${ctx.dmg['Severe Damage']} Severe, ${ctx.dmg['Moderate Damage']} Moderate, ${ctx.dmg['Low Damage']} Low, and ${ctx.dmg['No Visible Damage']} No Visible Damage records.`,
        'Detected rooftop isolation patterns in riverfront sectors indicating >1.4m simulated flood depth.',
      ],
      outputs: [
        `Severe Damage: ${ctx.dmg['Severe Damage']} | Moderate: ${ctx.dmg['Moderate Damage']}`,
        `Low Damage: ${ctx.dmg['Low Damage']} | No Visible: ${ctx.dmg['No Visible Damage']}`,
        'Primary inundation corridor: Brahmaputra Floodplain — Sector A & B [SIMULATED]',
      ],
    },
  ];
}

/**
 * Build Geospatial, Priority, and Response agent steps (Agents 03, 04, and 05).
 * @param {object} ctx - Aggregated pipeline context.
 * @returns {Array<object>} Agent 3, Agent 4, and Agent 5 structured reasoning records.
 */
function buildGeoPriorityAndResponseAgents(ctx) {
  const w = CONFIG.PRIORITY_WEIGHTS;
  return [
    {
      id: 'geospatial',
      step: 3,
      name: 'Geospatial Agent (NavIC / IRNSS)',
      role: `NavIC Pinhole Georeferencing, <=${CONFIG.NAVIC_ACCURACY_TARGET_M}m Accuracy Gate & Road Accessibility`,
      inputs: [
        `NavIC (IRNSS) UAV Fix: ${ctx.t.lat.toFixed(4)}°N, ${ctx.t.lon.toFixed(4)}°E @ ${ctx.t.altitudeM}m Ellipsoidal Alt [SIMULATED]`,
        `Fix Timestamp: ${ctx.tsFmt.combined}`,
        `Attitude (Yaw ${ctx.t.yawDeg}°, Pitch ${ctx.t.pitchDeg}°, Roll ${ctx.t.rollDeg}°) & Focal ${ctx.t.focalLengthMm}mm`,
      ],
      reasoning: [
        `Computed GSD = ${ctx.acc.gsdCmPerPx} cm/px and projected all ${ctx.detections.length} bounding-box centers from the NavIC (IRNSS) datum.`,
        `Evaluated simulated NavIC positional error = ${ctx.acc.meanErrorM}m against <= ${ctx.acc.thresholdM}m ISRO-DMSP target -> ${ctx.acc.status}.`,
        `Audited corridor accessibility: ${ctx.blockedCount} road link(s) submerged/blocked, ${ctx.openCount} bypass corridor(s) open to hospitals/shelters.`,
      ],
      outputs: [
        `NavIC Georeferencing Gate: ${ctx.acc.status} (${ctx.acc.meanErrorM}m <= ${ctx.acc.thresholdM}m target)`,
        `NavIC-projected GeoJSON points ready: ${ctx.detections.length} (positioning_source: NavIC_Simulated)`,
        `Accessible facilities verified: ${ctx.facilities.filter((f) => f.accessible).length}/${ctx.facilities.length}`,
      ],
    },
    {
      id: 'priority',
      step: 4,
      name: 'Priority Agent',
      role: 'Weighted Vulnerability Scoring & Sector Triage',
      inputs: [
        `NavIC-georeferenced detections grouped across ${ctx.rankedSectors.length} operational sectors`,
        `Weights: Person (${w.PERSON}), Severe Damage (${w.SEVERE}), Blocked Road (${w.BLOCKED_ROAD}), Flood Zone (${w.FLOOD_ZONE})`,
      ],
      reasoning: [
        'Aggregated human exposure, structural damage density, and road cutoffs per sector.',
        ctx.rankedSectors.length
          ? `Top priority sector: ${ctx.rankedSectors[0].sector} with Risk Score ${ctx.rankedSectors[0].riskScore}/100 (${ctx.rankedSectors[0].priority}).`
          : 'No active detections present; awaiting scenario or ingestion data.',
        `Ranked ${ctx.rankedSectors.filter((s) => s.priority === 'CRITICAL').length} CRITICAL, ${ctx.rankedSectors.filter((s) => s.priority === 'HIGH').length} HIGH, and ${ctx.rankedSectors.filter((s) => s.priority === 'MODERATE').length} MODERATE sectors.`,
      ],
      outputs: ctx.rankedSectors.length
        ? ctx.rankedSectors.map(
            (s) => `${s.sector}: ${s.priority} (Risk ${s.riskScore}/100 · ${s.persons} person(s))`
          )
        : ['No sectors ranked yet — load sample scenario or ingest data.'],
    },
    {
      id: 'response',
      step: 5,
      name: 'Response Planning Agent',
      role: 'Explainable NDRF/Medical Dispatch & NavIC Route Allocation',
      inputs: [
        `Ranked sector triage matrix (${ctx.rankedSectors.length} sectors)`,
        'Available simulated response assets: NDRF swift-water boats, SDRF squads, trauma medics',
      ],
      reasoning: [
        'Matched swift-water rescue boats to sectors with submerged road access and rooftop stranded civilians.',
        'Assigned bypass corridors from NavIC coordinates to nearest accessible hospital/relief shelter.',
        'Tagged every dispatch recommendation with explicit [SIMULATED RECOMMENDATION] audit provenance.',
      ],
      outputs: ctx.plans.length
        ? ctx.plans.map(
            (p) => `${p.zone} -> ${p.assignedTeam} via ${p.nearestFacility.split(' (')[0]} [SIMULATED]`
          )
        : ['No deployment orders generated yet.'],
    },
  ];
}

export const AgentPipeline = {
  /**
   * Count active detections across the 4 ISRO-DMSP structural damage severity tiers.
   * @param {Array<object>} detections - Active detection records.
   * @returns {Record<string, number>} Map of damage tier label to detection count.
   */
  summarizeDamage(detections) {
    const counts = {
      'No Visible Damage': 0,
      'Low Damage': 0,
      'Moderate Damage': 0,
      'Severe Damage': 0,
    };
    for (const d of Array.isArray(detections) ? detections : []) {
      if (Object.prototype.hasOwnProperty.call(counts, d.damage_tier)) {
        counts[d.damage_tier] += 1;
      } else {
        counts['Moderate Damage'] += 1;
      }
    }
    return counts;
  },

  /**
   * Aggregate detections and road blockages per operational sector with centroid coordinates.
   * @param {Array<object>} detections - Georeferenced detection records.
   * @param {Array<object>} [roadSegments=[]] - Road segment accessibility overlays.
   * @returns {Array<object>} Per-sector telemetry summaries with centroids.
   */
  summarizeSectors(detections, roadSegments = []) {
    const map = new Map(CONFIG.DEFAULT_SECTORS.map((name) => [name, createSectorAccumulator(name)]));

    for (const d of Array.isArray(detections) ? detections : []) {
      const key = d.sector || CONFIG.DEFAULT_SECTORS[0];
      if (!map.has(key)) map.set(key, createSectorAccumulator(key));
      const s = map.get(key);
      s.total += 1;
      if (d.class === 'Person') s.persons += 1;
      else if (d.class === 'Vehicle') s.vehicles += 1;
      else if (d.class === 'Building') s.buildings += 1;
      else if (d.class === 'Flood_Affected_Area') s.floodZones += 1;

      if (d.damage_tier === 'Severe Damage') s.severeCount += 1;
      else if (d.damage_tier === 'Moderate Damage') s.moderateCount += 1;
      else if (d.damage_tier === 'Low Damage') s.lowCount += 1;
      else s.noneCount += 1;

      if (typeof d.lat === 'number' && typeof d.lon === 'number') {
        s.latSum += d.lat;
        s.lonSum += d.lon;
      }
    }

    for (const road of Array.isArray(roadSegments) ? roadSegments : []) {
      const s = map.get(road.sector);
      if (!s) continue;
      if (road.status === 'BLOCKED') s.blockedRoads += 1;
      else s.openRoads += 1;
    }

    return Array.from(map.values()).map((s) => ({
      ...s,
      centerLat:
        s.total > 0 ? Number((s.latSum / s.total).toFixed(5)) : CONFIG.DEFAULT_NAVIC_TELEMETRY.lat,
      centerLon:
        s.total > 0 ? Number((s.lonSum / s.total).toFixed(5)) : CONFIG.DEFAULT_NAVIC_TELEMETRY.lon,
    }));
  },

  /**
   * Compute weighted vulnerability scores (0-100) and assign CRITICAL / HIGH / MODERATE tiers.
   * @param {Array<object>} detections - Active detection records.
   * @param {Array<object>} [roadSegments=[]] - Road segment overlays.
   * @returns {Array<object>} Sectors sorted descending by riskScore.
   */
  computePrioritySectors(detections, roadSegments = []) {
    const w = CONFIG.PRIORITY_WEIGHTS;
    const th = CONFIG.PRIORITY_THRESHOLDS;
    return AgentPipeline.summarizeSectors(detections, roadSegments)
      .filter((s) => s.total > 0)
      .map((s) => {
        const rawScore =
          s.persons * w.PERSON +
          s.severeCount * w.SEVERE +
          s.blockedRoads * w.BLOCKED_ROAD +
          s.floodZones * w.FLOOD_ZONE +
          s.moderateCount * w.MODERATE +
          s.vehicles * w.VEHICLE;
        const riskScore = Math.min(th.MAX_SCORE, Math.round(rawScore));
        let priority = 'MODERATE';
        if (
          riskScore >= th.CRITICAL_SCORE ||
          (s.persons >= th.CRITICAL_MIN_PERSONS && s.severeCount >= th.CRITICAL_MIN_SEVERE)
        ) {
          priority = 'CRITICAL';
        } else if (riskScore >= th.HIGH_SCORE || s.severeCount >= th.HIGH_MIN_SEVERE) {
          priority = 'HIGH';
        }
        return { ...s, riskScore, priority };
      })
      .sort((a, b) => b.riskScore - a.riskScore);
  },

  /**
   * Locate the nearest accessible hospital or relief shelter using Haversine distance.
   * @param {number} lat - Sector centroid latitude.
   * @param {number} lon - Sector centroid longitude.
   * @param {Array<object>} [facilities=[]] - List of medical/shelter facilities.
   * @returns {object} Nearest prioritized accessible facility.
   */
  findNearestFacility(lat, lon, facilities = []) {
    if (!Array.isArray(facilities) || !facilities.length) {
      return {
        name: 'District Emergency Control Point',
        type: 'Shelter',
        distanceKm: 2.1,
        accessible: true,
      };
    }
    return facilities
      .map((f) => ({ ...f, distanceKm: GeoProjection.haversineKm(lat, lon, f.lat, f.lon) }))
      .sort((a, b) => (a.accessible !== b.accessible ? (a.accessible ? -1 : 1) : a.distanceKm - b.distanceKm))[0];
  },

  /**
   * Generate explainable, priority-ordered NDRF/SDRF deployment plans tagged with simulation provenance.
   * @param {Array<object>} detections - Georeferenced detections.
   * @param {Array<object>} [roadSegments=[]] - Road accessibility segments.
   * @param {Array<object>} [facilities=[]] - Medical and shelter facilities.
   * @returns {Array<object>} Ordered list of dispatch plan objects.
   */
  generateResponsePlans(detections, roadSegments = [], facilities = []) {
    return AgentPipeline.computePrioritySectors(detections, roadSegments).map((s, idx) => {
      const nearest = AgentPipeline.findNearestFacility(s.centerLat, s.centerLon, facilities);
      const { routeStatus, routeTone } = classifySectorRouteStatus(s);
      const { assignedTeam, equipment } = selectDispatchPackage(s.priority, idx);

      const justification =
        `[SIMULATED RECOMMENDATION] Weighted vulnerability index ${s.riskScore}/100 driven by ` +
        `${s.persons} stranded person detection(s), ${s.severeCount} severe damage marker(s), ` +
        `${s.floodZones} inundated zone(s), and ${s.blockedRoads} blocked road link(s). ` +
        `NavIC-referenced nearest accessible support: ${nearest.name} (${nearest.distanceKm} km).`;

      return {
        id: `PLAN-${idx + 1}`,
        zone: s.sector,
        priority: s.priority,
        riskScore: s.riskScore,
        strandedPersons: s.persons,
        severeMarkers: s.severeCount,
        assignedTeam,
        equipment,
        nearestFacility: `${nearest.name} (${nearest.type}, ${nearest.distanceKm} km)`,
        routeStatus,
        routeTone,
        justification,
        centerLat: s.centerLat,
        centerLon: s.centerLon,
      };
    });
  },

  /**
   * Build structured reasoning telemetry for all 5 collaborative ISRO-DMSP disaster agents.
   * @param {Array<object>} detections - Georeferenced detection records.
   * @param {typeof CONFIG.DEFAULT_NAVIC_TELEMETRY} telemetry - NavIC UAV telemetry.
   * @param {Array<object>} [roadSegments=[]] - Road segment overlays.
   * @param {Array<object>} [facilities=[]] - Medical/shelter facility overlays.
   * @returns {Array<object>} Ordered array of 5 collaborative agent step objects.
   */
  buildPipelineData(detections, telemetry, roadSegments = [], facilities = []) {
    const safeDetections = Array.isArray(detections) ? detections : [];
    const safeRoads = Array.isArray(roadSegments) ? roadSegments : [];
    const safeFacilities = Array.isArray(facilities) ? facilities : [];
    const t = SecurityGuard.clampNavICTelemetry(telemetry);
    const classCounts = { Person: 0, Vehicle: 0, Building: 0, Flood_Affected_Area: 0 };
    let confSum = 0;

    for (const d of safeDetections) {
      if (Object.prototype.hasOwnProperty.call(classCounts, d.class)) classCounts[d.class] += 1;
      confSum += Number(d.confidence) || 0;
    }

    const blockedCount = safeRoads.filter((r) => r.status === 'BLOCKED').length;
    const ctx = {
      t,
      detections: safeDetections,
      facilities: safeFacilities,
      acc: GeoProjection.estimateAccuracy(t),
      dmg: AgentPipeline.summarizeDamage(safeDetections),
      change: MultiTemporalAnalysis.computeChangeMetrics(safeDetections),
      rankedSectors: AgentPipeline.computePrioritySectors(safeDetections, safeRoads),
      plans: AgentPipeline.generateResponsePlans(safeDetections, safeRoads, safeFacilities),
      tsFmt: NavICTelemetry.formatUtcIst(t.navicTimestamp),
      classCounts,
      avgConf: safeDetections.length ? ((confSum / safeDetections.length) * 100).toFixed(1) : '0.0',
      blockedCount,
      openCount: safeRoads.length - blockedCount,
    };

    return [...buildVisionAndDamageAgents(ctx), ...buildGeoPriorityAndResponseAgents(ctx)];
  },
};

/* ==========================================================================
   MODULE 5: ExportManager — RFC-7946 GeoJSON & Formula-Safe RFC-4180 CSV
   ========================================================================== */

export const ExportManager = {
  /**
   * Generate a valid RFC-7946 GeoJSON FeatureCollection embedding NavIC datum metadata.
   * @param {Array<object>} detections - Georeferenced detections to serialize.
   * @param {typeof CONFIG.DEFAULT_NAVIC_TELEMETRY} telemetry - Current NavIC telemetry fix.
   * @returns {object} RFC-7946 FeatureCollection JSON object.
   * @throws {TypeError} If `detections` is not an array.
   */
  buildGeoJson(detections, telemetry) {
    if (!Array.isArray(detections)) {
      throw new TypeError('detections must be an array to build GeoJSON.');
    }
    const t = SecurityGuard.clampNavICTelemetry(telemetry);
    const acc = GeoProjection.estimateAccuracy(t);

    return {
      type: 'FeatureCollection',
      name: 'DISASTERX_AI_NavIC_Georeferenced_Detections',
      metadata: {
        system: 'DISASTERX AI (ISRO-DMSP & NavIC/IRNSS Aligned)',
        positioning_source: 'NavIC_Simulated',
        navic_timestamp: t.navicTimestamp,
        simulated: true,
        generated_at: new Date().toISOString(),
        navic_uav_telemetry: t,
        mean_positional_error_m: acc.meanErrorM,
        accuracy_gate: acc.status,
      },
      features: detections.map((d) => ({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [Number(d.lon), Number(d.lat)] },
        properties: {
          id: SecurityGuard.sanitizeText(d.id, 32),
          class: SecurityGuard.sanitizeText(d.class, 40),
          confidence: Number(d.confidence),
          bbox: Array.isArray(d.bbox) ? d.bbox : [0, 0, 0, 0],
          damage_tier: SecurityGuard.sanitizeText(d.damage_tier, 40),
          sector: SecurityGuard.sanitizeText(d.sector || 'Unassigned', 64),
          timestamp: SecurityGuard.sanitizeText(d.timestamp, 48),
          navic_timestamp: SecurityGuard.sanitizeText(d.navic_timestamp || t.navicTimestamp, 48),
          positioning_source: 'NavIC_Simulated',
          estimated_accuracy_m: Number(d.estimated_accuracy_m ?? acc.meanErrorM),
          simulated: true,
        },
      })),
    };
  },

  /**
   * Generate a formula-injection-safe RFC-4180 CSV spreadsheet with NavIC metadata columns.
   * @param {Array<object>} detections - Georeferenced detections to export.
   * @param {typeof CONFIG.DEFAULT_NAVIC_TELEMETRY} [telemetry=CONFIG.DEFAULT_NAVIC_TELEMETRY] - NavIC telemetry fix.
   * @returns {string} Escaped CSV string ready for download.
   * @throws {TypeError} If `detections` is not an array.
   */
  buildCsv(detections, telemetry = CONFIG.DEFAULT_NAVIC_TELEMETRY) {
    if (!Array.isArray(detections)) {
      throw new TypeError('detections must be an array to build CSV.');
    }
    const t = SecurityGuard.clampNavICTelemetry(telemetry);
    const headers = [
      'id',
      'class',
      'confidence',
      'navic_latitude',
      'navic_longitude',
      'bbox_x',
      'bbox_y',
      'bbox_w',
      'bbox_h',
      'damage_tier',
      'sector',
      'timestamp',
      'navic_timestamp',
      'positioning_source',
      'estimated_accuracy_m',
      'data_provenance',
    ];

    const rows = detections.map((d) => {
      const [bx, by, bw, bh] = Array.isArray(d.bbox) ? d.bbox : [0, 0, 0, 0];
      return [
        d.id,
        d.class,
        Number(d.confidence).toFixed(2),
        Number(d.lat).toFixed(6),
        Number(d.lon).toFixed(6),
        bx,
        by,
        bw,
        bh,
        d.damage_tier,
        d.sector || 'Unassigned',
        d.timestamp,
        d.navic_timestamp || t.navicTimestamp,
        'NavIC_Simulated',
        Number(d.estimated_accuracy_m ?? 4.8).toFixed(2),
        d.source === 'csv' ? 'USER_GEO_IMPORT' : 'SIMULATED_NAVIC_EDGE_INFERENCE',
      ]
        .map(SecurityGuard.escapeCsvCell)
        .join(',');
    });

    return [headers.join(','), ...rows].join('\n');
  },
};

/* ==========================================================================
   Sample Flood Scenario & Empty State Factories (Modularized <= 60 lines each)
   ========================================================================== */

const SAMPLE_DETECTION_SPECS = [
  ['DET-101', 'Person', 0.96, [0.22, 0.34, 0.045, 0.075], 'Severe Damage', 'Sector A (Riverfront)', 14, 'Two civilians stranded on submerged tin roof [SIMULATED]'],
  ['DET-102', 'Person', 0.93, [0.28, 0.38, 0.042, 0.072], 'Severe Damage', 'Sector A (Riverfront)', 13, 'Stranded resident signalling UAV from terrace [SIMULATED]'],
  ['DET-103', 'Person', 0.89, [0.61, 0.56, 0.044, 0.074], 'Moderate Damage', 'Sector B (Old Market)', 11, 'Pedestrian isolated near flooded culvert [SIMULATED]'],
  ['DET-104', 'Vehicle', 0.92, [0.47, 0.62, 0.085, 0.075], 'Severe Damage', 'Sector C (NH-37 Link)', 10, 'Partially submerged utility van blocking approach [SIMULATED]'],
  ['DET-105', 'Vehicle', 0.86, [0.76, 0.44, 0.082, 0.068], 'Low Damage', 'Sector D (East Ward)', 9, 'Stalled supply truck on elevated embankment [SIMULATED]'],
  ['DET-106', 'Building', 0.95, [0.18, 0.28, 0.16, 0.18], 'Severe Damage', 'Sector A (Riverfront)', 8, 'Ground floor inundated >1.6m, partial wall scour [SIMULATED]'],
  ['DET-107', 'Building', 0.91, [0.55, 0.47, 0.15, 0.17], 'Moderate Damage', 'Sector B (Old Market)', 7, 'Commercial block surrounded by standing floodwater [SIMULATED]'],
  ['DET-108', 'Building', 0.94, [0.78, 0.21, 0.14, 0.16], 'No Visible Damage', 'Sector D (East Ward)', 6, 'Higher-elevation school compound intact [SIMULATED]'],
  ['DET-109', 'Flood_Affected_Area', 0.97, [0.06, 0.22, 0.36, 0.46], 'Severe Damage', 'Sector A (Riverfront)', 5, 'Primary river overflow channel & embankment breach [SIMULATED]'],
  ['DET-110', 'Flood_Affected_Area', 0.91, [0.43, 0.51, 0.27, 0.32], 'Moderate Damage', 'Sector B (Old Market)', 4, 'Secondary urban drainage backflow zone [SIMULATED]'],
];

/**
 * Build default simulated GIS vector layers (flood polygons, road links, facilities).
 * @returns {{ floodPolygons: Array<object>, roadSegments: Array<object>, facilities: Array<object> }} GIS overlays.
 */
function createSampleGisOverlays() {
  return {
    floodPolygons: [
      {
        id: 'FZ-1',
        name: 'Sector A Primary Inundation Basin [SIMULATED]',
        severity: 'Severe Damage',
        depthM: '1.6m – 2.2m',
        coords: [[26.7528, 94.2006], [26.7534, 94.2038], [26.7506, 94.2044], [26.7496, 94.2011]],
      },
      {
        id: 'FZ-2',
        name: 'Sector B Market Drainage Overflow [SIMULATED]',
        severity: 'Moderate Damage',
        depthM: '0.7m – 1.2m',
        coords: [[26.7512, 94.2036], [26.7518, 94.2063], [26.7494, 94.2065], [26.7491, 94.2039]],
      },
    ],
    roadSegments: [
      {
        id: 'RD-1',
        name: 'Riverfront Embankment Rd',
        sector: 'Sector A (Riverfront)',
        status: 'BLOCKED',
        reason: 'Submerged 1.5m water + debris',
        coords: [[26.7498, 94.2012], [26.7516, 94.2024], [26.7531, 94.2035]],
      },
      {
        id: 'RD-2',
        name: 'NH-37 Feeder Causeway',
        sector: 'Sector C (NH-37 Link)',
        status: 'BLOCKED',
        reason: 'Stalled vehicle + culvert washout',
        coords: [[26.7492, 94.2028], [26.7504, 94.2042]],
      },
      {
        id: 'RD-3',
        name: 'Old Market North Lane',
        sector: 'Sector B (Old Market)',
        status: 'OPEN',
        reason: 'Passable by high-clearance NDRF vehicles',
        coords: [[26.7515, 94.2045], [26.7532, 94.2064], [26.7545, 94.2081]],
      },
      {
        id: 'RD-4',
        name: 'East Ward Bypass Corridor',
        sector: 'Sector D (East Ward)',
        status: 'OPEN',
        reason: 'Elevated road clear for ambulances',
        coords: [[26.7502, 94.2065], [26.7526, 94.2084], [26.7551, 94.2096]],
      },
    ],
    facilities: [
      {
        id: 'FAC-1',
        name: 'Jorhat District Civil Hospital',
        type: 'Hospital',
        lat: 26.7556,
        lon: 94.2098,
        capacity: '48 Trauma Beds Available [SIMULATED]',
        accessible: true,
      },
      {
        id: 'FAC-2',
        name: 'East Ward Govt. School Relief Camp',
        type: 'Relief Shelter',
        lat: 26.7538,
        lon: 94.2079,
        capacity: '320 Evacuees · Dry Rations Ready [SIMULATED]',
        accessible: true,
      },
      {
        id: 'FAC-3',
        name: 'Riverfront Primary Health Post',
        type: 'Hospital',
        lat: 26.7484,
        lon: 94.2008,
        capacity: 'Inundated — Temporarily Inaccessible [SIMULATED]',
        accessible: false,
      },
    ],
  };
}

/**
 * Build sample media metadata records representing pre/post imagery, UAV video, and CSV.
 * @param {number} detectionCount - Active count of sample detections.
 * @returns {object} Media slot descriptor map.
 */
function createSampleMediaMetadata(detectionCount) {
  return {
    preImage: {
      name: 'ISRO_Cartosat3_PreFlood_Jorhat_2026-07-12.png',
      size: '3.82 MB',
      timestamp: '2026-07-12 05:42 UTC',
      status: 'Verified Reference',
      type: 'synthetic-pre',
      dataUrl: null,
    },
    postImage: {
      name: 'UAV_NavIC_PostFlood_Sortie04.png',
      size: '4.14 MB',
      timestamp: '2026-07-19 08:15 UTC',
      status: 'Edge-Analyzed',
      type: 'synthetic-post',
      dataUrl: null,
    },
    uavVideo: {
      name: 'UAV_NavIC_Sortie04_Riverfront_Patrol.webm',
      size: '4.60 MB',
      timestamp: '2026-07-19 08:18 UTC',
      status: 'HUD Sync Ready',
      type: 'synthetic-video',
      objectUrl: null,
    },
    geoCsv: {
      name: 'ISRO_DMSP_NavIC_GroundControl_Jorhat.csv',
      size: '42.8 KB',
      timestamp: '2026-07-19 08:20 UTC',
      status: `${detectionCount} Detections Synced`,
      rowCount: detectionCount,
    },
  };
}

/**
 * Create a complete simulated Brahmaputra Basin flood mission state anchored to NavIC (IRNSS).
 * @returns {object} Initialized mission state object.
 */
export function createSampleFloodScenario() {
  const now = Date.now();
  const rawDetections = SAMPLE_DETECTION_SPECS.map(
    ([id, cls, confidence, bboxNorm, damage_tier, sector, minsAgo, note]) => ({
      id,
      class: cls,
      confidence,
      bboxNorm,
      damage_tier,
      sector,
      timestamp: new Date(now - minsAgo * 60000).toISOString(),
      source: 'simulated',
      note,
    })
  );

  const telemetry = { ...CONFIG.DEFAULT_NAVIC_TELEMETRY, navicTimestamp: new Date().toISOString() };
  const detections = GeoProjection.georeferenceDetections(rawDetections, telemetry);
  const { floodPolygons, roadSegments, facilities } = createSampleGisOverlays();

  return {
    missionName: 'Brahmaputra Basin — Jorhat Flash Flood Corridor [NavIC SIMULATED]',
    scenarioLoaded: true,
    telemetry,
    detections,
    flightPath: NavICTelemetry.buildAnchoredFlightPath(telemetry),
    floodPolygons,
    roadSegments,
    facilities,
    media: createSampleMediaMetadata(detections.length),
    agentStates: { vision: 'Idle', damage: 'Idle', geospatial: 'Idle', priority: 'Idle', response: 'Idle' },
    lastWorkflowRun: null,
  };
}

/**
 * Create a blank standby mission state when resetting browser storage.
 * @returns {object} Empty mission state object.
 */
export function createEmptyState() {
  return {
    missionName: 'Standby — Awaiting Mission Data Ingestion',
    scenarioLoaded: false,
    telemetry: { ...CONFIG.DEFAULT_NAVIC_TELEMETRY },
    detections: [],
    flightPath: [],
    floodPolygons: [],
    roadSegments: [],
    facilities: [],
    media: { preImage: null, postImage: null, uavVideo: null, geoCsv: null },
    agentStates: { vision: 'Idle', damage: 'Idle', geospatial: 'Idle', priority: 'Idle', response: 'Idle' },
    lastWorkflowRun: null,
  };
}

/* Backwards-compatible named aliases for existing imports */
export const DEFAULT_TELEMETRY = CONFIG.DEFAULT_NAVIC_TELEMETRY;
export const computeGSD = GeoProjection.computeGSD;
export const pixelToGeo = GeoProjection.pixelToGeo;
export const estimateGeorefAccuracy = GeoProjection.estimateAccuracy;
export const georeferenceDetections = GeoProjection.georeferenceDetections;
export const haversineKm = GeoProjection.haversineKm;
export const summarizeDamage = AgentPipeline.summarizeDamage;
export const summarizeSectors = AgentPipeline.summarizeSectors;
export const computePrioritySectors = AgentPipeline.computePrioritySectors;
export const generateResponsePlans = AgentPipeline.generateResponsePlans;
export const buildAgentPipelineData = AgentPipeline.buildPipelineData;
export const parseGeospatialCsv = SecurityGuard.parseGeospatialCsv;
export const parseGeospatialJson = SecurityGuard.parseGeospatialJson;
export const escapeCsvCell = SecurityGuard.escapeCsvCell;
export const buildGeoJson = ExportManager.buildGeoJson;
export const buildCsv = ExportManager.buildCsv;
