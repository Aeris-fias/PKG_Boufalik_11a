/**
 * Модуль GridPainter:
 * Отвечает исключительно за визуализацию VirtualGrid в виде дискретной сетки,
 * координатных осей, подписей и увеличенных пикселей.
 */
export class GridPainter {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
  }

  render(grid, options) {
    const { scale, showGrid, showOverlay, highlightOverlay } = options;
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    const originX = Math.floor(w / 2);
    const originY = Math.floor(h / 2);

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "#070b14";
    ctx.fillRect(0, 0, w, h);

    const minCol = Math.floor(-originX / scale) - 1;
    const maxCol = Math.ceil((w - originX) / scale) + 1;
    const minRow = Math.floor(-(h - originY) / scale) - 1;
    const maxRow = Math.ceil(originY / scale) + 1;

    // 1. Закраска клеток на основе VirtualGrid
    for (let gx = minCol; gx <= maxCol; gx++) {
      for (let gy = minRow; gy <= maxRow; gy++) {
        const intensity = grid.getPixel(gx, gy);
        if (intensity > 0) {
          const px = originX + gx * scale - scale / 2;
          const py = originY - gy * scale - scale / 2;
          ctx.fillStyle = `rgba(56, 189, 248, ${intensity})`;
          ctx.fillRect(px, py, scale, scale);
        }
      }
    }

    // 2. Сетка, оси координат и подписи
    if (showGrid) {
      ctx.strokeStyle = "rgba(148, 163, 184, 0.14)";
      ctx.lineWidth = 1;
      for (let gx = minCol; gx <= maxCol; gx++) {
        const sx = originX + gx * scale - scale / 2;
        ctx.beginPath();
        ctx.moveTo(sx, 0);
        ctx.lineTo(sx, h);
        ctx.stroke();
      }
      for (let gy = minRow; gy <= maxRow; gy++) {
        const sy = originY - gy * scale - scale / 2;
        ctx.beginPath();
        ctx.moveTo(0, sy);
        ctx.lineTo(w, sy);
        ctx.stroke();
      }

      // Оси X и Y
      ctx.strokeStyle = "rgba(248, 250, 252, 0.45)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0, originY);
      ctx.lineTo(w, originY);
      ctx.moveTo(originX, 0);
      ctx.lineTo(originX, h);
      ctx.stroke();

      // Подписи координат
      if (scale >= 14) {
        ctx.fillStyle = "#94a3b8";
        ctx.font = "11px monospace";
        const stepLabel = scale < 20 ? 5 : scale < 28 ? 2 : 1;

        for (let gx = minCol; gx <= maxCol; gx++) {
          if (gx !== 0 && gx % stepLabel === 0) {
            const sx = originX + gx * scale;
            ctx.fillText(String(gx), sx - 4, originY + 14);
          }
        }
        for (let gy = minRow; gy <= maxRow; gy++) {
          if (gy !== 0 && gy % stepLabel === 0) {
            const sy = originY - gy * scale;
            ctx.fillText(String(gy), originX + 6, sy + 4);
          }
        }
        ctx.fillStyle = "#e2e8f0";
        ctx.fillText("X", w - 18, originY - 8);
        ctx.fillText("Y", originX + 8, 16);
      }
    }

    if (showOverlay && highlightOverlay) {
      ctx.save();
      ctx.strokeStyle = "rgba(244, 114, 182, 0.85)";
      ctx.lineWidth = 1.5;
      ctx.setLineDash([5, 4]);

      if (highlightOverlay.type === "line") {
        ctx.beginPath();
        ctx.moveTo(originX + highlightOverlay.x0 * scale, originY - highlightOverlay.y0 * scale);
        ctx.lineTo(originX + highlightOverlay.x1 * scale, originY - highlightOverlay.y1 * scale);
        ctx.stroke();
      } else if (highlightOverlay.type === "circle") {
        ctx.beginPath();
        ctx.arc(
          originX + highlightOverlay.cx * scale,
          originY - highlightOverlay.cy * scale,
          highlightOverlay.r * scale,
          0,
          Math.PI * 2
        );
        ctx.stroke();
      }
      ctx.restore();
    }
  }
}