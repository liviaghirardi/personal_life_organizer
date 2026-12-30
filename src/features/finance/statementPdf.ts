import { type PdfText, readStatementPages, type StatementTable } from './statementTable'

const MAX_PDF_BYTES = 10 * 1024 * 1024

export const isPdf = (file: File) => file.type === 'application/pdf' || /\.pdf$/i.test(file.name)

/**
 * Lê o extrato em PDF aqui mesmo, no aparelho: o arquivo não vai para lugar
 * nenhum. O leitor de PDF só é baixado quando alguém escolhe um.
 */
export async function readStatementPdf(file: File): Promise<StatementTable> {
  if (file.size > MAX_PDF_BYTES)
    throw new Error('O arquivo passa de 10 MB. Exporte um período menor.')
  const [pdf, worker] = await Promise.all([
    import('pdfjs-dist/legacy/build/pdf.mjs'),
    import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'),
  ]).catch(() => {
    throw new Error('Não deu para abrir o leitor de PDF. Confira sua conexão e tente de novo.')
  })
  pdf.GlobalWorkerOptions.workerSrc = worker.default
  const task = pdf.getDocument({ data: new Uint8Array(await file.arrayBuffer()) })
  const pages: PdfText[][] = []
  try {
    const doc = await task.promise
    for (let n = 1; n <= doc.numPages; n++) {
      const { items } = await (await doc.getPage(n)).getTextContent()
      pages.push(
        items.flatMap((i) =>
          'str' in i ? [{ str: i.str, x: i.transform[4], y: i.transform[5] }] : [],
        ),
      )
    }
  } catch (err) {
    throw new Error(
      err instanceof Error && err.name === 'PasswordException'
        ? 'Este PDF tem senha. Salve uma cópia sem senha e tente de novo.'
        : 'Não deu para ler esse PDF.',
      { cause: err },
    )
  } finally {
    void task.destroy()
  }
  return readStatementPages(pages)
}
