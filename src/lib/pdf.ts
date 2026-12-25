import worker from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'

/** The PDF library, loaded when it is needed. Browser only. */
export async function loadPdf() {
  /* Safari before 17.4 lacks this and its worker would too, so there the pages are made without a worker */
  if (!Promise.withResolvers) {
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
