type Box = { left: number; top: number; bottom: number; width: number }

/** Where a book on the shelf shows its cover: over its own back, a little larger, on the same board and never over the edge. */
export function facing(at: Box, screen: { w: number }, grow = 1.05, edge = 12): Box {
  const h = (at.bottom - at.top) * grow
  const width = (h * 2) / 3
  return { left: Math.max(edge, Math.min(at.left + at.width / 2 - width / 2, screen.w - edge - width)), top: at.bottom - h, bottom: at.bottom, width }
}

/** Where a card of this size goes: centred above the thing, or below it when there is no room, and never over the edge. `tail` is where its point is. */
export function beside(at: Box, size: { w: number; h: number }, screen: { w: number }, gap = 12, edge = 12) {
  const middle = at.left + at.width / 2
  const left = Math.max(edge, Math.min(middle - size.w / 2, screen.w - edge - size.w))
  const below = at.top - gap - size.h < edge
  return { left, top: below ? at.bottom + gap : at.top - gap - size.h, below, tail: Math.max(18, Math.min(middle - left, size.w - 18)) }
}
