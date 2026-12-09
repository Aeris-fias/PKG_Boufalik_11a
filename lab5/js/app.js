/**
 * Уровень 4 (Приложение и визуализация): система координат, интерактив мышкой,
 * разбор входного файла по формату ЛР5, 60 FPS режим больших данных и графики отчёта.
 */
(() => {
  const GC = window.GeometryClipping;
  const SI = window.SpatialIndex;

  const canvas = document.getElementById("sceneCanvas");
  const ctx = canvas.getContext("2d");
  const depthChart = document.getElementById("depthChartCanvas");
  const densityChart = document.getElementById("densityChartCanvas");

  const modeSelect = document.getElementById("modeSelect");
  const presetSelect = document.getElementById("presetSelect");
  const chkOriginal = document.getElementById("chkOriginal");
  const chkClipped = document.getElementById("chkClipped");
  const chkQuadtree = document.getElementById("chkQuadtree");
  const chkUseQuadtree = document.getElementById("chkUseQuadtree");
  const segmentCountInput = document.getElementById("segmentCountInput");
  const segmentCountVal = document.getElementById("segmentCountVal");
  const maxDepthInput = document.getElementById("maxDepthInput");
  const maxDepthVal = document.getElementById("maxDepthVal");
  const btnGenerateData = document.getElementById("btnGenerateData");
  const btnRunBenchmark = document.getElementById("btnRunBenchmark");
  const btnResetView = document.getElementById("btnResetView");
  const fileInput = document.getElementById("fileInput");
  const statsBox = document.getElementById("statsBox");
  const benchmarkStatus = document.getElementById("benchmarkStatus");

  // Состояние камеры и геометрии (в мировых координатах)
  const view = {
    offsetX: 0,
    offsetY: 0,
    scale: 3.2, // пикселей на единицу мира
  };

  let clipWindow = { xmin: -60, ymin: -45, xmax: 60, ymax: 45 };

  let convexClipper = [
    { x: -55, y: -35 },
    { x: 55, y: -40 },
    { x: 70, y: 25 },
    { x: 0, y: 60 },
    { x: -65, y: 30 },
  ];

  let subjectPolygon = [
    { x: -95, y: -65 },
    { x: 95, y: -65 },
    { x: 95, y: 70 },
    { x: 25, y: 70 },
    { x: 25, y: 15 },
    { x: -25, y: 15 },
    { x: -25, y: 70 },
    { x: -95, y: 70 },
  ];

  let holePolygon = [
    { x: -60, y: -30 },
    { x: -15, y: -30 },
    { x: -15, y: -5 },
    { x: -60, y: -5 },
  ];

  let segments = [];
  let bigItems = [];
  let quadtree = null;

  // Взаимодействие мышкой
  let dragState = null;
  let lastFrameTime = performance.now();
  let fpsSmoothed = 60;

  function loadPreset(name) {
    if (name === "boundary-degenerate") {
      clipWindow = { xmin: -50, ymin: -40, xmax: 50, ymax: 40 };
      segments = [
        // Отрезок точно на верхней границе
        { x1: -50, y1: 40, x2: 50, y2: 40 },
        // Отрезок нулевой длины (точка) ровно в вершине (-50, 40)
        { x1: -50, y1: 40, x2: -50, y2: 40 },
        // Отрезок нулевой длины внутри окна
        { x1: 10, y1: 15, x2: 10, y2: 15 },
        // Ребро многоугольника / отрезок через вершину (50, -40)
        { x1: -20, y1: -80, x2: 50, y2: -40 },
        { x1: 50, y1: -40, x2: 90, y2: -20 },
      ];
    } else if (name === "concave-hole-split") {
      clipWindow = { xmin: -65, ymin: -50, xmax: 65, ymax: 50 };
      // Вогнутый П-образный многоугольник, при отсечении окном распадается на 2 части и имеет дыру
      subjectPolygon = [
        { x: -85, y: -70 },
        { x: 85, y: -70 },
        { x: 85, y: 65 },
        { x: 30, y: 65 },
        { x: 30, y: 5 },
        { x: -30, y: 5 },
        { x: -30, y: 65 },
        { x: -85, y: 65 },
      ];
      holePolygon = [
        { x: -55, y: -40 },
        { x: -15, y: -40 },
        { x: -15, y: -15 },
        { x: -55, y: -15 },
      ];
    } else {
      clipWindow = { xmin: -60, ymin: -45, xmax: 60, ymax: 45 };
      segments = [
        { x1: -110, y1: -20, x2: 110, y2: 35 },
        { x1: -80, y1: 70, x2: 20, y2: -70 },
        { x1: -60, y1: 45, x2: 60, y2: 45 }, // на границе
        { x1: 60, y1: -45, x2: 60, y2: -45 }, // точка в вершине
        { x1: -120, y1: 80, x2: -80, y2: 65 }, // полностью вне окна
        { x1: -20, y1: -10, x2: 25, y2: 20 }, // полностью внутри
      ];
    }
  }

  /**
   * Разбор входного файла по формату ЛР5:
   * n
   * X1_1 Y1_1 X2_1 Y2_1
   * ...
   * Xmin Ymin Xmax Ymax
   */
  function parseInputText(text) {
    const tokens = text.trim().split(/\s+/).map(Number).filter((v) => !Number.isNaN(v));
    if (tokens.length < 5) return;
    const n = Math.max(0, Math.floor(tokens[0]));
    const parsedSegments = [];
    let idx = 1;
    for (let i = 0; i < n && idx + 3 < tokens.length; i++) {
      parsedSegments.push({
        x1: tokens[idx],
        y1: tokens[idx + 1],
        x2: tokens[idx + 2],
        y2: tokens[idx + 3],
      });
      idx += 4;
    }
    if (idx + 3 < tokens.length) {
      clipWindow = GC.normalizeRect({
        xmin: tokens[idx],
        ymin: tokens[idx + 1],
        xmax: tokens[idx + 2],
        ymax: tokens[idx + 3],
      });
    }
    if (parsedSegments.length > 0) {
      segments = parsedSegments;
    }
  }

  function rebuildBigData() {
    const count = Number(segmentCountInput.value);
    const depth = Number(maxDepthInput.value);
    segmentCountVal.textContent = String(count);
    maxDepthVal.textContent = String(depth);

    const t0 = performance.now();
    bigItems = SI.buildSegmentItems(count, 500);
    quadtree = SI.buildQuadtree(bigItems, depth, 500);
    const buildMs = (performance.now() - t0).toFixed(1);
    benchmarkStatus.textContent = `Индекс построен за ${buildMs} мс (${count.toLocaleString()} отрезков, глубина ${depth})`;
  }

  function worldToScreen(wx, wy) {
    return {
      x: canvas.width * 0.5 + view.offsetX + wx * view.scale,
      y: canvas.height * 0.5 + view.offsetY - wy * view.scale,
    };
  }

  function screenToWorld(sx, sy) {
    return {
      x: (sx - canvas.width * 0.5 - view.offsetX) / view.scale,
      y: -(sy - canvas.height * 0.5 - view.offsetY) / view.scale,
    };
  }

  function drawCoordinateSystem() {
    const stepWorld = view.scale > 6 ? 10 : view.scale > 2.2 ? 25 : 50;
    const topLeft = screenToWorld(0, 0);
    const botRight = screenToWorld(canvas.width, canvas.height);

    const startX = Math.floor(topLeft.x / stepWorld) * stepWorld;
    const endX = Math.ceil(botRight.x / stepWorld) * stepWorld;
    const startY = Math.floor(botRight.y / stepWorld) * stepWorld;
    const endY = Math.ceil(topLeft.y / stepWorld) * stepWorld;

    ctx.lineWidth = 1;
    ctx.font = "11px Inter, sans-serif";

    for (let x = startX; x <= endX; x += stepWorld) {
      const s = worldToScreen(x, 0);
      ctx.strokeStyle = Math.abs(x) < 1e-6 ? "rgba(148,163,184,0.45)" : "rgba(148,163,184,0.08)";
      ctx.beginPath();
      ctx.moveTo(s.x, 0);
      ctx.lineTo(s.x, canvas.height);
      ctx.stroke();

      if (Math.abs(x) > 1e-6) {
        ctx.fillStyle = "rgba(148,163,184,0.55)";
        ctx.fillText(String(x), s.x + 3, worldToScreen(0, 0).y - 4);
      }
    }

    for (let y = startY; y <= endY; y += stepWorld) {
      const s = worldToScreen(0, y);
      ctx.strokeStyle = Math.abs(y) < 1e-6 ? "rgba(148,163,184,0.45)" : "rgba(148,163,184,0.08)";
      ctx.beginPath();
      ctx.moveTo(0, s.y);
      ctx.lineTo(canvas.width, s.y);
      ctx.stroke();

      if (Math.abs(y) > 1e-6) {
        ctx.fillStyle = "rgba(148,163,184,0.55)";
        ctx.fillText(String(y), worldToScreen(0, 0).x + 5, s.y - 3);
      }
    }
  }

  function drawRect(rect, strokeStyle, fillStyle = null, lineWidth = 2) {
    const p1 = worldToScreen(rect.xmin, rect.ymax);
    const p2 = worldToScreen(rect.xmax, rect.ymin);
    const w = p2.x - p1.x;
    const h = p2.y - p1.y;
    if (fillStyle) {
      ctx.fillStyle = fillStyle;
      ctx.fillRect(p1.x, p1.y, w, h);
    }
    ctx.strokeStyle = strokeStyle;
    ctx.lineWidth = lineWidth;
    ctx.strokeRect(p1.x, p1.y, w, h);
  }

  function drawSegment(seg, color, width = 2) {
    const a = worldToScreen(seg.x1, seg.y1);
    const b = worldToScreen(seg.x2, seg.y2);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    if (seg.isPoint || Math.hypot(a.x - b.x, a.y - b.y) < 1.5) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(a.x, a.y, Math.max(4, width + 1.5), 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }

  function drawPolygon(pts, strokeStyle, fillStyle, lineWidth = 2, closed = true) {
    if (!pts || pts.length < 2) return;
    ctx.beginPath();
    pts.forEach((p, idx) => {
      const s = worldToScreen(p.x, p.y);
      if (idx === 0) ctx.moveTo(s.x, s.y);
      else ctx.lineTo(s.x, s.y);
    });
    if (closed) ctx.closePath();
    if (fillStyle) {
      ctx.fillStyle = fillStyle;
      ctx.fill();
    }
    ctx.strokeStyle = strokeStyle;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }

  function renderStats(metrics) {
    statsBox.innerHTML = metrics
      .map(
        (m) => `
      <div class="stat-item">
        <div class="stat-label">${m.label}</div>
        <div class="stat-value">${m.value}</div>
      </div>`
      )
      .join("");
  }

  function drawBarChart(targetCanvas, series, color) {
    const cctx = targetCanvas.getContext("2d");
    const w = targetCanvas.width;
    const h = targetCanvas.height;
    cctx.clearRect(0, 0, w, h);

    const padL = 38;
    const padR = 14;
    const padT = 16;
    const padB = 28;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;

    const maxVal = Math.max(0.01, ...series.map((d) => d.value));

    cctx.strokeStyle = "rgba(148,163,184,0.2)";
    cctx.beginPath();
    cctx.moveTo(padL, padT);
    cctx.lineTo(padL, padT + plotH);
    cctx.lineTo(padL + plotW, padT + plotH);
    cctx.stroke();

    cctx.fillStyle = "#94a3b8";
    cctx.font = "10px Inter, sans-serif";
    cctx.fillText(`${maxVal.toFixed(2)}`, 4, padT + 8);
    cctx.fillText("0", 18, padT + plotH);

    const slotW = plotW / series.length;
    const barW = Math.min(36, slotW * 0.56);

    series.forEach((d, i) => {
      const bh = (d.value / maxVal) * (plotH - 6);
      const x = padL + i * slotW + (slotW - barW) * 0.5;
      const y = padT + plotH - bh;

      cctx.fillStyle = color;
      cctx.fillRect(x, y, barW, bh);

      cctx.fillStyle = "#e2e8f0";
      cctx.fillText(d.value.toFixed(2), x, y - 3);

      cctx.fillStyle = "#94a3b8";
      cctx.fillText(d.label, x, padT + plotH + 14);
    });
  }

  function renderScene(now) {
    const dt = Math.max(1, now - lastFrameTime);
    lastFrameTime = now;
    fpsSmoothed = fpsSmoothed * 0.9 + (1000 / dt) * 0.1;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    drawCoordinateSystem();

    const mode = modeSelect.value;

    if (mode === "segments") {
      drawRect(clipWindow, "#38bdf8", "rgba(56, 189, 248, 0.08)", 2.2);

      let csOps = 0;
      let lbOps = 0;
      let visibleCount = 0;

      for (const seg of segments) {
        if (chkOriginal.checked) {
          drawSegment(seg, "rgba(148, 163, 184, 0.45)", 1.6);
        }
        const csRes = GC.clipCohenSutherland(seg, clipWindow);
        const lbRes = GC.clipLiangBarsky(seg, clipWindow);
        csOps += csRes.ops;
        lbOps += lbRes.ops;

        if (chkClipped.checked && lbRes.visible && lbRes.segment) {
          visibleCount += 1;
          drawSegment(lbRes.segment, "#22c55e", 2.8);
        }
      }

      renderStats([
        { label: "Отрезков / видно", value: `${segments.length} / ${visibleCount}` },
        { label: "Операций (С-К)", value: String(csOps) },
        { label: "Операций (Л-Б)", value: String(lbOps) },
        { label: "FPS", value: `${Math.round(fpsSmoothed)}` },
      ]);
    } else if (mode === "convex-clip") {
      drawPolygon(convexClipper, "#38bdf8", "rgba(56, 189, 248, 0.1)", 2.2, true);

      let visibleCount = 0;
      for (const seg of segments) {
        if (chkOriginal.checked) {
          drawSegment(seg, "rgba(148, 163, 184, 0.45)", 1.6);
        }
        const clipped = GC.clipSegmentConvexPolygon(seg, convexClipper);
        if (chkClipped.checked && clipped) {
          visibleCount += 1;
          drawSegment(clipped, "#22c55e", 2.8);
        }
      }

      renderStats([
        { label: "Отрезков / видно", value: `${segments.length} / ${visibleCount}` },
        { label: "Выпуклость окна", value: GC.isConvexCCW(convexClipper) ? "Да (CCW)" : "Нет" },
        { label: "Допуск ε", value: "1e-7" },
        { label: "FPS", value: `${Math.round(fpsSmoothed)}` },
      ]);
    } else if (mode === "weiler-atherton") {
      const clipPolyFromRect = [
        { x: clipWindow.xmin, y: clipWindow.ymin },
        { x: clipWindow.xmax, y: clipWindow.ymin },
        { x: clipWindow.xmax, y: clipWindow.ymax },
        { x: clipWindow.xmin, y: clipWindow.ymax },
      ];
      drawPolygon(clipPolyFromRect, "#38bdf8", "rgba(56, 189, 248, 0.08)", 2.2, true);

      if (chkOriginal.checked) {
        drawPolygon(subjectPolygon, "rgba(148, 163, 184, 0.7)", "rgba(148, 163, 184, 0.08)", 1.8, true);
        if (holePolygon.length >= 3) {
          drawPolygon(holePolygon, "rgba(244, 63, 94, 0.65)", "rgba(11, 15, 25, 0.55)", 1.5, true);
        }
      }

      const waRes = GC.clipWeilerAtherton(subjectPolygon, clipPolyFromRect);
      if (chkClipped.checked) {
        for (const poly of waRes.outerPolygons) {
          drawPolygon(poly, "#22c55e", "rgba(34, 197, 94, 0.25)", 2.6, true);
        }
        for (const h of waRes.holes) {
          drawPolygon(h, "#f59e0b", "rgba(11, 15, 25, 0.85)", 2.0, true);
        }
      }

      renderStats([
        { label: "Частей (распад)", value: String(waRes.splitCount) },
        { label: "Внутренних дыр", value: String(waRes.holeCount) },
        { label: "Точность ε", value: "1e-7" },
        { label: "FPS", value: `${Math.round(fpsSmoothed)}` },
      ]);
    } else if (mode === "big-data") {
      if (!quadtree) rebuildBigData();

      if (chkQuadtree.checked && quadtree) {
        const boxes = quadtree.collectBoxes([]);
        for (let i = 0; i < boxes.length; i++) {
          drawRect(boxes[i], "rgba(168, 85, 247, 0.22)", null, 1);
        }
      }

      const t0 = performance.now();
      let candidates = [];
      const qStats = { visitedNodes: 0, candidates: 0 };

      if (chkUseQuadtree.checked && quadtree) {
        quadtree.query(clipWindow, candidates, qStats);
      } else {
        for (let i = 0; i < bigItems.length; i++) {
          qStats.candidates += 1;
          if (SI.aabbIntersectsRectBitmask(bigItems[i].minX, bigItems[i].minY, bigItems[i].maxX, bigItems[i].maxY, clipWindow)) {
            candidates.push(bigItems[i]);
          }
        }
      }

      let visibleCount = 0;
      const drawLimit = 4000;
      for (let i = 0; i < candidates.length; i++) {
        const res = GC.clipLiangBarsky(candidates[i], clipWindow);
        if (res.visible && res.segment) {
          visibleCount += 1;
          if (chkClipped.checked && visibleCount <= drawLimit) {
            drawSegment(res.segment, "#22c55e", 2);
          }
        }
      }
      const clipMs = (performance.now() - t0).toFixed(2);

      drawRect(clipWindow, "#38bdf8", "rgba(56, 189, 248, 0.1)", 2.2);

      renderStats([
        { label: "Всего отрезков", value: bigItems.length.toLocaleString() },
        { label: "Кандидатов / видно", value: `${candidates.length} / ${visibleCount}` },
        { label: "Время отсечения", value: `${clipMs} мс` },
        { label: "FPS", value: `${Math.round(fpsSmoothed)}` },
      ]);
    }

    requestAnimationFrame(renderScene);
  }

  function resizeCanvas() {
    const rect = canvas.parentElement.getBoundingClientRect();
    canvas.width = Math.max(300, Math.floor(rect.width));
    canvas.height = Math.max(260, Math.floor(rect.height));
  }

  canvas.addEventListener("mousedown", (e) => {
    const world = screenToWorld(e.offsetX, e.offsetY);
    const insideWin =
      world.x >= clipWindow.xmin &&
      world.x <= clipWindow.xmax &&
      world.y >= clipWindow.ymin &&
      world.y <= clipWindow.ymax;

    if (e.button === 1 || e.button === 2 || e.shiftKey) {
      dragState = { type: "pan", startX: e.clientX, startY: e.clientY, origOffsetX: view.offsetX, origOffsetY: view.offsetY };
    } else if (insideWin) {
      dragState = {
        type: "window",
        startWorldX: world.x,
        startWorldY: world.y,
        origWin: { ...clipWindow },
      };
    } else {
      dragState = { type: "pan", startX: e.clientX, startY: e.clientY, origOffsetX: view.offsetX, origOffsetY: view.offsetY };
    }
  });

  window.addEventListener("mousemove", (e) => {
    if (!dragState) return;
    if (dragState.type === "pan") {
      view.offsetX = dragState.origOffsetX + (e.clientX - dragState.startX);
      view.offsetY = dragState.origOffsetY + (e.clientY - dragState.startY);
    } else if (dragState.type === "window") {
      const rect = canvas.getBoundingClientRect();
      const world = screenToWorld(e.clientX - rect.left, e.clientY - rect.top);
      const dx = world.x - dragState.startWorldX;
      const dy = world.y - dragState.startWorldY;
      clipWindow = {
        xmin: dragState.origWin.xmin + dx,
        xmax: dragState.origWin.xmax + dx,
        ymin: dragState.origWin.ymin + dy,
        ymax: dragState.origWin.ymax + dy,
      };
    }
  });

  window.addEventListener("mouseup", () => {
    dragState = null;
  });

  canvas.addEventListener("contextmenu", (e) => e.preventDefault());

  canvas.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
      view.scale = Math.max(0.4, Math.min(35, view.scale * factor));
    },
    { passive: false }
  );

  presetSelect.addEventListener("change", () => loadPreset(presetSelect.value));
  btnGenerateData.addEventListener("click", rebuildBigData);
  segmentCountInput.addEventListener("input", () => {
    segmentCountVal.textContent = segmentCountInput.value;
  });
  maxDepthInput.addEventListener("input", () => {
    maxDepthVal.textContent = maxDepthInput.value;
  });

  btnRunBenchmark.addEventListener("click", () => {
    benchmarkStatus.textContent = "Выполняются замеры...";
    setTimeout(() => {
      const res = SI.runBenchmarkSuite(clipWindow);
      drawBarChart(depthChart, res.depthSeries, "#38bdf8");
      drawBarChart(densityChart, res.densitySeries, "#a855f7");
      benchmarkStatus.textContent = "Замеры завершены (усреднение по 25 проходам)";
    }, 20);
  });

  btnResetView.addEventListener("click", () => {
    view.offsetX = 0;
    view.offsetY = 0;
    view.scale = modeSelect.value === "big-data" ? 1.6 : 3.2;
  });

  fileInput.addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    parseInputText(text);
    modeSelect.value = "segments";
  });

  window.addEventListener("resize", resizeCanvas);

  loadPreset("standard");
  resizeCanvas();
  drawBarChart(
    depthChart,
    [
      { label: "D=3", value: 0 },
      { label: "D=5", value: 0 },
      { label: "D=7", value: 0 },
      { label: "D=9", value: 0 },
      { label: "D=11", value: 0 },
    ],
    "#38bdf8"
  );
  drawBarChart(
    densityChart,
    [
      { label: "50k", value: 0 },
      { label: "150k", value: 0 },
      { label: "300k", value: 0 },
      { label: "500k", value: 0 },
    ],
    "#a855f7"
  );
  requestAnimationFrame(renderScene);
})();