/** Baixa um arquivo montado no próprio aparelho. */
export function downloadFile(name: string, content: BlobPart, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  // Espera o navegador começar a baixar antes de soltar o arquivo.
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
