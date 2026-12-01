/**
 * DISASTERX AI — Core Pure Logic Modules (ISRO-DMSP & NavIC/IRNSS Aligned)
 * Modular ES6+ architecture decoupled from DOM for unit/integration testing and offline execution.
 * Exports: SecurityGuard, NavICTelemetry, GeoProjection, AgentPipeline, ExportManager.
 */

export const STORAGE_KEY = 'disasterx_ai_state_v2_navic';

export const DETECTION_CLASSES = [
  { id: 'Person', label: 'Person', color: '#ef4444' },
  { id: 'Vehicle', label: 'Vehicle', color: '#f59e0b' },
  { id: 'Building', label: 'Building', color: '#00f0ff' },
  { id: 'Flood_Affected_Area', label: 'Flood_Affected_Area', color: '#a855f7' },
];

export const DAMAGE_TIERS = [
  'No Visible Damage',
  'Low Damage',
  'Moderate Damage',
  'Severe Damage',
];

export const ACCURACY_THRESHOLD_M = 10.0;
export const MAX_UPLOAD_BYTES = 50 * 1024 * 1024; // 50 MB hard upload cap

export const ALLOWED_FILE_RULES = {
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
};

export const DEFAULT_NAVIC_TELEMETRY = {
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
};

/**
 * Clamp a numeric value strictly into [min, max], returning fallback if non-finite.
 * @param {number|string} value
 * @param {number} min
 * @param {number} max
 * @param {number} fallback
 * @returns {number}
 */
export function clampNumber(value, min, max, fallback = min) {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, num));
}

export function degToRad(deg) {
  return (deg * Math.PI) / 180;
}

/* ==========================================================================
   MODULE 1: SecurityGuard — Input Validation, Sanitization & Safe Parsing
   ========================================================================== */

export const SecurityGuard = {
  /**
   * Strip dangerous markup, script vectors, control chars, and javascript: schemes.
   * Used in addition to safe DOM textContent bindings for defense-in-depth.
   * @param {unknown} raw
   * @param {number} [maxLen=500]
   * @returns {string}
   */
  sanitizeText(raw, maxLen = 500) {
    const str = String(raw ?? '')
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
      .replace(/<\s*\/?\s*script[^>]*>/gi, '')
      .replace(/[<>]/g, '')
      .replace(/javascript\s*:/gi, '')
      .replace(/on[a-z]+\s*=/gi, '')
      .trim();
    return str.slice(0, maxLen);
  },

  /**
   * Strictly validate and clamp NavIC UAV telemetry & camera intrinsic inputs.
   * Enforces: Lat [-90, 90], Lon [-180, 180], Altitude [1, 10000]m.
   * @param {Record<string, unknown>} raw
   * @returns {typeof DEFAULT_NAVIC_TELEMETRY}
   */
  clampNavICTelemetry(raw = {}) {
    const base = DEFAULT_NAVIC_TELEMETRY;
    const rawTs = typeof raw.navicTimestamp === 'string' ? raw.navicTimestamp.trim() : '';
    const safeTs = rawTs
      ? SecurityGuard.sanitizeText(rawTs, 64)
      : base.navicTimestamp;

    return {
      lat: Number(clampNumber(raw.lat, -90, 90, base.lat).toFixed(6)),
      lon: Number(clampNumber(raw.lon, -180, 180, base.lon).toFixed(6)),
      altitudeM: Number(clampNumber(raw.altitudeM, 1, 10000, base.altitudeM).toFixed(2)),
      yawDeg: Number(clampNumber(raw.yawDeg, -180, 360, base.yawDeg).toFixed(2)),
      pitchDeg: Number(clampNumber(raw.pitchDeg, -60, 60, base.pitchDeg).toFixed(2)),
      rollDeg: Number(clampNumber(raw.rollDeg, -60, 60, base.rollDeg).toFixed(2)),
      focalLengthMm: Number(clampNumber(raw.focalLengthMm, 1, 500, base.focalLengthMm).toFixed(2)),
      sensorWidthMm: Number(clampNumber(raw.sensorWidthMm, 1, 100, base.sensorWidthMm).toFixed(2)),
      imageWidthPx: Math.round(clampNumber(raw.imageWidthPx, 64, 16384, base.imageWidthPx)),
      imageHeightPx: Math.round(clampNumber(raw.imageHeightPx, 64, 16384, base.imageHeightPx)),
      navicTimestamp: safeTs,
      positioningSource: 'NavIC_Simulated',
    };
  },

  /**
   * Validate an uploaded File-like object against strict MIME, extension, and <= 50 MB size rules.
   * @param {{ name?: string, type?: string, size?: number } | null | undefined} file
   * @param {'image'|'video'|'csv'} kind
   * @returns {{ valid: boolean, error: string | null }}
   */
  validateUploadedFile(file, kind) {
    const rule = ALLOWED_FILE_RULES[kind];
    if (!rule) {
      return { valid: false, error: 'Unsupported upload category.' };
    }
    if (!file || typeof file.name !== 'string') {
      return { valid: false, error: 'No file selected.' };
    }
    const size = Number(file.size);
    if (!Number.isFinite(size) || size <= 0) {
      return { valid: false, error: 'Uploaded file is empty or unreadable.' };
    }
    if (size > MAX_UPLOAD_BYTES) {
      return {
        valid: false,
        error: `File exceeds the 50 MB maximum limit (${(size / (1024 * 1024)).toFixed(1)} MB).`,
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
   * Escape a single CSV cell per RFC-4180 and neutralize spreadsheet formula injection
   * by prefixing leading =, +, -, @, tab, or carriage return with a single quote.
   * @param {unknown} value
   * @returns {string}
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
   * Safely parse an external geospatial CSV string without eval() or dynamic execution.
   * @param {string} csvText
   * @returns {{ records: Array<object>, skipped?: number, error: string | null }}
   */
  parseGeospatialCsv(csvText) {
    if (typeof csvText !== 'string' || !csvText.trim()) {
      return { records: [], error: 'CSV content is empty.' };
    }

    const lines = csvText
      .replace(/\r\n/g, '\n')
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);

    if (lines.length < 2) {
      return {
        records: [],
        error: 'CSV must contain a header row and at least one data row.',
      };
    }

    const splitCsvLine = (line) => {
      const result = [];
      let current = '';
      let inQuotes = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') {
          if (inQuotes && line[i + 1] === '"') {
            current += '"';
            i++;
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
    };

    const headers = splitCsvLine(lines[0]).map((h) =>
      SecurityGuard.sanitizeText(h, 48).toLowerCase()
    );
    const validClasses = new Set(DETECTION_CLASSES.map((c) => c.id));
    const records = [];
    let skipped = 0;

    for (let i = 1; i < lines.length; i++) {
      const cols = splitCsvLine(lines[i]);
      const row = {};
      headers.forEach((h, idx) => {
        row[h] = cols[idx] ?? '';
      });

      const rawLat = Number.parseFloat(row.lat ?? row.latitude ?? row.navic_lat);
      const rawLon = Number.parseFloat(row.lon ?? row.longitude ?? row.navic_lon);
      if (!Number.isFinite(rawLat) || !Number.isFinite(rawLon)) {
        skipped += 1;
        continue;
      }

      const lat = Number(clampNumber(rawLat, -90, 90, 0).toFixed(6));
      const lon = Number(clampNumber(rawLon, -180, 180, 0).toFixed(6));
      const rawConf = Number.parseFloat(row.confidence ?? '0.88');
      const confidence = Number.isFinite(rawConf)
        ? clampNumber(rawConf > 1 ? rawConf / 100 : rawConf, 0.5, 0.99, 0.88)
        : 0.88;

      const safeClass = SecurityGuard.sanitizeText(row.class, 40);
      const cls = validClasses.has(safeClass) ? safeClass : 'Building';
      const safeTier = SecurityGuard.sanitizeText(row.damage_tier, 40);
      const tier = DAMAGE_TIERS.includes(safeTier) ? safeTier : 'Moderate Damage';

      records.push({
        id: SecurityGuard.sanitizeText(row.id, 32) || `CSV-${String(i).padStart(3, '0')}`,
        class: cls,
        confidence: Number(confidence.toFixed(2)),
        bboxNorm: [
          clampNumber(0.12 + ((i * 0.17) % 0.68), 0.05, 0.8, 0.2),
          clampNumber(0.14 + ((i * 0.13) % 0.62), 0.05, 0.78, 0.2),
          0.1,
          0.11,
        ],
        damage_tier: tier,
        sector: SecurityGuard.sanitizeText(row.sector, 64) || 'Sector B (Old Market)',
        timestamp:
          SecurityGuard.sanitizeText(row.timestamp || row.navic_timestamp, 48) ||
          new Date().toISOString(),
        source: 'csv',
        csvLat: lat,
        csvLon: lon,
        note: 'Imported from Geospatial CSV',
      });
    }

    if (!records.length) {
      return {
        records: [],
        error: 'No valid rows with numeric NavIC lat/lon coordinates were found in the CSV.',
      };
    }

    return { records, skipped, error: null };
  },
};

/* ==========================================================================
   MODULE 2: NavICTelemetry — IRNSS Datum Formatting & Flight Path Anchoring
   ========================================================================== */

export const NavICTelemetry = {
  /**
   * Format an ISO timestamp into dual UTC and IST (UTC+05:30) display notation.
   * @param {string} isoString
   * @returns {{ utc: string, ist: string, combined: string, iso: string }}
   */
  formatUtcIst(isoString) {
    const parsed = new Date(isoString);
    const date = Number.isNaN(parsed.getTime()) ? new Date(DEFAULT_NAVIC_TELEMETRY.navicTimestamp) : parsed;
    const pad = (n) => String(n).padStart(2, '0');

    const utc =
      `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())} ` +
      `${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}:${pad(date.getUTCSeconds())} UTC`;

    const istDate = new Date(date.getTime() + 330 * 60 * 1000);
    const ist =
      `${istDate.getUTCFullYear()}-${pad(istDate.getUTCMonth() + 1)}-${pad(istDate.getUTCDate())} ` +
      `${pad(istDate.getUTCHours())}:${pad(istDate.getUTCMinutes())}:${pad(istDate.getUTCSeconds())} IST`;

    return {
      utc,
      ist,
      combined: `${utc} / ${ist}`,
      iso: date.toISOString(),
    };
  },

  /**
   * Generate a simulated UAV NavIC sortie flight path anchored around the current NavIC datum.
   * @param {typeof DEFAULT_NAVIC_TELEMETRY} telemetry
   * @returns {Array<[number, number]>}
   */
  buildAnchoredFlightPath(telemetry) {
    const t = SecurityGuard.clampNavICTelemetry(telemetry);
    const offsets = [
      [-0.0024, -0.0042],
      [-0.0011, -0.0021],
      [0.0, 0.0],
      [0.0015, 0.0017],
      [0.0027, 0.0035],
    ];
    return offsets.map(([dLat, dLon]) => [
      Number(clampNumber(t.lat + dLat, -90, 90, t.lat).toFixed(6)),
      Number(clampNumber(t.lon + dLon, -180, 180, t.lon).toFixed(6)),
    ]);
  },
};

/* ==========================================================================
   MODULE 3: GeoProjection — NavIC Pinhole Camera Projection & <=10m Gate
   ========================================================================== */

export const GeoProjection = {
  /**
   * Compute Ground Sample Distance (meters per pixel at nadir).
   * @param {typeof DEFAULT_NAVIC_TELEMETRY} telemetry
   * @returns {number}
   */
  computeGSD(telemetry) {
    const t = SecurityGuard.clampNavICTelemetry(telemetry);
    return (t.altitudeM * t.sensorWidthMm) / (t.focalLengthMm * t.imageWidthPx);
  },

  /**
   * Project pixel bounding-box center (u, v) to ground NavIC/WGS-84 (lat, lon)
   * using pinhole camera intrinsics and UAV attitude (yaw, pitch, roll).
   * @param {number} u
   * @param {number} v
   * @param {typeof DEFAULT_NAVIC_TELEMETRY} telemetry
   */
  pixelToGeo(u, v, telemetry) {
    const t = SecurityGuard.clampNavICTelemetry(telemetry);
    const focalPx = (t.focalLengthMm / t.sensorWidthMm) * t.imageWidthPx;
    const dxPx = u - t.imageWidthPx / 2;
    const dyPx = t.imageHeightPx / 2 - v;

    const alphaX = Math.atan2(dxPx, focalPx);
    const alphaY = Math.atan2(dyPx, focalPx);

    const effAngleY = clampNumber(alphaY + degToRad(t.pitchDeg), -1.25, 1.25, 0);
    const effAngleX = clampNumber(alphaX + degToRad(t.rollDeg), -1.25, 1.25, 0);

    const groundForwardM = t.altitudeM * Math.tan(effAngleY);
    const groundRightM =
      (t.altitudeM * Math.tan(effAngleX)) / Math.max(0.25, Math.cos(effAngleY));

    const yawRad = degToRad(t.yawDeg);
    const eastM =
      groundForwardM * Math.sin(yawRad) + groundRightM * Math.cos(yawRad);
    const northM =
      groundForwardM * Math.cos(yawRad) - groundRightM * Math.sin(yawRad);

    const metersPerDegLat = 111320;
    const metersPerDegLon = 111320 * Math.max(0.1, Math.cos(degToRad(t.lat)));

    const lat = Number(clampNumber(t.lat + northM / metersPerDegLat, -90, 90, t.lat).toFixed(6));
    const lon = Number(clampNumber(t.lon + eastM / metersPerDegLon, -180, 180, t.lon).toFixed(6));

    return {
      lat,
      lon,
      eastM: Number(eastM.toFixed(2)),
      northM: Number(northM.toFixed(2)),
      gsdMPerPx: Number(GeoProjection.computeGSD(t).toFixed(4)),
      positioningSource: 'NavIC_Simulated',
      navicTimestamp: t.navicTimestamp,
    };
  },

  /**
   * Estimate simulated horizontal positional error (m) from NavIC SPS L5/S-band + IMU attitude + relief + GSD.
   * Benchmarked against the <= 10.0m ISRO-DMSP rapid mapping target threshold.
   * @param {typeof DEFAULT_NAVIC_TELEMETRY} telemetry
   * @param {number} [radialFraction=0.25]
   */
  estimateAccuracy(telemetry, radialFraction = 0.25) {
    const t = SecurityGuard.clampNavICTelemetry(telemetry);
    const pitchAbs = Math.abs(t.pitchDeg);
    const rollAbs = Math.abs(t.rollDeg);
    const gsd = GeoProjection.computeGSD(t);

    // NavIC dual-frequency (L5 + S-band) SPS simulated horizontal uncertainty
    const navicUncertaintyM = 1.85;
    const attitudeErrM =
      t.altitudeM * Math.tan(degToRad(0.75)) * (1 + pitchAbs / 16 + rollAbs / 20);
    const reliefDisplacementM =
      0.018 * t.altitudeM * (1 + (pitchAbs + rollAbs) / 14) * (0.65 + radialFraction);
    const gsdQuantizationM = gsd * 9.0;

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
      thresholdM: ACCURACY_THRESHOLD_M,
      status: meanErrorM <= ACCURACY_THRESHOLD_M ? 'PASS' : 'WARNING',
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
   * Recompute NavIC georeferenced coordinates and error bounds for all detections.
   * @param {Array<object>} detections
   * @param {typeof DEFAULT_NAVIC_TELEMETRY} telemetry
   */
  georeferenceDetections(detections, telemetry) {
    const t = SecurityGuard.clampNavICTelemetry(telemetry);
    const baseAcc = GeoProjection.estimateAccuracy(t, 0.25);

    return (Array.isArray(detections) ? detections : []).map((det) => {
      const [nx, ny, nw, nh] = Array.isArray(det.bboxNorm)
        ? det.bboxNorm
        : [0.2, 0.2, 0.1, 0.1];
      const x = Math.round(nx * t.imageWidthPx);
      const y = Math.round(ny * t.imageHeightPx);
      const w = Math.round(nw * t.imageWidthPx);
      const h = Math.round(nh * t.imageHeightPx);
      const u = x + w / 2;
      const v = y + h / 2;

      const radialFraction = Math.hypot(nx + nw / 2 - 0.5, ny + nh / 2 - 0.5);
      const geo =
        det.source === 'csv' &&
        typeof det.csvLat === 'number' &&
        typeof det.csvLon === 'number'
          ? { lat: det.csvLat, lon: det.csvLon, eastM: 0, northM: 0 }
          : GeoProjection.pixelToGeo(u, v, t);

      const objAcc = GeoProjection.estimateAccuracy(t, radialFraction);

      return {
        ...det,
        bbox: [x, y, w, h],
        lat: geo.lat,
        lon: geo.lon,
        positioning_source: 'NavIC_Simulated',
        navic_timestamp: t.navicTimestamp,
        estimated_accuracy_m:
          det.source === 'csv'
            ? Number(Math.min(baseAcc.meanErrorM, 4.2).toFixed(2))
            : objAcc.meanErrorM,
      };
    });
  },

  /**
   * Great-circle Haversine distance in km between two NavIC/WGS-84 points.
   */
  haversineKm(lat1, lon1, lat2, lon2) {
    const R = 6371;
    const dLat = degToRad(lat2 - lat1);
    const dLon = degToRad(lon2 - lon1);
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(degToRad(lat1)) *
        Math.cos(degToRad(lat2)) *
        Math.sin(dLon / 2) ** 2;
    return Number((2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))).toFixed(2));
  },
};

/* ==========================================================================
   MODULE 4: AgentPipeline — Damage Analytics, Triage & 5-Agent Reasoning
   ========================================================================== */

export const AgentPipeline = {
  summarizeDamage(detections) {
    const counts = {
      'No Visible Damage': 0,
      'Low Damage': 0,
      'Moderate Damage': 0,
      'Severe Damage': 0,
    };
    for (const d of detections) {
      if (Object.prototype.hasOwnProperty.call(counts, d.damage_tier)) {
        counts[d.damage_tier] += 1;
      } else {
        counts['Moderate Damage'] += 1;
      }
    }
    return counts;
  },

  summarizeSectors(detections, roadSegments = []) {
    const map = new Map();
    const sectorList = [
      'Sector A (Riverfront)',
      'Sector B (Old Market)',
      'Sector C (NH-37 Link)',
      'Sector D (East Ward)',
    ];
    for (const name of sectorList) {
      map.set(name, {
        sector: name,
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
      });
    }

    for (const d of detections) {
      const key = d.sector || 'Sector A (Riverfront)';
      if (!map.has(key)) {
        map.set(key, {
          sector: key,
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
        });
      }
      const s = map.get(key);
      s.total += 1;
      if (d.class === 'Person') s.persons += 1;
      if (d.class === 'Vehicle') s.vehicles += 1;
      if (d.class === 'Building') s.buildings += 1;
      if (d.class === 'Flood_Affected_Area') s.floodZones += 1;

      if (d.damage_tier === 'Severe Damage') s.severeCount += 1;
      else if (d.damage_tier === 'Moderate Damage') s.moderateCount += 1;
      else if (d.damage_tier === 'Low Damage') s.lowCount += 1;
      else s.noneCount += 1;

      if (typeof d.lat === 'number' && typeof d.lon === 'number') {
        s.latSum += d.lat;
        s.lonSum += d.lon;
      }
    }

    for (const road of roadSegments) {
      const s = map.get(road.sector);
      if (!s) continue;
      if (road.status === 'BLOCKED') s.blockedRoads += 1;
      else s.openRoads += 1;
    }

    return Array.from(map.values()).map((s) => ({
      ...s,
      centerLat:
        s.total > 0 ? Number((s.latSum / s.total).toFixed(5)) : DEFAULT_NAVIC_TELEMETRY.lat,
      centerLon:
        s.total > 0 ? Number((s.lonSum / s.total).toFixed(5)) : DEFAULT_NAVIC_TELEMETRY.lon,
    }));
  },

  computePrioritySectors(detections, roadSegments = []) {
    const sectors = AgentPipeline.summarizeSectors(detections, roadSegments).filter(
      (s) => s.total > 0
    );
    return sectors
      .map((s) => {
        const rawScore =
          s.persons * 22 +
          s.severeCount * 16 +
          s.blockedRoads * 14 +
          s.floodZones * 10 +
          s.moderateCount * 7 +
          s.vehicles * 4;
        const riskScore = Math.min(100, Math.round(rawScore));
        let priority = 'MODERATE';
        if (riskScore >= 72 || (s.persons >= 2 && s.severeCount >= 2)) {
          priority = 'CRITICAL';
        } else if (riskScore >= 42 || s.severeCount >= 1) {
          priority = 'HIGH';
        }
        return { ...s, riskScore, priority };
      })
      .sort((a, b) => b.riskScore - a.riskScore);
  },

  findNearestFacility(lat, lon, facilities = []) {
    if (!facilities.length) {
      return {
        name: 'District Emergency Control Point',
        type: 'Shelter',
        distanceKm: 2.1,
        accessible: true,
      };
    }
    const ranked = facilities
      .map((f) => ({
        ...f,
        distanceKm: GeoProjection.haversineKm(lat, lon, f.lat, f.lon),
      }))
      .sort((a, b) => {
        if (a.accessible !== b.accessible) return a.accessible ? -1 : 1;
        return a.distanceKm - b.distanceKm;
      });
    return ranked[0];
  },

  generateResponsePlans(detections, roadSegments = [], facilities = []) {
    const ranked = AgentPipeline.computePrioritySectors(detections, roadSegments);
    return ranked.map((s, idx) => {
      const nearest = AgentPipeline.findNearestFacility(s.centerLat, s.centerLon, facilities);
      const routeBlocked = s.blockedRoads > 0 && s.openRoads === 0;
      const routePartial = s.blockedRoads > 0 && s.openRoads > 0;
      const routeStatus = routeBlocked
        ? 'Submerged — Waterborne / Aerial Insertion Required'
        : routePartial
        ? 'Partially Blocked — Alternate Bypass Corridor Open'
        : 'Open — Surface Ambulance & Truck Access Verified';

      let assignedTeam = 'SDRF Rapid Assessment Unit';
      let equipment = ['4x4 Utility Vehicle', 'Emergency Medical Kit', 'NavIC VHF Comms Relay'];

      if (s.priority === 'CRITICAL') {
        assignedTeam = `NDRF Swift-Water Team ${idx + 1} + Trauma Medics`;
        equipment = [
          '2x Inflatable Rescue Boats (OBM)',
          'NavIC-Guided Thermal Drone Relay',
          'Life Jackets & Rope Throw Bags',
          'Field Trauma Stabilisation Kit',
        ];
      } else if (s.priority === 'HIGH') {
        assignedTeam = `NDRF/SDRF Evacuation Squad ${idx + 1}`;
        equipment = [
          '1x Motorized Rescue Dinghy',
          'High-Clearance Troop Carrier',
          'Portable Dewatering Pump',
          'Drinking Water & Ration Packs',
        ];
      }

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
        routeTone: routeBlocked ? 'blocked' : routePartial ? 'partial' : 'open',
        justification,
        centerLat: s.centerLat,
        centerLon: s.centerLon,
      };
    });
  },

  buildPipelineData(detections, telemetry, roadSegments, facilities) {
    const t = SecurityGuard.clampNavICTelemetry(telemetry);
    const acc = GeoProjection.estimateAccuracy(t);
    const dmg = AgentPipeline.summarizeDamage(detections);
    const rankedSectors = AgentPipeline.computePrioritySectors(detections, roadSegments);
    const plans = AgentPipeline.generateResponsePlans(detections, roadSegments, facilities);
    const tsFmt = NavICTelemetry.formatUtcIst(t.navicTimestamp);

    const classCounts = { Person: 0, Vehicle: 0, Building: 0, Flood_Affected_Area: 0 };
    let confSum = 0;
    for (const d of detections) {
      if (Object.prototype.hasOwnProperty.call(classCounts, d.class)) {
        classCounts[d.class] += 1;
      }
      confSum += d.confidence;
    }
    const avgConf = detections.length ? ((confSum / detections.length) * 100).toFixed(1) : '0.0';
    const blockedCount = roadSegments.filter((r) => r.status === 'BLOCKED').length;
    const openCount = roadSegments.length - blockedCount;

    return [
      {
        id: 'vision',
        step: 1,
        name: 'Vision Agent',
        role: 'Multi-class Edge Object Detection & Confidence Triage',
        inputs: [
          `Active UAV RGB frame (${t.imageWidthPx}x${t.imageHeightPx} px) synced to NavIC fix ${tsFmt.utc}`,
          'Classes enabled: Person, Vehicle, Building, Flood_Affected_Area',
          `Total candidate detections ingested: ${detections.length}`,
        ],
        reasoning: [
          'Ran simulated edge detector sweep across orthorectified frame quadrants.',
          `Extracted ${classCounts.Person} Person, ${classCounts.Vehicle} Vehicle, ${classCounts.Building} Building, and ${classCounts.Flood_Affected_Area} Flood_Affected_Area detections.`,
          `Mean detection confidence calibrated at ${avgConf}% with non-maximum suppression applied.`,
        ],
        outputs: [
          `Structured detection payload (${detections.length} objects)`,
          `High-urgency human detections flagged: ${classCounts.Person}`,
          `Mean model confidence: ${avgConf}% [SIMULATED]`,
        ],
      },
      {
        id: 'damage',
        step: 2,
        name: 'Damage Assessment Agent',
        role: 'Inundation Depth & 4-Tier Structural Severity Classification',
        inputs: [
          `Pre- vs. Post-disaster change footprint & ${detections.length} Vision Agent detections`,
          'ISRO-DMSP 4-tier structural impact rubric',
        ],
        reasoning: [
          'Cross-referenced flooded water mask against building footprints and stalled vehicle signatures.',
          `Classified ${dmg['Severe Damage']} Severe, ${dmg['Moderate Damage']} Moderate, ${dmg['Low Damage']} Low, and ${dmg['No Visible Damage']} No Visible Damage records.`,
          'Detected rooftop isolation patterns in riverfront sectors indicating >1.4m simulated flood depth.',
        ],
        outputs: [
          `Severe Damage: ${dmg['Severe Damage']} | Moderate: ${dmg['Moderate Damage']}`,
          `Low Damage: ${dmg['Low Damage']} | No Visible: ${dmg['No Visible Damage']}`,
          'Primary inundation corridor: Brahmaputra Floodplain — Sector A & B [SIMULATED]',
        ],
      },
      {
        id: 'geospatial',
        step: 3,
        name: 'Geospatial Agent (NavIC / IRNSS)',
        role: 'NavIC Pinhole Georeferencing, <=10m Accuracy Gate & Road Accessibility',
        inputs: [
          `NavIC (IRNSS) UAV Fix: ${t.lat.toFixed(4)}°N, ${t.lon.toFixed(4)}°E @ ${t.altitudeM}m Ellipsoidal Alt [SIMULATED]`,
          `Fix Timestamp: ${tsFmt.combined}`,
          `Attitude (Yaw ${t.yawDeg}°, Pitch ${t.pitchDeg}°, Roll ${t.rollDeg}°) & Focal ${t.focalLengthMm}mm`,
        ],
        reasoning: [
          `Computed GSD = ${acc.gsdCmPerPx} cm/px and projected all ${detections.length} bounding-box centers from the NavIC (IRNSS) datum.`,
          `Evaluated simulated NavIC positional error = ${acc.meanErrorM}m against <= ${acc.thresholdM}m ISRO-DMSP target -> ${acc.status}.`,
          `Audited corridor accessibility: ${blockedCount} road link(s) submerged/blocked, ${openCount} bypass corridor(s) open to hospitals/shelters.`,
        ],
        outputs: [
          `NavIC Georeferencing Gate: ${acc.status} (${acc.meanErrorM}m <= ${acc.thresholdM}m target)`,
          `NavIC-projected GeoJSON points ready: ${detections.length} (positioning_source: NavIC_Simulated)`,
          `Accessible facilities verified: ${facilities.filter((f) => f.accessible).length}/${facilities.length}`,
        ],
      },
      {
        id: 'priority',
        step: 4,
        name: 'Priority Agent',
        role: 'Weighted Vulnerability Scoring & Sector Triage',
        inputs: [
          `NavIC-georeferenced detections grouped across ${rankedSectors.length} operational sectors`,
          'Weights: Person (22), Severe Damage (16), Blocked Road (14), Flood Zone (10)',
        ],
        reasoning: [
          'Aggregated human exposure, structural damage density, and road cutoffs per sector.',
          rankedSectors.length
            ? `Top priority sector: ${rankedSectors[0].sector} with Risk Score ${rankedSectors[0].riskScore}/100 (${rankedSectors[0].priority}).`
            : 'No active detections present; awaiting scenario or ingestion data.',
          `Ranked ${rankedSectors.filter((s) => s.priority === 'CRITICAL').length} CRITICAL, ${rankedSectors.filter((s) => s.priority === 'HIGH').length} HIGH, and ${rankedSectors.filter((s) => s.priority === 'MODERATE').length} MODERATE sectors.`,
        ],
        outputs: rankedSectors.length
          ? rankedSectors.map(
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
          `Ranked sector triage matrix (${rankedSectors.length} sectors)`,
          'Available simulated response assets: NDRF swift-water boats, SDRF squads, trauma medics',
        ],
        reasoning: [
          'Matched swift-water rescue boats to sectors with submerged road access and rooftop stranded civilians.',
          'Assigned bypass corridors from NavIC coordinates to nearest accessible hospital/relief shelter.',
          'Tagged every dispatch recommendation with explicit [SIMULATED RECOMMENDATION] audit provenance.',
        ],
        outputs: plans.length
          ? plans.map(
              (p) => `${p.zone} -> ${p.assignedTeam} via ${p.nearestFacility.split(' (')[0]} [SIMULATED]`
            )
          : ['No deployment orders generated yet.'],
      },
    ];
  },
};

/* ==========================================================================
   MODULE 5: ExportManager — RFC-7946 GeoJSON & Formula-Safe RFC-4180 CSV
   ========================================================================== */

export const ExportManager = {
  /**
   * Generate valid RFC-7946 GeoJSON FeatureCollection including NavIC metadata.
   * @param {Array<object>} detections
   * @param {typeof DEFAULT_NAVIC_TELEMETRY} telemetry
   */
  buildGeoJson(detections, telemetry) {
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
        geometry: {
          type: 'Point',
          coordinates: [Number(d.lon), Number(d.lat)],
        },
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
   * Generate formula-injection-safe RFC-4180 CSV spreadsheet with NavIC metadata columns.
   * @param {Array<object>} detections
   * @param {typeof DEFAULT_NAVIC_TELEMETRY} [telemetry]
   * @returns {string}
   */
  buildCsv(detections, telemetry = DEFAULT_NAVIC_TELEMETRY) {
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
        d.source === 'csv' ? 'USER_CSV_IMPORT' : 'SIMULATED_NAVIC_EDGE_INFERENCE',
      ]
        .map(SecurityGuard.escapeCsvCell)
        .join(',');
    });

    return [headers.join(','), ...rows].join('\n');
  },
};

/* ==========================================================================
   Sample Flood Scenario & Empty State Factories
   ========================================================================== */

export function createSampleFloodScenario() {
  const now = Date.now();
  const ts = (minsAgo) => new Date(now - minsAgo * 60000).toISOString();

  const rawDetections = [
    {
      id: 'DET-101',
      class: 'Person',
      confidence: 0.96,
      bboxNorm: [0.22, 0.34, 0.045, 0.075],
      damage_tier: 'Severe Damage',
      sector: 'Sector A (Riverfront)',
      timestamp: ts(14),
      source: 'simulated',
      note: 'Two civilians stranded on submerged tin roof [SIMULATED]',
    },
    {
      id: 'DET-102',
      class: 'Person',
      confidence: 0.93,
      bboxNorm: [0.28, 0.38, 0.042, 0.072],
      damage_tier: 'Severe Damage',
      sector: 'Sector A (Riverfront)',
      timestamp: ts(13),
      source: 'simulated',
      note: 'Stranded resident signalling UAV from terrace [SIMULATED]',
    },
    {
      id: 'DET-103',
      class: 'Person',
      confidence: 0.89,
      bboxNorm: [0.61, 0.56, 0.044, 0.074],
      damage_tier: 'Moderate Damage',
      sector: 'Sector B (Old Market)',
      timestamp: ts(11),
      source: 'simulated',
      note: 'Pedestrian isolated near flooded culvert [SIMULATED]',
    },
    {
      id: 'DET-104',
      class: 'Vehicle',
      confidence: 0.92,
      bboxNorm: [0.47, 0.62, 0.085, 0.075],
      damage_tier: 'Severe Damage',
      sector: 'Sector C (NH-37 Link)',
      timestamp: ts(10),
      source: 'simulated',
      note: 'Partially submerged utility van blocking approach [SIMULATED]',
    },
    {
      id: 'DET-105',
      class: 'Vehicle',
      confidence: 0.86,
      bboxNorm: [0.76, 0.44, 0.082, 0.068],
      damage_tier: 'Low Damage',
      sector: 'Sector D (East Ward)',
      timestamp: ts(9),
      source: 'simulated',
      note: 'Stalled supply truck on elevated embankment [SIMULATED]',
    },
    {
      id: 'DET-106',
      class: 'Building',
      confidence: 0.95,
      bboxNorm: [0.18, 0.28, 0.16, 0.18],
      damage_tier: 'Severe Damage',
      sector: 'Sector A (Riverfront)',
      timestamp: ts(8),
      source: 'simulated',
      note: 'Ground floor inundated >1.6m, partial wall scour [SIMULATED]',
    },
    {
      id: 'DET-107',
      class: 'Building',
      confidence: 0.91,
      bboxNorm: [0.55, 0.47, 0.15, 0.17],
      damage_tier: 'Moderate Damage',
      sector: 'Sector B (Old Market)',
      timestamp: ts(7),
      source: 'simulated',
      note: 'Commercial block surrounded by standing floodwater [SIMULATED]',
    },
    {
      id: 'DET-108',
      class: 'Building',
      confidence: 0.94,
      bboxNorm: [0.78, 0.21, 0.14, 0.16],
      damage_tier: 'No Visible Damage',
      sector: 'Sector D (East Ward)',
      timestamp: ts(6),
      source: 'simulated',
      note: 'Higher-elevation school compound intact [SIMULATED]',
    },
    {
      id: 'DET-109',
      class: 'Flood_Affected_Area',
      confidence: 0.97,
      bboxNorm: [0.06, 0.22, 0.36, 0.46],
      damage_tier: 'Severe Damage',
      sector: 'Sector A (Riverfront)',
      timestamp: ts(5),
      source: 'simulated',
      note: 'Primary river overflow channel & embankment breach [SIMULATED]',
    },
    {
      id: 'DET-110',
      class: 'Flood_Affected_Area',
      confidence: 0.91,
      bboxNorm: [0.43, 0.51, 0.27, 0.32],
      damage_tier: 'Moderate Damage',
      sector: 'Sector B (Old Market)',
      timestamp: ts(4),
      source: 'simulated',
      note: 'Secondary urban drainage backflow zone [SIMULATED]',
    },
  ];

  const telemetry = {
    ...DEFAULT_NAVIC_TELEMETRY,
    navicTimestamp: new Date().toISOString(),
  };
  const detections = GeoProjection.georeferenceDetections(rawDetections, telemetry);
  const flightPath = NavICTelemetry.buildAnchoredFlightPath(telemetry);

  const floodPolygons = [
    {
      id: 'FZ-1',
      name: 'Sector A Primary Inundation Basin [SIMULATED]',
      severity: 'Severe Damage',
      depthM: '1.6m – 2.2m',
      coords: [
        [26.7528, 94.2006],
        [26.7534, 94.2038],
        [26.7506, 94.2044],
        [26.7496, 94.2011],
      ],
    },
    {
      id: 'FZ-2',
      name: 'Sector B Market Drainage Overflow [SIMULATED]',
      severity: 'Moderate Damage',
      depthM: '0.7m – 1.2m',
      coords: [
        [26.7512, 94.2036],
        [26.7518, 94.2063],
        [26.7494, 94.2065],
        [26.7491, 94.2039],
      ],
    },
  ];

  const roadSegments = [
    {
      id: 'RD-1',
      name: 'Riverfront Embankment Rd',
      sector: 'Sector A (Riverfront)',
      status: 'BLOCKED',
      reason: 'Submerged 1.5m water + debris',
      coords: [
        [26.7498, 94.2012],
        [26.7516, 94.2024],
        [26.7531, 94.2035],
      ],
    },
    {
      id: 'RD-2',
      name: 'NH-37 Feeder Causeway',
      sector: 'Sector C (NH-37 Link)',
      status: 'BLOCKED',
      reason: 'Stalled vehicle + culvert washout',
      coords: [
        [26.7492, 94.2028],
        [26.7504, 94.2042],
      ],
    },
    {
      id: 'RD-3',
      name: 'Old Market North Lane',
      sector: 'Sector B (Old Market)',
      status: 'OPEN',
      reason: 'Passable by high-clearance NDRF vehicles',
      coords: [
        [26.7515, 94.2045],
        [26.7532, 94.2064],
        [26.7545, 94.2081],
      ],
    },
    {
      id: 'RD-4',
      name: 'East Ward Bypass Corridor',
      sector: 'Sector D (East Ward)',
      status: 'OPEN',
      reason: 'Elevated road clear for ambulances',
      coords: [
        [26.7502, 94.2065],
        [26.7526, 94.2084],
        [26.7551, 94.2096],
      ],
    },
  ];

  const facilities = [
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
  ];

  const media = {
    preImage: {
      name: 'ISRO_Cartosat3_PreFlood_Jorhat_2026-07-12.png',
      size: '4.82 MB',
      timestamp: '2026-07-12 05:42 UTC',
      status: 'Verified Reference',
      type: 'synthetic-pre',
      dataUrl: null,
    },
    postImage: {
      name: 'UAV_NavIC_PostFlood_Sortie04.png',
      size: '6.14 MB',
      timestamp: '2026-07-19 08:15 UTC',
      status: 'Edge-Analyzed',
      type: 'synthetic-post',
      dataUrl: null,
    },
    uavVideo: {
      name: 'UAV_NavIC_Sortie04_Riverfront_Patrol.webm',
      size: '18.40 MB',
      timestamp: '2026-07-19 08:18 UTC',
      status: 'HUD Sync Ready',
      type: 'synthetic-video',
      objectUrl: null,
    },
    geoCsv: {
      name: 'ISRO_DMSP_NavIC_GroundControl_Jorhat.csv',
      size: '42.8 KB',
      timestamp: '2026-07-19 08:20 UTC',
      status: '10 Detections Synced',
      rowCount: detections.length,
    },
  };

  return {
    missionName: 'Brahmaputra Basin — Jorhat Flash Flood Corridor [NavIC SIMULATED]',
    scenarioLoaded: true,
    telemetry,
    detections,
    flightPath,
    floodPolygons,
    roadSegments,
    facilities,
    media,
    agentStates: {
      vision: 'Idle',
      damage: 'Idle',
      geospatial: 'Idle',
      priority: 'Idle',
      response: 'Idle',
    },
    lastWorkflowRun: null,
  };
}

export function createEmptyState() {
  return {
    missionName: 'Standby — Awaiting Mission Data Ingestion',
    scenarioLoaded: false,
    telemetry: { ...DEFAULT_NAVIC_TELEMETRY },
    detections: [],
    flightPath: [],
    floodPolygons: [],
    roadSegments: [],
    facilities: [],
    media: {
      preImage: null,
      postImage: null,
      uavVideo: null,
      geoCsv: null,
    },
    agentStates: {
      vision: 'Idle',
      damage: 'Idle',
      geospatial: 'Idle',
      priority: 'Idle',
      response: 'Idle',
    },
    lastWorkflowRun: null,
  };
}

/* Backwards-compatible named aliases for existing imports */
export const DEFAULT_TELEMETRY = DEFAULT_NAVIC_TELEMETRY;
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
export const escapeCsvCell = SecurityGuard.escapeCsvCell;
export const buildGeoJson = ExportManager.buildGeoJson;
export const buildCsv = ExportManager.buildCsv;
