/** Where chapters stand in a row, in screens from the open one. `all`: chapters that follow each other; `open`: one of them, opened at its screen `at`; `long`: how many screens one takes. Null when that is not known yet. */
export function places(all: number[], open: number, at: number, long: (k: number) => number | undefined): (number | null)[] {
  return all.map((k) => {
    let x = -at
    for (let j = open; j < k; j++) x += long(j) ?? NaN
    for (let j = k; j < open; j++) x -= long(j) ?? NaN
    return Number.isNaN(x) ? null : x || 0
  })
}
