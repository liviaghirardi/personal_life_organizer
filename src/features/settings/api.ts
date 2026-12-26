import type { Profile, ProfileChanges } from '../../lib/db'
import { MATERIALS_BUCKET } from '../../lib/db'
import { supabase } from '../../lib/supabase'
import { removeFiles } from '../studies/api'
import { photoPath } from './settings'

export async function fetchProfile(userId: string): Promise<Profile> {
  const { data, error } = await supabase.from('profiles').select('*').eq('id', userId).single()
  if (error) throw error
  return data
}

export async function updateProfile(userId: string, changes: ProfileChanges): Promise<void> {
  const { error } = await supabase.from('profiles').update(changes).eq('id', userId)
  if (error) throw error
}

/** Troca a foto (ou tira, com null); a antiga só é apagada depois que o perfil foi salvo. */
export async function saveProfilePhoto(profile: Profile, file: File | null): Promise<void> {
  const path = file && photoPath(profile.id, file.name, crypto.randomUUID())
  if (file && path) {
    const { error } = await supabase.storage
      .from(MATERIALS_BUCKET)
      .upload(path, file, { contentType: file.type || undefined, upsert: false })
    if (error) throw error
  }
  try {
    await updateProfile(profile.id, { avatar_path: path })
  } catch (error) {
    if (path) await removeFiles([path])
    throw error
  }
  if (profile.avatar_path) await removeFiles([profile.avatar_path])
}

export const PHOTO_URL_HOURS = 24

/** Link temporário da foto enviada. */
export async function fetchPhotoUrl(path: string): Promise<string> {
  const { data, error } = await supabase.storage
    .from(MATERIALS_BUCKET)
    .createSignedUrl(path, PHOTO_URL_HOURS * 3600)
  if (error) throw error
  return data.signedUrl
}
