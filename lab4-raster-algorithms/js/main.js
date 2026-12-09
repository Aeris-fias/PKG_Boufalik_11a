import { VirtualGrid } from "./VirtualGrid.js";
import { RasterEngine } from "./RasterEngine.js";
import { GridPainter } from "./GridPainter.js";
import { runFullBenchmark } from "./Benchmark.js";

const grid = new VirtualGrid(-120, 120, -120, 120);
const canvas = document.getElementById("rasterCanvas");
const painter = new GridPainter(canvas);

const algSelect = document.getElementById("algorithmSelect");
const lineInputs = document.getElementById("lineInputs");
const circleInputs = document.getElementById("circleInputs");
const curveInputs = document.getElementById("curveInputs");
const scaleSlider = document.getElementById("scaleSlider");
const scaleValue = document.getElementById("scaleValue");
const traceBody = document.querySelector("#traceTable tbody");
const formulaHint = document.getElementById("formulaHint");

let lastOverlay = null;

function syncInputGroups() {
  const alg = algSelect.value;
  lineInputs.classList.toggle("hidden", alg === "bresenhamCircle" || alg === "castlePiteway");
  circleInputs.classList.toggle("hidden", alg !== "bresenhamCircle");
  curveInputs.classList.toggle("hidden", alg !== "castlePiteway");
}

function getInt(id, fallback = 0) {
  const v = parseInt(document.getElementById(id).value, 10);
  return Number.isNaN(v) ? fallback : v;
}

function renderTraceTable(trace) {
  traceBody.innerHTML = "";
  for (const row of trace) {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${row.step}</td>
      <td><code>${row.calc}</code></td>
      <td>(${row.x}, ${row.y})</td>
      <td>${row.alpha}</td>
    `;
    traceBody.appendChild(tr);
  }
}

function runCurrentAlgorithm() {
  grid.clear();
  const alg = algSelect.value;
  const trace = [];
  let overlay = null;
  let label = "";

  const t0 = performance.now();

  if (alg === "step") {
    const x0 = getInt("x1"), y0 = getInt("y1"), x1 = getInt("x2"), y1 = getInt("y2");
    RasterEngine.stepLine(x0, y0, x1, y1, grid, trace);
    overlay = { type: "line", x0, y0, x1, y1 };
    label = `Пошаговый алгоритм (${x0},${y0}) → (${x1},${y1})`;
    formulaHint.textContent = "y = k·x + b либо x = (1/k)·y + c";
  } else if (alg === "dda") {
    const x0 = getInt("x1"), y0 = getInt("y1"), x1 = getInt("x2"), y1 = getInt("y2");
    RasterEngine.ddaLine(x0, y0, x1, y1, grid, trace);
    overlay = { type: "line", x0, y0, x1, y1 };
    label = `ЦДА (${x0},${y0}) → (${x1},${y1})`;
    formulaHint.textContent = "steps = max(|dx|, |dy|), вещественные приращения Δx, Δy";
  } else if (alg === "bresenhamLine") {
    const x0 = getInt("x1"), y0 = getInt("y1"), x1 = getInt("x2"), y1 = getInt("y2");
    RasterEngine.bresenhamLine(x0, y0, x1, y1, grid, trace);
    overlay = { type: "line", x0, y0, x1, y1 };
    label = `Брезенхем отрезок (${x0},${y0}) → (${x1},${y1})`;
    formulaHint.textContent = "Целочисленная ошибка err, учёт всех 8 октантов (sx, sy)";
  } else if (alg === "bresenhamCircle") {
    const cx = getInt("cx"), cy = getInt("cy"), r = Math.max(1, getInt("radius", 10));
    RasterEngine.bresenhamCircle(cx, cy, r, grid, trace);
    overlay = { type: "circle", cx, cy, r };
    label = `Брезенхем окружность (${cx},${cy}), R=${r}`;
    formulaHint.textContent = "d = 3 - 2R; копирование по симметрии 8 октантов";
  } else if (alg === "wu") {
    const x0 = getInt("x1"), y0 = getInt("y1"), x1 = getInt("x2"), y1 = getInt("y2");
    RasterEngine.wuLine(x0, y0, x1, y1, grid, trace);
    overlay = { type: "line", x0, y0, x1, y1 };
    label = `Сглаживание Ву (${x0},${y0}) → (${x1},${y1})`;
    formulaHint.textContent = "Дробная часть координаты задаёт прозрачность двух соседних пикселей";
  } else if (alg === "castlePiteway") {
    const x0 = getInt("cpx0"), y0 = getInt("cpy0"), x1 = getInt("cpx1"), y1 = getInt("cpy1");
    const sag = getInt("curveSag", 8);
    RasterEngine.castlePitewayCurve(x0, y0, x1, y1, sag, grid, trace);
    label = `Кастл-Питвей кривая (${x0},${y0}) → (${x1},${y1}), прогиб=${sag}`;
    formulaHint.textContent = "Целочисленное решающее условие по параметру и нормальному сдвигу";
  }

  if (document.getElementById("compareAllLines").checked && alg !== "bresenhamCircle") {
    const x0 = getInt("x1"), y0 = getInt("y1"), x1 = getInt("x2"), y1 = getInt("y2");
    RasterEngine.ddaLine(x0, y0, x1 + 2, y1 - 2, grid);
    RasterEngine.bresenhamLine(x0, y0, x1 + 4, y1 - 4, grid);
    RasterEngine.wuLine(x0, y0, x1 + 6, y1 - 6, grid);
  }

  const elapsed = performance.now() - t0;
  lastOverlay = overlay;

  document.getElementById("statusInfo").textContent = label;
  document.getElementById("pixelCount").textContent = String(grid.activeCount);
  document.getElementById("execTime").textContent = `${elapsed.toFixed(4)} мс`;

  renderTraceTable(trace);
  painter.render(grid, {
    scale: getInt("scaleSlider", 24),
    showGrid: document.getElementById("showGrid").checked,
    showOverlay: document.getElementById("showOverlay").checked,
    highlightOverlay: lastOverlay
  });
}

// Обработчики событий UI
algSelect.addEventListener("change", () => {
  syncInputGroups();
  runCurrentAlgorithm();
});

scaleSlider.addEventListener("input", () => {
  scaleValue.textContent = scaleSlider.value;
  painter.render(grid, {
    scale: getInt("scaleSlider", 24),
    showGrid: document.getElementById("showGrid").checked,
    showOverlay: document.getElementById("showOverlay").checked,
    highlightOverlay: lastOverlay
  });
});

document.getElementById("renderBtn").addEventListener("click", runCurrentAlgorithm);

document.getElementById("clearBtn").addEventListener("click", () => {
  grid.clear();
  lastOverlay = null;
  traceBody.innerHTML = "";
  document.getElementById("pixelCount").textContent = "0";
  painter.render(grid, {
    scale: getInt("scaleSlider", 24),
    showGrid: document.getElementById("showGrid").checked,
    showOverlay: false,
    highlightOverlay: null
  });
});

document.getElementById("showGrid").addEventListener("change", runCurrentAlgorithm);
document.getElementById("showOverlay").addEventListener("change", runCurrentAlgorithm);
document.getElementById("compareAllLines").addEventListener("change", runCurrentAlgorithm);

document.getElementById("runBenchmarkBtn").addEventListener("click", () => {
  runFullBenchmark({
    summaryContainer: document.getElementById("benchmarkSummary"),
    countCanvas: document.getElementById("chartCountCanvas"),
    lengthCanvas: document.getElementById("chartLengthCanvas")
  });
});

syncInputGroups();
runCurrentAlgorithm();