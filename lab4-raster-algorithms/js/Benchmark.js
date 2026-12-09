import { VirtualGrid } from "./VirtualGrid.js";
import { RasterEngine } from "./RasterEngine.js";

/**
 * Модуль Benchmark:
 * Стресс-тестирование производительности (100 000 отрезков + 50 000 окружностей)
 * на чистом виртуальном растре без UI-накладных расходов и построение графиков.
 */
export function runFullBenchmark({ summaryContainer, countCanvas, lengthCanvas }) {
  const benchGrid = new VirtualGrid(-200, 200, -200, 200);
  const lineCount = 100000;
  const circleCount = 50000;

  // Генерация 100 000 случайных отрезков во всех 8 октантах
  const lines = [];
  for (let i = 0; i < lineCount; i++) {
    const x0 = Math.floor(Math.random() * 240) - 120;
    const y0 = Math.floor(Math.random() * 240) - 120;
    const x1 = Math.floor(Math.random() * 240) - 120;
    const y1 = Math.floor(Math.random() * 240) - 120;
    lines.push([x0, y0, x1, y1]);
  }

  // Генерация 50 000 окружностей разного радиуса
  const circles = [];
  for (let i = 0; i < circleCount; i++) {
    const cx = Math.floor(Math.random() * 140) - 70;
    const cy = Math.floor(Math.random() * 140) - 70;
    const r = 1 + Math.floor(Math.random() * 65);
    circles.push([cx, cy, r]);
  }

  const measure = (fn) => {
    benchGrid.clear();
    const start = performance.now();
    fn();
    return performance.now() - start;
  };

  const tStep = measure(() => {
    for (const [x0, y0, x1, y1] of lines) RasterEngine.stepLine(x0, y0, x1, y1, benchGrid);
  });
  const tDda = measure(() => {
    for (const [x0, y0, x1, y1] of lines) RasterEngine.ddaLine(x0, y0, x1, y1, benchGrid);
  });
  const tBresLine = measure(() => {
    for (const [x0, y0, x1, y1] of lines) RasterEngine.bresenhamLine(x0, y0, x1, y1, benchGrid);
  });
  const tWu = measure(() => {
    for (const [x0, y0, x1, y1] of lines) RasterEngine.wuLine(x0, y0, x1, y1, benchGrid);
  });
  const tCastle = measure(() => {
    for (const [x0, y0, x1, y1] of lines) RasterEngine.castlePitewayCurve(x0, y0, x1, y1, 6, benchGrid);
  });
  const tCircle = measure(() => {
    for (const [cx, cy, r] of circles) RasterEngine.bresenhamCircle(cx, cy, r, benchGrid);
  });

  summaryContainer.innerHTML = `
    <div class="bench-card"><div class="name">Пошаговый (100k линий)</div><div class="val">${tStep.toFixed(1)} мс</div><div class="sub">Вещественное умножение/деление</div></div>
    <div class="bench-card"><div class="name">ЦДА (100k линий)</div><div class="val">${tDda.toFixed(1)} мс</div><div class="sub">Вещественные накопления + Math.round</div></div>
    <div class="bench-card"><div class="name">Брезенхем линия (100k)</div><div class="val">${tBresLine.toFixed(1)} мс</div><div class="sub">Целочисленная арифметика, 8 октантов</div></div>
    <div class="bench-card"><div class="name">Ву сглаживание (100k)</div><div class="val">${tWu.toFixed(1)} мс</div><div class="sub">2 соседних пикселя с дробной альфой</div></div>
    <div class="bench-card"><div class="name">Кастл-Питвей (100k кривых)</div><div class="val">${tCastle.toFixed(1)} мс</div><div class="sub">Целочисленная коррекция по дуге</div></div>
    <div class="bench-card"><div class="name">Брезенхем круг (50k)</div><div class="val">${tCircle.toFixed(1)} мс</div><div class="sub">8-кратная симметрия окружности</div></div>
  `;

  // График 1: зависимость времени от числа примитивов
  const counts = [10000, 25000, 50000, 100000];
  const seriesCount = {
    dda: counts.map((n) => measure(() => {
      for (let i = 0; i < n; i++) {
        const [x0, y0, x1, y1] = lines[i];
        RasterEngine.ddaLine(x0, y0, x1, y1, benchGrid);
      }
    })),
    bres: counts.map((n) => measure(() => {
      for (let i = 0; i < n; i++) {
        const [x0, y0, x1, y1] = lines[i];
        RasterEngine.bresenhamLine(x0, y0, x1, y1, benchGrid);
      }
    })),
    wu: counts.map((n) => measure(() => {
      for (let i = 0; i < n; i++) {
        const [x0, y0, x1, y1] = lines[i];
        RasterEngine.wuLine(x0, y0, x1, y1, benchGrid);
      }
    }))
  };

  drawLineChart(
    countCanvas,
    counts.map((c) => `${c / 1000}k`),
    [
      { label: "ЦДА", color: "#f97316", data: seriesCount.dda },
      { label: "Брезенхем", color: "#22c55e", data: seriesCount.bres },
      { label: "Ву (AA)", color: "#38bdf8", data: seriesCount.wu }
    ],
    "Количество отрезков"
  );

  // График 2: зависимость времени от длины отрезков
  const lengths = [10, 30, 60, 100, 150];
  const fixedN = 20000;
  const seriesLen = {
    dda: lengths.map((len) => measure(() => {
      for (let i = 0; i < fixedN; i++) {
        RasterEngine.ddaLine(-10, -10, -10 + len, -10 + Math.floor(len * 0.6), benchGrid);
      }
    })),
    bres: lengths.map((len) => measure(() => {
      for (let i = 0; i < fixedN; i++) {
        RasterEngine.bresenhamLine(-10, -10, -10 + len, -10 + Math.floor(len * 0.6), benchGrid);
      }
    }))
  };

  drawLineChart(
    lengthCanvas,
    lengths.map((l) => `L=${l}`),
    [
      { label: "ЦДА (20k)", color: "#f97316", data: seriesLen.dda },
      { label: "Брезенхем (20k)", color: "#22c55e", data: seriesLen.bres }
    ],
    "Длина отрезка (пиксели)"
  );
}

function drawLineChart(canvas, labels, series, xTitle) {
  const ctx = canvas.getContext("2d");
  const w = canvas.width;
  const h = canvas.height;
  const padL = 52, padR = 20, padT = 24, padB = 42;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;

  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = "#0b101d";
  ctx.fillRect(0, 0, w, h);

  const maxVal = Math.max(1, ...series.flatMap((s) => s.data));

  ctx.strokeStyle = "#475569";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(padL, padT);
  ctx.lineTo(padL, padT + plotH);
  ctx.lineTo(padL + plotW, padT + plotH);
  ctx.stroke();

  ctx.fillStyle = "#94a3b8";
  ctx.font = "11px monospace";
  ctx.fillText(`${maxVal.toFixed(0)}мс`, 6, padT + 8);
  ctx.fillText("0мс", 16, padT + plotH);
  ctx.fillText(xTitle, padL + plotW / 2 - 45, h - 8);

  labels.forEach((lbl, idx) => {
    const x = padL + (idx / Math.max(1, labels.length - 1)) * plotW;
    ctx.fillText(lbl, x - 14, padT + plotH + 16);
  });

  let legX = padL + 10;
  for (const s of series) {
    ctx.fillStyle = s.color;
    ctx.fillRect(legX, 6, 12, 4);
    ctx.fillStyle = "#e2e8f0";
    ctx.fillText(s.label, legX + 16, 12);
    legX += 110;

    ctx.strokeStyle = s.color;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    s.data.forEach((val, idx) => {
      const x = padL + (idx / Math.max(1, s.data.length - 1)) * plotW;
      const y = padT + plotH - (val / maxVal) * plotH;
      if (idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
  }
}