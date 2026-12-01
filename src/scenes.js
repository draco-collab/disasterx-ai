/**
 * DISASTERX AI — Procedural Offline Aerial Satellite & UAV Flood Scene Generator
 * Generates realistic high-contrast Pre-Disaster Satellite and Post-Disaster Flooded UAV imagery
 * onto HTML5 Canvas / Data URLs so Instant Demo Mode runs 100% offline with zero external assets.
 */

let cachedPostCanvas = null;

export function generateAerialSceneDataUrl(mode = 'post', width = 1280, height = 720) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  drawAerialScene(ctx, mode, width, height, 0);
  return canvas.toDataURL('image/png');
}

/**
 * Fast cached frame renderer for synthetic UAV video playback.
 * Pre-renders the detailed post-disaster scene once to an oversized offscreen canvas
 * and pans + animates subtle water ripples per frame with minimal CPU overhead.
 */
export function drawCachedAerialVideoFrame(ctx, width, height, timeSec = 0) {
  const padX = 48;
  const padY = 30;
  const offW = width + padX * 2;
  const offH = height + padY * 2;

  if (!cachedPostCanvas || cachedPostCanvas.width !== offW || cachedPostCanvas.height !== offH) {
    cachedPostCanvas = document.createElement('canvas');
    cachedPostCanvas.width = offW;
    cachedPostCanvas.height = offH;
    const offCtx = cachedPostCanvas.getContext('2d');
    if (offCtx) {
      drawAerialScene(offCtx, 'post', offW, offH, 0);
    }
  }

  const panX = Math.sin(timeSec * 0.45) * 18;
  const panY = Math.cos(timeSec * 0.35) * 10;

  ctx.clearRect(0, 0, width, height);
  ctx.drawImage(cachedPostCanvas, -padX + panX, -padY + panY);

  // Lightweight animated floodwater glint ripples
  ctx.save();
  ctx.strokeStyle = 'rgba(186, 230, 253, 0.22)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 10; i++) {
    const rx = ((0.06 + ((i * 0.055) % 0.56)) * width + timeSec * 16) % (width * 0.65);
    const ry = (0.26 + ((i * 0.091) % 0.5)) * height;
    ctx.beginPath();
    ctx.moveTo(rx, ry);
    ctx.quadraticCurveTo(rx + 16, ry - 3, rx + 32, ry + 1);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Renders either the 'pre' (dry baseline satellite) or 'post' (flooded UAV) aerial scene.
 * Optional `timeSec` animates water ripples and subtle drone motion for the synthetic UAV video feed.
 */
export function drawAerialScene(ctx, mode, width, height, timeSec = 0) {
  const isPost = mode === 'post' || mode === 'video';
  const panX = mode === 'video' ? Math.sin(timeSec * 0.45) * 18 : 0;
  const panY = mode === 'video' ? Math.cos(timeSec * 0.35) * 10 : 0;

  ctx.save();
  ctx.clearRect(0, 0, width, height);

  // 1. Base terrain earth / agricultural fields
  const terrainGrad = ctx.createLinearGradient(0, 0, width, height);
  if (isPost) {
    terrainGrad.addColorStop(0, '#18241d');
    terrainGrad.addColorStop(0.5, '#1e2920');
    terrainGrad.addColorStop(1, '#1a251f');
  } else {
    terrainGrad.addColorStop(0, '#243a27');
    terrainGrad.addColorStop(0.5, '#2d452e');
    terrainGrad.addColorStop(1, '#253927');
  }
  ctx.fillStyle = terrainGrad;
  ctx.fillRect(0, 0, width, height);

  ctx.translate(panX, panY);

  // 2. Agricultural field plots & topography texture
  const plots = [
    [0.02, 0.03, 0.25, 0.18, '#28412b', '#1d2b22'],
    [0.29, 0.04, 0.24, 0.19, '#314b31', '#233126'],
    [0.56, 0.02, 0.2, 0.19, '#2a442d', '#1f2e24'],
    [0.77, 0.03, 0.21, 0.16, '#365134', '#2c3e2d'],
    [0.72, 0.65, 0.26, 0.31, '#2d472e', '#233626'],
    [0.04, 0.72, 0.34, 0.24, '#29402b', '#1a2824'],
  ];
  for (const [rx, ry, rw, rh, preC, postC] of plots) {
    ctx.fillStyle = isPost ? postC : preC;
    ctx.fillRect(rx * width, ry * height, rw * width, rh * height);
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.lineWidth = 1;
    ctx.strokeRect(rx * width, ry * height, rw * width, rh * height);
  }

  // 3. Normal river channel (left-to-bottom diagonal)
  ctx.beginPath();
  ctx.moveTo(-40, height * 0.12);
  ctx.bezierCurveTo(
    width * 0.18,
    height * 0.18,
    width * 0.14,
    height * 0.56,
    width * 0.22,
    height + 40
  );
  ctx.lineTo(-40, height + 40);
  ctx.closePath();
  ctx.fillStyle = isPost ? '#1a384f' : '#12405e';
  ctx.fill();

  // 4. Road network (NH-37 causeway, Riverfront embankment, Market lanes, East Ward bypass)
  const drawRoad = (pts, roadW, color) => {
    ctx.beginPath();
    pts.forEach(([px, py], i) => {
      if (i === 0) ctx.moveTo(px * width, py * height);
      else ctx.lineTo(px * width, py * height);
    });
    ctx.strokeStyle = color;
    ctx.lineWidth = roadW;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke();

    // Dashed centerline
    ctx.setLineDash([12, 10]);
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.setLineDash([]);
  };

  drawRoad([[0.08, 0.96], [0.24, 0.54], [0.34, 0.16], [0.46, -0.02]], 22, '#3a424d');
  drawRoad([[0.18, 0.65], [0.51, 0.66], [0.82, 0.48], [1.02, 0.35]], 20, '#3e4754');
  drawRoad([[0.52, 0.02], [0.56, 0.45], [0.68, 0.98]], 16, '#37404c');
  drawRoad([[0.75, 0.02], [0.79, 0.46], [0.89, 0.98]], 18, '#414c5a');

  // 5. Buildings (rooftops matching detection bounding boxes in createSampleFloodScenario)
  const buildings = [
    // Sector A Riverfront cluster (DET-106)
    { x: 0.19, y: 0.3, w: 0.14, h: 0.14, roof: '#8b6f5c', damaged: true },
    { x: 0.21, y: 0.32, w: 0.055, h: 0.05, roof: '#9b7c68', damaged: true },
    { x: 0.27, y: 0.37, w: 0.048, h: 0.055, roof: '#765e4d', damaged: true },
    // Sector B Old Market cluster (DET-107)
    { x: 0.56, y: 0.49, w: 0.125, h: 0.13, roof: '#7c8b99', damaged: false },
    { x: 0.58, y: 0.51, w: 0.045, h: 0.04, roof: '#94a3b8', damaged: false },
    { x: 0.635, y: 0.545, w: 0.04, h: 0.05, roof: '#64748b', damaged: false },
    // Sector D East Ward School Compound (DET-108 - elevated intact)
    { x: 0.795, y: 0.225, w: 0.11, h: 0.12, roof: '#cbd5e1', damaged: false },
    { x: 0.81, y: 0.245, w: 0.08, h: 0.032, roof: '#94a3b8', damaged: false },
    // Additional background structures
    { x: 0.39, y: 0.12, w: 0.075, h: 0.07, roof: '#7f8c8d', damaged: false },
    { x: 0.62, y: 0.15, w: 0.08, h: 0.075, roof: '#8c7a6b', damaged: false },
    { x: 0.83, y: 0.68, w: 0.085, h: 0.075, roof: '#94a3b8', damaged: false },
  ];

  for (const b of buildings) {
    // Drop shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.fillRect(b.x * width + 6, b.y * height + 7, b.w * width, b.h * height);
    // Roof fill
    ctx.fillStyle = b.roof;
    ctx.fillRect(b.x * width, b.y * height, b.w * width, b.h * height);
    // Roof ridge line
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.45)';
    ctx.lineWidth = 2;
    ctx.strokeRect(b.x * width, b.y * height, b.w * width, b.h * height);
    ctx.beginPath();
    ctx.moveTo(b.x * width, (b.y + b.h / 2) * height);
    ctx.lineTo((b.x + b.w) * width, (b.y + b.h / 2) * height);
    ctx.stroke();

    // Post-disaster structural debris/scour
    if (isPost && b.damaged) {
      ctx.fillStyle = 'rgba(30, 20, 15, 0.55)';
      ctx.fillRect(
        (b.x + b.w * 0.55) * width,
        (b.y + b.h * 0.1) * height,
        b.w * 0.4 * width,
        b.h * 0.35 * height
      );
    }
  }

  // 6. Post-Disaster Flood Inundation Water Plume (silt-heavy murky brown-teal floodwater)
  if (isPost) {
    // Primary Sector A River Overflow (DET-109)
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(-20, height * 0.16);
    ctx.bezierCurveTo(
      width * 0.36,
      height * 0.18,
      width * 0.46,
      height * 0.42,
      width * 0.41,
      height * 0.68
    );
    ctx.bezierCurveTo(
      width * 0.32,
      height * 0.78,
      width * 0.12,
      height * 0.72,
      -20,
      height * 0.85
    );
    ctx.closePath();
    const floodGrad1 = ctx.createRadialGradient(
      width * 0.22,
      height * 0.44,
      30,
      width * 0.24,
      height * 0.45,
      width * 0.34
    );
    floodGrad1.addColorStop(0, 'rgba(54, 96, 118, 0.78)');
    floodGrad1.addColorStop(0.65, 'rgba(67, 102, 112, 0.68)');
    floodGrad1.addColorStop(1, 'rgba(84, 106, 98, 0.42)');
    ctx.fillStyle = floodGrad1;
    ctx.fill();

    // Secondary Sector B Market Backflow Plume (DET-110)
    ctx.beginPath();
    ctx.ellipse(
      width * 0.56,
      height * 0.67,
      width * 0.15,
      height * 0.16,
      -0.18,
      0,
      Math.PI * 2
    );
    ctx.fillStyle = 'rgba(58, 99, 116, 0.64)';
    ctx.fill();

    // Subtle water current ripples (animated in video mode)
    ctx.strokeStyle = 'rgba(186, 230, 253, 0.16)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 18; i++) {
      const rx = ((0.06 + (i * 0.037) % 0.58) * width + timeSec * 14) % (width * 0.68);
      const ry = (0.26 + ((i * 0.083) % 0.52)) * height;
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.quadraticCurveTo(rx + 18, ry - 4, rx + 36, ry + 1);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 7. Vehicles (DET-104 stalled van in flood, DET-105 supply truck on East Ward road)
  const drawVehicle = (vx, vy, vw, vh, color, angle) => {
    ctx.save();
    ctx.translate((vx + vw / 2) * width, (vy + vh / 2) * height);
    ctx.rotate(angle);
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.fillRect((-vw * width) / 2 + 3, (-vh * height) / 2 + 3, vw * width, vh * height);
    ctx.fillStyle = color;
    ctx.fillRect((-vw * width) / 2, (-vh * height) / 2, vw * width, vh * height);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect((-vw * width) / 4, (-vh * height) / 2 + 3, (vw * width) / 2.2, vh * height - 6);
    ctx.restore();
  };

  drawVehicle(0.485, 0.638, 0.048, 0.034, isPost ? '#d97706' : '#cbd5e1', 0.12);
  drawVehicle(0.778, 0.456, 0.046, 0.032, '#e2e8f0', -0.45);

  // 8. Stranded Persons visible in Post-Disaster scene (high-contrast rooftop clothing markers)
  if (isPost) {
    const persons = [
      [0.242, 0.376, '#ef4444'],
      [0.3, 0.412, '#f97316'],
      [0.632, 0.594, '#fb7185'],
    ];
    for (const [px, py, col] of persons) {
      ctx.beginPath();
      ctx.arc(px * width, py * height, 5.5, 0, Math.PI * 2);
      ctx.fillStyle = col;
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }

  // 9. Tree canopies (clustered dark vegetation)
  const trees = [
    [0.09, 0.09], [0.13, 0.12], [0.46, 0.27], [0.49, 0.3],
    [0.71, 0.14], [0.74, 0.19], [0.88, 0.42], [0.91, 0.48],
    [0.38, 0.85], [0.43, 0.88], [0.74, 0.78], [0.78, 0.84],
  ];
  for (const [tx, ty] of trees) {
    ctx.beginPath();
    ctx.arc(tx * width, ty * height, 14, 0, Math.PI * 2);
    ctx.fillStyle = isPost ? 'rgba(20, 48, 32, 0.85)' : 'rgba(28, 72, 41, 0.88)';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(tx * width - 3, ty * height - 3, 8, 0, Math.PI * 2);
    ctx.fillStyle = isPost ? 'rgba(34, 70, 48, 0.7)' : 'rgba(46, 102, 58, 0.75)';
    ctx.fill();
  }

  ctx.restore();

  // 10. Subtle tactical coordinate graticule + sensor stamp
  ctx.save();
  ctx.strokeStyle = 'rgba(0, 240, 255, 0.08)';
  ctx.lineWidth = 1;
  for (let gx = 160; gx < width; gx += 160) {
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, height);
    ctx.stroke();
  }
  for (let gy = 120; gy < height; gy += 120) {
    ctx.beginPath();
    ctx.moveTo(0, gy);
    ctx.lineTo(width, gy);
    ctx.stroke();
  }

  // Sensor metadata stamp (bottom-left)
  ctx.fillStyle = 'rgba(6, 11, 20, 0.82)';
  ctx.fillRect(14, height - 42, 430, 28);
  ctx.strokeStyle = 'rgba(0, 240, 255, 0.35)';
  ctx.strokeRect(14, height - 42, 430, 28);
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '600 12px "JetBrains Mono", monospace';
  const label = isPost
    ? 'POST-DISASTER UAV · NAVIC 26.7509°N 94.2037°E · SIMULATED'
    : 'PRE-DISASTER SAT · CARTOSAT-3 REF · NAVIC DATUM · SIM';
  ctx.fillText(label, 24, height - 24);
  ctx.restore();
}
