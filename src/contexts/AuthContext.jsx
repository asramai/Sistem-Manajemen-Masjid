import { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react'
import { supabase } from '../lib/supabase'

const AuthContext = createContext(null)

export const IDLE_TIMEOUT = 5 * 60 * 1000
export const WARNING_BEFORE = 30 * 1000

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null)
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)
  const [remainingMs, setRemainingMs] = useState(IDLE_TIMEOUT)
  const [showWarning, setShowWarning] = useState(false)
  const lastActivityRef = useRef(Date.now())
  const signingOutRef = useRef(false)

  const resetIdle = useCallback(() => {
    lastActivityRef.current = Date.now()
    setShowWarning((prev) => (prev ? false : prev))
    setRemainingMs(IDLE_TIMEOUT)
  }, [])

  const signOut = useCallback(async () => {
    if (signingOutRef.current) return { error: null }
    signingOutRef.current = true
    const { error } = await supabase.auth.signOut()
    setProfile(null)
    setSession(null)
    setShowWarning(false)
    setRemainingMs(IDLE_TIMEOUT)
    lastActivityRef.current = Date.now()
    signingOutRef.current = false
    return { error }
  }, [])

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session)
      if (session?.user) {
        fetchProfile(session.user.id)
      } else {
        setLoading(false)
      }
    })

    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, session) => {
      setSession(session)
      if (session?.user) {
        await fetchProfile(session.user.id)
      } else {
        setProfile(null)
        setLoading(false)
      }
    })

    return () => subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (!session) return

    lastActivityRef.current = Date.now()
    const events = ['mousemove', 'keydown', 'click', 'scroll', 'touchstart']
    const handleActivity = () => {
      lastActivityRef.current = Date.now()
      setShowWarning((prev) => {
        if (prev) {
          setRemainingMs(IDLE_TIMEOUT)
          return false
        }
        return prev
      })
    }

    events.forEach((event) => window.addEventListener(event, handleActivity, { passive: true }))

    const interval = setInterval(() => {
      const elapsed = Date.now() - lastActivityRef.current
      const remaining = Math.max(0, IDLE_TIMEOUT - elapsed)

      if (remaining <= 0) {
        signOut()
      } else if (remaining <= WARNING_BEFORE) {
        setRemainingMs(remaining)
        setShowWarning(true)
      } else {
        setShowWarning((prev) => (prev ? false : prev))
      }
    }, 1000)

    return () => {
      events.forEach((event) => window.removeEventListener(event, handleActivity))
      clearInterval(interval)
    }
  }, [session, signOut])

  const fetchProfile = async (userId) => {
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle()

    if (error) {
      console.error('Error fetching profile:', error)
    } else {
      setProfile(data)
    }
    setLoading(false)
  }

  const signIn = async (email, password) => {
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    })
    return { data, error }
  }

  const signUp = async (email, password, nama) => {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          nama: nama || email,
        },
      },
    })
    return { data, error }
  }

  const refreshProfile = useCallback(async () => {
    if (session?.user?.id) {
      await fetchProfile(session.user.id)
    }
  }, [session])

  const value = {
    session,
    profile,
    loading,
    signIn,
    signUp,
    signOut,
    refreshProfile,
    remainingMs,
    showWarning,
    resetIdle,
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return context
}
