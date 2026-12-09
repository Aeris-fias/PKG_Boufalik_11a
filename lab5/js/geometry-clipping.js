/**
 * Уровень 1-2: Геометрические примитивы, epsilon-сравнения (1e-7),
 * алгоритмы отсечения отрезков (Сазерленд-Коэн, Лианг-Барски, выпуклый многоугольник)
 * и алгоритм отсечения многоугольников Уайлера-Атертона (вогнутость, дыры, распад).
 */
window.GeometryClipping = (() => {
  const EPS = 1e-7;

  // Коды областей для Сазерленда-Коэна
  const INSIDE = 0; // 0000
  const LEFT = 1;   // 0001
  const RIGHT = 2;  // 0010
  const BOTTOM = 4; // 0100
  const TOP = 8;    // 1000

  function approxEq(a, b, eps = EPS) {
    return Math.abs(a - b) <= eps;
  }

  function approxZero(v, eps = EPS) {
    return Math.abs(v) <= eps;
  }

  function normalizeRect(rect) {
    const xmin = Math.min(rect.xmin, rect.xmax);
    const xmax = Math.max(rect.xmin, rect.xmax);
    const ymin = Math.min(rect.ymin, rect.ymax);
    const ymax = Math.max(rect.ymin, rect.ymax);
    return { xmin, ymin, xmax, ymax };
  }

  function computeOutCode(x, y, r) {
    let code = INSIDE;
    if (x < r.xmin - EPS) code |= LEFT;
    else if (x > r.xmax + EPS) code |= RIGHT;

    if (y < r.ymin - EPS) code |= BOTTOM;
    else if (y > r.ymax + EPS) code |= TOP;
    return code;
  }

  /**
   * Алгоритм Сазерленда-Коэна с учётом epsilon и подсчётом арифметических операций
   * (умножения + деления).
   */
  function clipCohenSutherland(seg, rawRect) {
    const r = normalizeRect(rawRect);
    let ops = 0;
    let x0 = seg.x1;
    let y0 = seg.y1;
    let x1 = seg.x2;
    let y1 = seg.y2;

    const dx0 = x1 - x0;
    const dy0 = y1 - y0;
    // Вырожденный случай: отрезок нулевой длины (точка)
    if (approxZero(dx0) && approxZero(dy0)) {
      const inside =
        x0 >= r.xmin - EPS &&
        x0 <= r.xmax + EPS &&
        y0 >= r.ymin - EPS &&
        y0 <= r.ymax + EPS;
      return {
        visible: inside,
        segment: inside ? { x1: x0, y1: y0, x2: x0, y2: y0, isPoint: true } : null,
        ops,
      };
    }

    let outcode0 = computeOutCode(x0, y0, r);
    let outcode1 = computeOutCode(x1, y1, r);

    let guard = 0;
    while (guard++ < 32) {
      if ((outcode0 | outcode1) === 0) {
        return {
          visible: true,
          segment: { x1: x0, y1: y0, x2: x1, y2: y1, isPoint: false },
          ops,
        };
      }
      if ((outcode0 & outcode1) !== 0) {
        return { visible: false, segment: null, ops };
      }

      const outcodeOut = outcode0 !== 0 ? outcode0 : outcode1;
      let x = 0;
      let y = 0;
      const dx = x1 - x0;
      const dy = y1 - y0;

      if (outcodeOut & TOP) {
        if (approxZero(dy)) return { visible: false, segment: null, ops };
        // x = x0 + dx * (r.ymax - y0) / dy -> 1 mul + 1 div
        x = x0 + (dx * (r.ymax - y0)) / dy;
        y = r.ymax;
        ops += 2;
      } else if (outcodeOut & BOTTOM) {
        if (approxZero(dy)) return { visible: false, segment: null, ops };
        x = x0 + (dx * (r.ymin - y0)) / dy;
        y = r.ymin;
        ops += 2;
      } else if (outcodeOut & RIGHT) {
        if (approxZero(dx)) return { visible: false, segment: null, ops };
        // y = y0 + dy * (r.xmax - x0) / dx -> 1 mul + 1 div
        y = y0 + (dy * (r.xmax - x0)) / dx;
        x = r.xmax;
        ops += 2;
      } else if (outcodeOut & LEFT) {
        if (approxZero(dx)) return { visible: false, segment: null, ops };
        y = y0 + (dy * (r.xmin - x0)) / dx;
        x = r.xmin;
        ops += 2;
      }

      if (outcodeOut === outcode0) {
        x0 = x;
        y0 = y;
        outcode0 = computeOutCode(x0, y0, r);
      } else {
        x1 = x;
        y1 = y;
        outcode1 = computeOutCode(x1, y1, r);
      }
    }

    return { visible: false, segment: null, ops };
  }

  /**
   * Алгоритм Лианга-Барски с epsilon-устойчивостью и подсчётом умножений/делений.
   */
  function clipLiangBarsky(seg, rawRect) {
    const r = normalizeRect(rawRect);
    let ops = 0;

    const dx = seg.x2 - seg.x1;
    const dy = seg.y2 - seg.y1;

    if (approxZero(dx) && approxZero(dy)) {
      const inside =
        seg.x1 >= r.xmin - EPS &&
        seg.x1 <= r.xmax + EPS &&
        seg.y1 >= r.ymin - EPS &&
        seg.y1 <= r.ymax + EPS;
      return {
        visible: inside,
        segment: inside
          ? { x1: seg.x1, y1: seg.y1, x2: seg.x1, y2: seg.y1, isPoint: true }
          : null,
        ops,
      };
    }

    const p = [-dx, dx, -dy, dy];
    const q = [
      seg.x1 - r.xmin,
      r.xmax - seg.x1,
      seg.y1 - r.ymin,
      r.ymax - seg.y1,
    ];

    let u1 = 0;
    let u2 = 1;

    for (let i = 0; i < 4; i++) {
      if (approxZero(p[i])) {
        if (q[i] < -EPS) {
          return { visible: false, segment: null, ops };
        }
      } else {
        const t = q[i] / p[i];
        ops += 1; // деление
        if (p[i] < 0) {
          if (t > u2 + EPS) return { visible: false, segment: null, ops };
          if (t > u1) u1 = t;
        } else {
          if (t < u1 - EPS) return { visible: false, segment: null, ops };
          if (t < u2) u2 = t;
        }
      }
    }

    if (u1 > u2 + EPS) {
      return { visible: false, segment: null, ops };
    }

    u1 = Math.max(0, Math.min(1, u1));
    u2 = Math.max(0, Math.min(1, u2));

    const cx1 = seg.x1 + u1 * dx;
    const cy1 = seg.y1 + u1 * dy;
    const cx2 = seg.x1 + u2 * dx;
    const cy2 = seg.y1 + u2 * dy;
    ops += 4; // 4 умножения для восстановления координат

    return {
      visible: true,
      segment: { x1: cx1, y1: cy1, x2: cx2, y2: cy2, isPoint: approxEq(cx1, cx2) && approxEq(cy1, cy2) },
      ops,
    };
  }

  function signedArea(poly) {
    let area2 = 0;
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % poly.length];
      area2 += a.x * b.y - b.x * a.y;
    }
    return area2 * 0.5;
  }

  function ensureCCW(poly) {
    return signedArea(poly) < 0 ? [...poly].reverse() : [...poly];
  }

  function ensureCW(poly) {
    return signedArea(poly) > 0 ? [...poly].reverse() : [...poly];
  }

  function isConvexCCW(poly) {
    const n = poly.length;
    if (n < 3) return false;
    for (let i = 0; i < n; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % n];
      const c = poly[(i + 2) % n];
      const cross = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
      if (cross < -EPS) return false;
    }
    return true;
  }

  /**
   * Отсечение отрезка произвольным выпуклым многоугольником (в духе Сайруса-Бека / параметрического метода).
   */
  function clipSegmentConvexPolygon(seg, rawConvexPoly) {
    const poly = ensureCCW(rawConvexPoly);
    const dx = seg.x2 - seg.x1;
    const dy = seg.y2 - seg.y1;

    if (approxZero(dx) && approxZero(dy)) {
      const inside = pointInPolygon({ x: seg.x1, y: seg.y1 }, poly);
      return inside
        ? { x1: seg.x1, y1: seg.y1, x2: seg.x1, y2: seg.y1, isPoint: true }
        : null;
    }

    let t0 = 0;
    let t1 = 1;

    for (let i = 0; i < poly.length; i++) {
      const p1 = poly[i];
      const p2 = poly[(i + 1) % poly.length];
      const ex = p2.x - p1.x;
      const ey = p2.y - p1.y;
      // Внутренняя нормаль для CCW многоугольника: (-ey, ex)
      const nx = -ey;
      const ny = ex;

      const denom = nx * dx + ny * dy;
      const num = nx * (seg.x1 - p1.x) + ny * (seg.y1 - p1.y);

      if (approxZero(denom)) {
        // Отрезок параллелен ребру; если снаружи — отбрасываем
        if (num < -EPS) return null;
      } else {
        const t = -num / denom;
        if (denom < 0) {
          // Вход через границу
          if (t > t1 + EPS) return null;
          if (t > t0) t0 = t;
        } else {
          // Выход через границу
          if (t < t0 - EPS) return null;
          if (t < t1) t1 = t;
        }
      }
    }

    if (t0 > t1 + EPS) return null;
    t0 = Math.max(0, Math.min(1, t0));
    t1 = Math.max(0, Math.min(1, t1));

    const x1 = seg.x1 + t0 * dx;
    const y1 = seg.y1 + t0 * dy;
    const x2 = seg.x1 + t1 * dx;
    const y2 = seg.y1 + t1 * dy;

    return {
      x1,
      y1,
      x2,
      y2,
      isPoint: approxEq(x1, x2) && approxEq(y1, y2),
    };
  }

  function pointInPolygon(pt, poly) {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const xi = poly[i].x, yi = poly[i].y;
      const xj = poly[j].x, yj = poly[j].y;

      // Проверка попадания на ребро с epsilon
      const dx = xj - xi;
      const dy = yj - yi;
      const len2 = dx * dx + dy * dy;
      if (!approxZero(len2)) {
        const proj = ((pt.x - xi) * dx + (pt.y - yi) * dy) / len2;
        if (proj >= -EPS && proj <= 1 + EPS) {
          const clamped = Math.max(0, Math.min(1, proj));
          const px = xi + clamped * dx;
          const py = yi + clamped * dy;
          if (Math.hypot(pt.x - px, pt.y - py) <= EPS) {
            return true;
          }
        }
      }

      const intersect =
        yi > pt.y !== yj > pt.y &&
        pt.x < ((xj - xi) * (pt.y - yi)) / (yj - yi + 1e-30) + xi;
      if (intersect) inside = !inside;
    }
    return inside;
  }

  function segmentIntersection(a1, a2, b1, b2) {
    const r = { x: a2.x - a1.x, y: a2.y - a1.y };
    const s = { x: b2.x - b1.x, y: b2.y - b1.y };
    const rxs = r.x * s.y - r.y * s.x;
    const qpx = b1.x - a1.x;
    const qpy = b1.y - a1.y;
    const qpxr = qpx * r.y - qpy * r.x;

    if (approxZero(rxs)) {
      return null;
    }

    const t = (qpx * s.y - qpy * s.x) / rxs;
    const u = qpxr / rxs;

    if (t >= -EPS && t <= 1 + EPS && u >= -EPS && u <= 1 + EPS) {
      return {
        x: a1.x + Math.max(0, Math.min(1, t)) * r.x,
        y: a1.y + Math.max(0, Math.min(1, t)) * r.y,
        t: Math.max(0, Math.min(1, t)),
        u: Math.max(0, Math.min(1, u)),
      };
    }
    return null;
  }

  function buildAugmentedLoop(poly, clipPoly, isClipLoop) {
    const loop = [];
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % poly.length];
      const startNode = {
        x: a.x,
        y: a.y,
        isIntersection: false,
        entry: false,
        visited: false,
        neighbor: null,
        alpha: 0,
      };
      loop.push(startNode);

      const hits = [];
      for (let j = 0; j < clipPoly.length; j++) {
        const c1 = clipPoly[j];
        const c2 = clipPoly[(j + 1) % clipPoly.length];
        const inter = segmentIntersection(a, b, c1, c2);
        if (inter && inter.t > EPS && inter.t < 1 - EPS) {
          hits.push(inter);
        }
      }
      hits.sort((m, n) => m.t - n.t);

      for (const h of hits) {
        if (loop.some((node) => Math.hypot(node.x - h.x, node.y - h.y) <= EPS * 5)) {
          continue;
        }
        const midBefore = {
          x: a.x + (b.x - a.x) * Math.max(0, h.t - 1e-4),
          y: a.y + (b.y - a.y) * Math.max(0, h.t - 1e-4),
        };
        const midAfter = {
          x: a.x + (b.x - a.x) * Math.min(1, h.t + 1e-4),
          y: a.y + (b.y - a.y) * Math.min(1, h.t + 1e-4),
        };
        const insideBefore = pointInPolygon(midBefore, clipPoly);
        const insideAfter = pointInPolygon(midAfter, clipPoly);

        loop.push({
          x: h.x,
          y: h.y,
          isIntersection: true,
          entry: !insideBefore && insideAfter,
          exit: insideBefore && !insideAfter,
          isClipLoop,
          visited: false,
          neighbor: null,
        });
      }
    }
    return loop;
  }

  function linkNeighbors(subjLoop, clipLoop) {
    for (const sNode of subjLoop) {
      if (!sNode.isIntersection) continue;
      let best = null;
      let bestDist = Infinity;
      for (const cNode of clipLoop) {
        if (!cNode.isIntersection) continue;
        const d = Math.hypot(sNode.x - cNode.x, sNode.y - cNode.y);
        if (d < bestDist) {
          bestDist = d;
          best = cNode;
        }
      }
      if (best && bestDist <= EPS * 20) {
        sNode.neighbor = best;
        best.neighbor = sNode;
      }
    }
  }

  /**
   * Алгоритм отсечения многоугольников Уайлера-Атертона:
   * поддерживает вогнутые многоугольники, распад на несколько частей и внутренние "дыры".
   */
  function clipWeilerAtherton(rawSubject, rawClipper) {
    const subject = ensureCCW(rawSubject);
    const clipper = ensureCCW(rawClipper);

    const subjLoop = buildAugmentedLoop(subject, clipper, false);
    const clipLoop = buildAugmentedLoop(clipper, subject, true);
    linkNeighbors(subjLoop, clipLoop);

    const hasIntersections = subjLoop.some((n) => n.isIntersection && n.neighbor);
    if (!hasIntersections) {
      const subjInsideClip = pointInPolygon(subject[0], clipper);
      if (subjInsideClip) {
        return {
          outerPolygons: [subject],
          holes: [],
          splitCount: 1,
          holeCount: 0,
        };
      }
      const clipInsideSubj = pointInPolygon(clipper[0], subject);
      if (clipInsideSubj) {
        return {
          outerPolygons: [clipper],
          holes: [],
          splitCount: 1,
          holeCount: 0,
        };
      }
      return { outerPolygons: [], holes: [], splitCount: 0, holeCount: 0 };
    }

    const tracedLoops = [];
    for (let i = 0; i < subjLoop.length; i++) {
      const start = subjLoop[i];
      if (!start.isIntersection || !start.neighbor || start.visited) continue;
      if (!start.entry) continue;

      const ring = [];
      let current = start;
      let onSubject = true;
      let guard = 0;

      while (guard++ < 500) {
        if (current.visited && ring.length > 0) break;
        current.visited = true;
        if (current.neighbor) current.neighbor.visited = true;
        ring.push({ x: current.x, y: current.y });

        const activeLoop = onSubject ? subjLoop : clipLoop;
        const idx = activeLoop.indexOf(current);
        let next = activeLoop[(idx + 1) % activeLoop.length];

        if (next.isIntersection && next.neighbor) {
          // Переключаемся на другой контур при входе/выходе
          next = next.neighbor;
          onSubject = !onSubject;
        }

        current = next;
        if (Math.hypot(current.x - start.x, current.y - start.y) <= EPS * 10 && ring.length >= 3) {
          break;
        }
      }

      if (ring.length >= 3 && Math.abs(signedArea(ring)) > EPS) {
        tracedLoops.push(ring);
      }
    }

    // Классифицируем контуры: положительная площадь -> внешние части (CCW),
    // отрицательная / вложенная в другой контур -> дыра (CW).
    const outerPolygons = [];
    const holes = [];

    for (const loop of tracedLoops) {
      const area = signedArea(loop);
      const isHoleByWinding = area < 0;
      const isContainedInAnother = tracedLoops.some(
        (other) => other !== loop && Math.abs(signedArea(other)) > Math.abs(area) && pointInPolygon(loop[0], other)
      );

      if (isHoleByWinding || isContainedInAnother) {
        holes.push(ensureCW(loop));
      } else {
        outerPolygons.push(ensureCCW(loop));
      }
    }

    return {
      outerPolygons,
      holes,
      splitCount: outerPolygons.length,
      holeCount: holes.length,
    };
  }

  return {
    EPS,
    approxEq,
    approxZero,
    normalizeRect,
    clipCohenSutherland,
    clipLiangBarsky,
    clipSegmentConvexPolygon,
    clipWeilerAtherton,
    isConvexCCW,
    signedArea,
  };
})();