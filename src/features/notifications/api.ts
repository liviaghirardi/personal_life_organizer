import { supabase } from '../../lib/supabase'

export type DeviceKeys = { endpoint: string; p256dh: string; auth: string }

/** Inscreve este aparelho (ou atualiza a inscrição) na conta atual. */
export async function saveDevice(device: DeviceKeys, timeZone: string): Promise<void> {
  const { error } = await supabase.rpc('save_push_subscription', {
    p_endpoint: device.endpoint,
    p_p256dh: device.p256dh,
    p_auth: device.auth,
    p_time_zone: timeZone,
  })
  if (error) throw error
}

export async function deleteDevice(endpoint: string): Promise<void> {
  const { error } = await supabase
    .rpc('delete_push_subscription', { p_endpoint: endpoint })
    .abortSignal(AbortSignal.timeout(5000))
  if (error) throw error
}
