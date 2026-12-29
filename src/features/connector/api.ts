import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'

const oauth = () => supabase.auth.oauth

/** O pedido de acesso, ou o endereço de volta se a pessoa já tinha permitido. */
export function useAuthorization(id: string | null) {
  return useQuery({
    queryKey: ['connector', 'authorization', id],
    enabled: id !== null,
    retry: false,
    staleTime: Infinity,
    gcTime: 0,
    queryFn: async () => {
      const { data, error } = await oauth().getAuthorizationDetails(id!)
      if (error) throw error
      return data
    },
  })
}

/** Responde ao pedido; o Supabase devolve o endereço para voltar ao aplicativo. */
export function useAnswer(id: string) {
  return useMutation({
    networkMode: 'always',
    mutationFn: async (allow: boolean) => {
      const options = { skipBrowserRedirect: true }
      const { data, error } = allow
        ? await oauth().approveAuthorization(id, options)
        : await oauth().denyAuthorization(id, options)
      if (error) throw error
      return data.redirect_url
    },
    onSuccess: leaveTo,
  })
}

/** Sai do LUNÉ e volta para o aplicativo. */
export function leaveTo(url: string) {
  window.location.assign(url)
}

const GRANTS = ['connector', 'grants']

/** Aplicativos com acesso. */
export function useGrants() {
  return useQuery({
    queryKey: GRANTS,
    retry: false,
    queryFn: async () => {
      const { data, error } = await oauth().listGrants()
      if (error) throw error
      return data
    },
  })
}

export function useRevoke() {
  const qc = useQueryClient()
  return useMutation({
    networkMode: 'always',
    mutationFn: async (clientId: string) => {
      const { error } = await oauth().revokeGrant({ clientId })
      if (error) throw error
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: GRANTS }),
  })
}
