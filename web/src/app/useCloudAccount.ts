import { createClient, type Session } from '@supabase/supabase-js'
import { useEffect, useMemo, useState } from 'react'
import { accountSaves, markGuestTransfer } from '../persistence/accountSaves'
import { localSaves } from '../persistence/saves'

const url = import.meta.env.VITE_EDEN_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_EDEN_SUPABASE_KEY as string | undefined
const cloud = url && key ? createClient(url, key, {
  auth: { flowType: 'pkce' },
}) : null

export function useCloudAccount() {
  const [session, setSession] = useState<Session | null>(null)
  const [ready, setReady] = useState(!cloud)
  const [googleReady, setGoogleReady] = useState(false)
  const [message, setMessage] = useState<string>()
  const userId = session?.user.id
  const backend = useMemo(() => cloud && userId ? accountSaves(cloud, userId) : localSaves, [userId])

  useEffect(() => {
    if (!cloud) return
    const controller = new AbortController()
    const { data } = cloud.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession)
      setReady(true)
    })
    fetch(`${url}/auth/v1/settings`, { headers: { apikey: key! }, signal: controller.signal })
      .then(async (response) => {
        if (response.ok) setGoogleReady((await response.json()).external?.google === true)
      })
      .catch(() => {})
    return () => {
      controller.abort()
      data.subscription.unsubscribe()
    }
  }, [])

  async function signIn(saveGuest: () => Promise<boolean> | undefined) {
    if (!cloud || !googleReady) return
    setMessage(undefined)
    await saveGuest()
    try {
      markGuestTransfer(true)
      const { error } = await cloud.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: new URL(import.meta.env.BASE_URL, location.href).href },
      })
      if (error) throw error
    } catch {
      markGuestTransfer(false)
      setMessage('Google 로그인을 시작하지 못했어요. 잠시 뒤 다시 시도해 주세요.')
    }
  }

  async function signOut() {
    if (!cloud) return
    const { error } = await cloud.auth.signOut({ scope: 'local' })
    if (error) setMessage('로그아웃하지 못했어요. 잠시 뒤 다시 시도해 주세요.')
  }

  return { backend, ready, googleReady, message, userId, signIn, signOut }
}
