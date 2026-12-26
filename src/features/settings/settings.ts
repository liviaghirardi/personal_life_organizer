import { safeFileName } from '../studies/materials'

const MAX_PHOTO_BYTES = 5 * 1024 * 1024
/** Formatos que todo navegador mostra (HEIC do iPhone, por exemplo, não). */
export const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif']

/** Caminho no bucket `materials`: "<user_id>/perfil/<id>-<nome>". */
export function photoPath(userId: string, name: string, id: string): string {
  return `${userId}/perfil/${id}-${safeFileName(name)}`
}

/** Motivo para recusar a foto; null se estiver tudo certo. */
export function photoProblem(file: File): string | null {
  if (!PHOTO_TYPES.includes(file.type)) return 'Envie a foto em JPG, PNG, WebP ou GIF.'
  if (file.size === 0) return 'Esse arquivo está vazio.'
  if (file.size > MAX_PHOTO_BYTES) return 'Escolha uma foto de até 5 MB.'
  return null
}
