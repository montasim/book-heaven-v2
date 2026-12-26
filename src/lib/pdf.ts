import worker from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'

/** remembered, because the first try fills the gap that shows it */
let noWorker = false
let ready: ReturnType<typeof load> | undefined
/** The PDF library, loaded when it is needed. Browser only. Everyone waits for the same one. */
export const loadPdf = () =>
  (ready ??= load().catch((e) => {
    ready = undefined
    throw e
  }))

async function load() {
  /* Safari before 17.4 lacks this and its worker would too, so there the pages are made without a worker */
  if (!Promise.withResolvers || noWorker) {
    noWorker = true
    Promise.withResolvers = <T>() => {
      let resolve!: PromiseWithResolvers<T>['resolve'], reject!: PromiseWithResolvers<T>['reject']
      const promise = new Promise<T>((ok, no) => ([resolve, reject] = [ok, no]))
      return { promise, resolve, reject }
    }
    Object.assign(globalThis, { pdfjsWorker: await import(/* @vite-ignore */ worker) })
  }
  const pdf = await import('pdfjs-dist/legacy/build/pdf.mjs')
  pdf.GlobalWorkerOptions.workerSrc = worker
  return pdf
}

/** Everything a PDF needs but the book itself, all at once: one after another each would wait for the one before. */
export const warmPdf = () => Promise.all([import('#/components/reader-pdf.tsx'), loadPdf(), fetch(worker)]).catch(() => {})
