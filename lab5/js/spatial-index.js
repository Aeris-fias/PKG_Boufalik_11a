/**
 * Уровень 3: Быстрый AABB-префильтр на битовых масках и пространственный индекс Quadtree
 * для работы с 500 000+ динамическими отрезками за O(log N) + бенчмарки.
 */
window.SpatialIndex = (() => {
  // Битовые маски AABB относительно отсекающего окна
  const MASK_LEFT = 1;   // maxX < xmin
  const MASK_RIGHT = 2;  // minX > xmax
  const MASK_BOTTOM = 4; // maxY < ymin
  const MASK_TOP = 8;    // minY > ymax

  function computeAabbMask(minX, minY, maxX, maxY, rect) {
    let mask = 0;
    if (maxX < rect.xmin) mask |= MASK_LEFT;
    if (minX > rect.xmax) mask |= MASK_RIGHT;
    if (maxY < rect.ymin) mask |= MASK_BOTTOM;
    if (minY > rect.ymax) mask |= MASK_TOP;
    return mask;
  }

  /**
   * Быстрая проверка пересечения AABB отрезка и окна через битовые маски.
   * Возвращает true, если AABB отрезка пересекает или касается окна.
   */
  function aabbIntersectsRectBitmask(minX, minY, maxX, maxY, rect) {
    return computeAabbMask(minX, minY, maxX, maxY, rect) === 0;
  }

  class Quadtree {
    constructor(bounds, maxDepth = 8, capacity = 32, depth = 0) {
      this.bounds = bounds; // { xmin, ymin, xmax, ymax }
      this.maxDepth = maxDepth;
      this.capacity = capacity;
      this.depth = depth;
      this.items = []; // { id, x1, y1, x2, y2, minX, minY, maxX, maxY }
      this.children = null;
      this.nodeCount = 1;
    }

    subdivide() {
      const { xmin, ymin, xmax, ymax } = this.bounds;
      const mx = (xmin + xmax) * 0.5;
      const my = (ymin + ymax) * 0.5;
      const nextDepth = this.depth + 1;

      this.children = [
        new Quadtree({ xmin: mx, ymin: my, xmax, ymax }, this.maxDepth, this.capacity, nextDepth), // NE
        new Quadtree({ xmin, ymin: my, xmax: mx, ymax }, this.maxDepth, this.capacity, nextDepth), // NW
        new Quadtree({ xmin, ymin, xmax: mx, ymax: my }, this.maxDepth, this.capacity, nextDepth), // SW
        new Quadtree({ xmin: mx, ymin, xmax, ymax: my }, this.maxDepth, this.capacity, nextDepth), // SE
      ];
    }

    containsBounds(childBounds, item) {
      return (
        item.minX >= childBounds.xmin &&
        item.maxX <= childBounds.xmax &&
        item.minY >= childBounds.ymin &&
        item.maxY <= childBounds.ymax
      );
    }

    insert(item) {
      if (this.children) {
        for (let i = 0; i < 4; i++) {
          if (this.containsBounds(this.children[i].bounds, item)) {
            this.children[i].insert(item);
            return;
          }
        }
      }

      this.items.push(item);

      if (!this.children && this.items.length > this.capacity && this.depth < this.maxDepth) {
        this.subdivide();
        const remaining = [];
        for (const existing of this.items) {
          let placed = false;
          for (let i = 0; i < 4; i++) {
            if (this.containsBounds(this.children[i].bounds, existing)) {
              this.children[i].insert(existing);
              placed = true;
              break;
            }
          }
          if (!placed) remaining.push(existing);
        }
        this.items = remaining;
      }
    }

    query(rect, out = [], stats = { visitedNodes: 0, candidates: 0 }) {
      stats.visitedNodes += 1;
      if (!aabbIntersectsRectBitmask(this.bounds.xmin, this.bounds.ymin, this.bounds.xmax, this.bounds.ymax, rect)) {
        return out;
      }

      for (let i = 0; i < this.items.length; i++) {
        const it = this.items[i];
        stats.candidates += 1;
        if (aabbIntersectsRectBitmask(it.minX, it.minY, it.maxX, it.maxY, rect)) {
          out.push(it);
        }
      }

      if (this.children) {
        for (let i = 0; i < 4; i++) {
          this.children[i].query(rect, out, stats);
        }
      }
      return out;
    }

    collectBoxes(boxes = []) {
      boxes.push(this.bounds);
      if (this.children) {
        for (let i = 0; i < 4; i++) {
          this.children[i].collectBoxes(boxes);
        }
      }
      return boxes;
    }
  }

  function buildSegmentItems(count, worldSpan = 500) {
    const items = new Array(count);
    // Создаём кластеры высокой плотности + равномерный шум
    const clusters = [
      { cx: 0, cy: 0, spread: 45 },
      { cx: 140, cy: 90, spread: 55 },
      { cx: -150, cy: -80, spread: 60 },
      { cx: -110, cy: 130, spread: 40 },
    ];

    for (let i = 0; i < count; i++) {
      let x1, y1, len, angle;
      if (i % 2 === 0) {
        const cl = clusters[i % clusters.length];
        x1 = cl.cx + (Math.random() - 0.5) * 2 * cl.spread;
        y1 = cl.cy + (Math.random() - 0.5) * 2 * cl.spread;
        len = 2 + Math.random() * 18;
      } else {
        x1 = (Math.random() - 0.5) * worldSpan;
        y1 = (Math.random() - 0.5) * worldSpan;
        len = 4 + Math.random() * 28;
      }
      angle = Math.random() * Math.PI * 2;
      const x2 = x1 + Math.cos(angle) * len;
      const y2 = y1 + Math.sin(angle) * len;

      items[i] = {
        id: i,
        x1,
        y1,
        x2,
        y2,
        minX: Math.min(x1, x2),
        minY: Math.min(y1, y2),
        maxX: Math.max(x1, x2),
        maxY: Math.max(y1, y2),
      };
    }
    return items;
  }

  function buildQuadtree(items, maxDepth = 8, worldSpan = 500) {
    const half = worldSpan * 0.6;
    const qt = new Quadtree({ xmin: -half, ymin: -half, xmax: half, ymax: half }, maxDepth, 32, 0);
    for (let i = 0; i < items.length; i++) {
      qt.insert(items[i]);
    }
    return qt;
  }

  /**
   * Сбор аналитики по зависимости времени отсечения от глубины Quadtree и плотности N.
   */
  function runBenchmarkSuite(clipRect) {
    const depths = [3, 5, 7, 9, 11];
    const baseItems = buildSegmentItems(250000, 500);

    const depthSeries = depths.map((d) => {
      const qt = buildQuadtree(baseItems, d, 500);
      const t0 = performance.now();
      for (let r = 0; r < 25; r++) {
        const cand = [];
        qt.query(clipRect, cand);
        for (let i = 0; i < cand.length; i++) {
          window.GeometryClipping.clipLiangBarsky(cand[i], clipRect);
        }
      }
      const avgMs = (performance.now() - t0) / 25;
      return { label: `D=${d}`, value: avgMs };
    });

    const sizes = [50000, 150000, 300000, 500000];
    const densitySeries = sizes.map((n) => {
      const items = buildSegmentItems(n, 500);
      const qt = buildQuadtree(items, 8, 500);
      const t0 = performance.now();
      for (let r = 0; r < 25; r++) {
        const cand = [];
        qt.query(clipRect, cand);
        for (let i = 0; i < cand.length; i++) {
          window.GeometryClipping.clipLiangBarsky(cand[i], clipRect);
        }
      }
      const avgMs = (performance.now() - t0) / 25;
      return { label: `${Math.round(n / 1000)}k`, value: avgMs };
    });

    return { depthSeries, densitySeries };
  }

  return {
    aabbIntersectsRectBitmask,
    Quadtree,
    buildSegmentItems,
    buildQuadtree,
    runBenchmarkSuite,
  };
})();