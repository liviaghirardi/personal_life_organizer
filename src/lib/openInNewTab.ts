/**
 * Abre em outra aba um endereço que ainda precisa ser buscado (ex.: link
 * temporário de um arquivo). A aba abre já no clique, para o navegador não
 * bloquear; o endereço vem depois. Se a busca falhar, fecha a aba e repassa o erro.
 */
export async function openInNewTab(getUrl: () => Promise<string>): Promise<void> {
  const win = window.open('', '_blank')
  try {
    const url = await getUrl()
    if (win) {
      win.opener = null
      win.location.href = url
    } else {
      window.open(url, '_blank', 'noopener')
    }
  } catch (error) {
    win?.close()
    throw error
  }
}
