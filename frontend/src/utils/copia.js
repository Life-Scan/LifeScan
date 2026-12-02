/** Cópia de texto para a área de transferência, com alternativa para navegadores antigos. */
export async function copiarTexto(texto) {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(texto)
    return
  }

  // A Clipboard API exige HTTPS (ou localhost); fora disso, o textarea temporário resolve.
  const area = document.createElement('textarea')
  area.value = texto
  area.setAttribute('readonly', '')
  area.style.position = 'fixed'
  area.style.opacity = '0'
  document.body.appendChild(area)
  area.select()
  const copiou = document.execCommand('copy')
  area.remove()
  if (!copiou) throw new Error('Não foi possível copiar o texto.')
}
