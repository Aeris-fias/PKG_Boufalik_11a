/**
 * Модуль VirtualGrid:
 * Двумерный виртуальный растр, хранящий интенсивность/прозрачность пикселей
 * в изолированном массиве без привязки к Canvas API.
 */
export class VirtualGrid {
  constructor(minX, maxX, minY, maxY) {
    this.minX = minX;
    this.maxX = maxX;
    this.minY = minY;
    this.maxY = maxY;
    this.width = maxX - minX + 1;
    this.height = maxY - minY + 1;
    this.buffer = new Float32Array(this.width * this.height);
    this.activeCount = 0;
  }

  clear() {
    this.buffer.fill(0);
    this.activeCount = 0;
  }

  setPixel(x, y, intensity = 1.0) {
    if (x < this.minX || x > this.maxX || y < this.minY || y > this.maxY) return;
    const ix = x - this.minX;
    const iy = y - this.minY;
    const idx = iy * this.width + ix;
    const clamped = Math.max(0, Math.min(1, intensity));

    if (this.buffer[idx] === 0 && clamped > 0) {
      this.activeCount++;
    }
    if (clamped > this.buffer[idx]) {
      this.buffer[idx] = clamped;
    }
  }

  getPixel(x, y) {
    if (x < this.minX || x > this.maxX || y < this.minY || y > this.maxY) return 0;
    return this.buffer[(y - this.minY) * this.width + (x - this.minX)];
  }
}