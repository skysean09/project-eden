import type { SupabaseClient } from '@supabase/supabase-js'
import { localSaves, SaveConflict, type SaveBackend } from './saves'

const carryGuestSaveKey = 'eden:carry-guest-save'

export function markGuestTransfer(enabled: boolean) {
  try {
    if (enabled) sessionStorage.setItem(carryGuestSaveKey, 'yes')
    else sessionStorage.removeItem(carryGuestSaveKey)
  } catch {
    // Some embedded browsers disable session storage.
  }
}

export function accountSaves(client: SupabaseClient, userId: string): SaveBackend {
  return {
    async read() {
      const { data, error } = await client.from('eden_saves')
        .select('revision,current,previous').eq('user_id', userId).maybeSingle()
      if (error) throw error
      if (data) {
        markGuestTransfer(false)
        return data
      }
      try {
        if (sessionStorage.getItem(carryGuestSaveKey) !== 'yes') return undefined
        const guest = await localSaves.read()
        return guest ? { ...guest, revision: 0 } : undefined
      } catch {
        return undefined
      }
    },

    async write(expectedRevision, next) {
      if (expectedRevision === 0) {
        const { error } = await client.from('eden_saves').insert({
          user_id: userId, revision: next.revision, current: next.current, previous: next.previous ?? null,
        })
        if (error?.code === '23505') throw new SaveConflict()
        if (error) throw error
        markGuestTransfer(false)
        return
      }

      const { data, error } = await client.from('eden_saves')
        .update({ revision: next.revision, current: next.current, previous: next.previous ?? null })
        .eq('user_id', userId).eq('revision', expectedRevision).select('revision').maybeSingle()
      if (error) throw error
      if (!data) throw new SaveConflict()
    },
  }
}
