import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { firstName, useAuth } from '../../lib/auth'
import type { Profile, ProfileChanges } from '../../lib/db'
import * as api from './api'

export const profileKeys = {
  all: ['profile'] as const,
  me: (userId: string) => ['profile', userId] as const,
  photo: (path: string) => ['profile-photo', path] as const,
}

export function useProfile() {
  const { user } = useAuth()
  const id = user?.id ?? ''
  return useQuery({
    queryKey: profileKeys.me(id),
    queryFn: () => api.fetchProfile(id),
    enabled: Boolean(id),
  })
}

/** Nome das saudações e foto: os do perfil ou, sem eles, os da conta Google. */
export function useMe(): { name: string | null; photo: string | null } {
  const { user } = useAuth()
  const profile = useProfile().data
  const path = profile?.avatar_path ?? ''
  const uploaded = useQuery({
    queryKey: profileKeys.photo(path),
    queryFn: () => api.fetchPhotoUrl(path),
    enabled: Boolean(path),
    // Pede outro link antes de o atual vencer.
    staleTime: (api.PHOTO_URL_HOURS / 2) * 3_600_000,
  })
  return {
    name: profile?.display_name?.trim() || firstName(user),
    photo: path ? (uploaded.data ?? null) : (user?.user_metadata?.avatar_url ?? null),
  }
}

/** Muda o perfil na hora e desfaz se não der para salvar. */
export function useUpdateProfile() {
  const { user } = useAuth()
  const id = user?.id ?? ''
  const qc = useQueryClient()
  const key = profileKeys.me(id)
  return useMutation({
    mutationFn: (changes: ProfileChanges) => api.updateProfile(id, changes),
    onMutate: async (changes) => {
      await qc.cancelQueries({ queryKey: key })
      const before = qc.getQueryData<Profile>(key)
      if (before) qc.setQueryData<Profile>(key, { ...before, ...changes })
      return before
    },
    onError: (_error, _changes, before) => {
      if (before) qc.setQueryData(key, before)
    },
    onSettled: () => qc.invalidateQueries({ queryKey: profileKeys.all }),
  })
}

export function useSavePhoto() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ profile, file }: { profile: Profile; file: File | null }) =>
      api.saveProfilePhoto(profile, file),
    onSettled: () => qc.invalidateQueries({ queryKey: profileKeys.all }),
  })
}
