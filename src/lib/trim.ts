/** A part of a page, in shares of its width and height. */
export type Area = { x: number; y: number; w: number; h: number }
export const WHOLE_PAGE: Area = { x: 0, y: 0, w: 1, h: 1 }

/** Where there is something on a picture of a page; null for an empty one. The colour of the paper is that of the corner. */
export function inkOf({ data, width, height }: Pick<ImageData, 'data' | 'width' | 'height'>): Area | null {
  let [x1, y1, x2, y2] = [width, height, -1, -1]
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const i = 4 * (y * width + x)
      if (Math.abs(data[i] - data[0]) + Math.abs(data[i + 1] - data[1]) + Math.abs(data[i + 2] - data[2]) < 60) continue
      x1 = Math.min(x1, x)
      x2 = Math.max(x2, x)
      y1 = Math.min(y1, y)
      y2 = Math.max(y2, y)
    }
  return x2 < 0 ? null : { x: x1 / width, y: y1 / height, w: (x2 + 1 - x1) / width, h: (y2 + 1 - y1) / height }
}

/** What to show of every page, so that none of these is cut, with a little paper around it. */
export function around(inks: (Area | null)[], air = 0.04): Area {
  const all = inks.filter((a) => a !== null)
  if (!all.length) return WHOLE_PAGE
  const x = Math.max(0, Math.min(...all.map((a) => a.x)) - air)
  const y = Math.max(0, Math.min(...all.map((a) => a.y)) - air)
  return { x, y, w: Math.min(1, Math.max(...all.map((a) => a.x + a.w)) + air) - x, h: Math.min(1, Math.max(...all.map((a) => a.y + a.h)) + air) - y }
}

/** Is all of `a` inside `b`? */
export const inside = (a: Area | null, b: Area) => !a || (a.x >= b.x && a.y >= b.y && a.x + a.w <= b.x + b.w + 1e-6 && a.y + a.h <= b.y + b.h + 1e-6)
