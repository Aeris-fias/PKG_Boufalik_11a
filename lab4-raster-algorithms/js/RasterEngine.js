/**
 * Модуль RasterEngine:
 * Чистые алгоритмы растеризации. Принимают координаты и объект target
 * с единственным методом target.setPixel(x, y, intensity).
 */
export const RasterEngine = {
  // 1. Пошаговый алгоритм (уравнение прямой y = kx + b или x = (1/k)y + c)
  stepLine(x0, y0, x1, y1, target, trace = null) {
    const dx = x1 - x0;
    const dy = y1 - y0;
    let stepNum = 0;

    if (dx === 0 && dy === 0) {
      target.setPixel(x0, y0, 1.0);
      if (trace) trace.push({ step: 1, calc: `точка (${x0}, ${y0})`, x: x0, y: y0, alpha: 1.0 });
      return;
    }

    if (Math.abs(dx) >= Math.abs(dy)) {
      const startX = Math.min(x0, x1);
      const endX = Math.max(x0, x1);
      const k = dy / dx;
      const b = y0 - k * x0;

      for (let x = startX; x <= endX; x++) {
        const yFloat = k * x + b;
        const y = Math.round(yFloat);
        target.setPixel(x, y, 1.0);
        if (trace && trace.length < 40) {
          stepNum++;
          trace.push({
            step: stepNum,
            calc: `k=${k.toFixed(2)}, y=${k.toFixed(2)}*${x}+${b.toFixed(2)}=${yFloat.toFixed(2)}`,
            x,
            y,
            alpha: 1.0
          });
        }
      }
    } else {
      const startY = Math.min(y0, y1);
      const endY = Math.max(y0, y1);
      const invK = dx / dy;
      const c = x0 - invK * y0;

      for (let y = startY; y <= endY; y++) {
        const xFloat = invK * y + c;
        const x = Math.round(xFloat);
        target.setPixel(x, y, 1.0);
        if (trace && trace.length < 40) {
          stepNum++;
          trace.push({
            step: stepNum,
            calc: `dx/dy=${invK.toFixed(2)}, x=${invK.toFixed(2)}*${y}+${c.toFixed(2)}=${xFloat.toFixed(2)}`,
            x,
            y,
            alpha: 1.0
          });
        }
      }
    }
  },

  // 2. Алгоритм ЦДА (Digital Differential Analyzer)
  ddaLine(x0, y0, x1, y1, target, trace = null) {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const steps = Math.max(Math.abs(dx), Math.abs(dy));

    if (steps === 0) {
      target.setPixel(x0, y0, 1.0);
      if (trace) trace.push({ step: 1, calc: "steps = 0", x: x0, y: y0, alpha: 1.0 });
      return;
    }

    const xInc = dx / steps;
    const yInc = dy / steps;
    let x = x0;
    let y = y0;

    for (let i = 0; i <= steps; i++) {
      const rx = Math.round(x);
      const ry = Math.round(y);
      target.setPixel(rx, ry, 1.0);
      if (trace && trace.length < 40) {
        trace.push({
          step: i + 1,
          calc: `x=${x.toFixed(2)}, y=${y.toFixed(2)} (Δx=${xInc.toFixed(2)}, Δy=${yInc.toFixed(2)})`,
          x: rx,
          y: ry,
          alpha: 1.0
        });
      }
      x += xInc;
      y += yInc;
    }
  },

  // 3. Обобщённый целочисленный алгоритм Брезенхема (все 8 октантов)
  bresenhamLine(x0, y0, x1, y1, target, trace = null) {
    let x = x0;
    let y = y0;
    const dx = Math.abs(x1 - x0);
    const dy = Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1;
    const sy = y0 < y1 ? 1 : -1;
    let step = 0;

    if (dx >= dy) {
      let err = 2 * dy - dx;
      while (true) {
        target.setPixel(x, y, 1.0);
        if (trace && trace.length < 40) {
          step++;
          trace.push({ step, calc: `err=${err}, sx=${sx}, sy=${sy}`, x, y, alpha: 1.0 });
        }
        if (x === x1) break;
        if (err >= 0) {
          y += sy;
          err -= 2 * dx;
        }
        err += 2 * dy;
        x += sx;
      }
    } else {
      let err = 2 * dx - dy;
      while (true) {
        target.setPixel(x, y, 1.0);
        if (trace && trace.length < 40) {
          step++;
          trace.push({ step, calc: `err=${err}, sx=${sx}, sy=${sy}`, x, y, alpha: 1.0 });
        }
        if (y === y1) break;
        if (err >= 0) {
          x += sx;
          err -= 2 * dy;
        }
        err += 2 * dx;
        y += sy;
      }
    }
  },

  // 4. Алгоритм Брезенхема для окружности (симметрия 8 октантов)
  bresenhamCircle(cx, cy, r, target, trace = null) {
    if (r <= 0) {
      target.setPixel(cx, cy, 1.0);
      return;
    }

    let x = 0;
    let y = r;
    let d = 3 - 2 * r;
    let step = 0;

    const plot8 = (px, py) => {
      target.setPixel(cx + px, cy + py, 1.0);
      target.setPixel(cx - px, cy + py, 1.0);
      target.setPixel(cx + px, cy - py, 1.0);
      target.setPixel(cx - px, cy - py, 1.0);
      target.setPixel(cx + py, cy + px, 1.0);
      target.setPixel(cx - py, cy + px, 1.0);
      target.setPixel(cx + py, cy - px, 1.0);
      target.setPixel(cx - py, cy - px, 1.0);
    };

    while (y >= x) {
      plot8(x, y);
      if (trace && trace.length < 40) {
        step++;
        trace.push({
          step,
          calc: `d=${d}, x=${x}, y=${y} (8 симметричных точек)`,
          x: cx + x,
          y: cy + y,
          alpha: 1.0
        });
      }
      x++;
      if (d > 0) {
        y--;
        d = d + 4 * (x - y) + 10;
      } else {
        d = d + 4 * x + 6;
      }
    }
  },

  // 5. Алгоритм Ву (Wu Anti-Aliasing) с честной прозрачностью двух соседних пикселей
  wuLine(x0, y0, x1, y1, target, trace = null) {
    const fpart = (v) => v - Math.floor(v);
    const rfpart = (v) => 1 - fpart(v);

    const steep = Math.abs(y1 - y0) > Math.abs(x1 - x0);
    let ax = x0, ay = y0, bx = x1, by = y1;

    if (steep) {
      [ax, ay] = [ay, ax];
      [bx, by] = [by, bx];
    }
    if (ax > bx) {
      [ax, bx] = [bx, ax];
      [ay, by] = [by, ay];
    }

    const dx = bx - ax;
    const dy = by - ay;
    const gradient = dx === 0 ? 1 : dy / dx;
    let step = 0;

    const put = (px, py, alpha) => {
      const gx = steep ? py : px;
      const gy = steep ? px : py;
      target.setPixel(gx, gy, alpha);

      if (trace && trace.length < 40 && alpha > 0.02) {
        step++;
        trace.push({
          step,
          calc: `steep=${steep}, grad=${gradient.toFixed(2)}, α=${alpha.toFixed(2)}`,
          x: gx,
          y: gy,
          alpha: Number(alpha.toFixed(2))
        });
      }
    };

    const xend1 = Math.round(ax);
    const yend1 = ay + gradient * (xend1 - ax);
    const xgap1 = rfpart(ax + 0.5);
    const xpxl1 = xend1;
    const ypxl1 = Math.floor(yend1);
    put(xpxl1, ypxl1, rfpart(yend1) * xgap1);
    put(xpxl1, ypxl1 + 1, fpart(yend1) * xgap1);

    let intery = yend1 + gradient;

    const xend2 = Math.round(bx);
    const yend2 = by + gradient * (xend2 - bx);
    const xgap2 = fpart(bx + 0.5);
    const xpxl2 = xend2;
    const ypxl2 = Math.floor(yend2);
    put(xpxl2, ypxl2, rfpart(yend2) * xgap2);
    put(xpxl2, ypxl2 + 1, fpart(yend2) * xgap2);

    for (let x = xpxl1 + 1; x < xpxl2; x++) {
      const floorY = Math.floor(intery);
      put(x, floorY, rfpart(intery));
      put(x, floorY + 1, fpart(intery));
      intery += gradient;
    }
  },

  // 6. Целочисленный алгоритм Кастла-Питвея для кривых/дуг
  castlePitewayCurve(x0, y0, x1, y1, sag, target, trace = null) {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const steps = Math.max(Math.abs(dx), Math.abs(dy), 1);

    const ux = dx / steps;
    const uy = dy / steps;
    const nx = -uy;
    const ny = ux;

    let err = 0;
    let offset = 0;
    let stepNum = 0;

    for (let t = 0; t <= steps; t++) {
      const parabolaWeight = (4 * t * (steps - t)) / (steps * steps);
      const desiredOffset = Math.round(sag * parabolaWeight);

      err += (desiredOffset - offset) * 2;
      if (err > 0) {
        offset += 1;
        err -= 2;
      } else if (err < 0) {
        offset -= 1;
        err += 2;
      }

      const px = Math.round(x0 + ux * t + nx * offset);
      const py = Math.round(y0 + uy * t + ny * offset);
      target.setPixel(px, py, 1.0);

      if (trace && trace.length < 40) {
        stepNum++;
        trace.push({
          step: stepNum,
          calc: `t=${t}/${steps}, offset=${offset}, err=${err} (sag=${sag})`,
          x: px,
          y: py,
          alpha: 1.0
        });
      }
    }
  }
};