import { createContext, useContext, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null)
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)

  async function checkAdmin(currentSession) {
    if (!currentSession?.user) {
      setSession(null)
      setUser(null)
      return false
    }

    try {
      const { data, error } = await supabase
        .from('admin_users')
        .select('user_id')
        .eq('user_id', currentSession.user.id)
        .maybeSingle()

      if (error || !data) {
        await supabase.auth.signOut()
        setSession(null)
        setUser(null)
        return false
      }

      setSession(currentSession)
      setUser(currentSession.user)
      return true
    } catch {
      await supabase.auth.signOut()
      setSession(null)
      setUser(null)
      return false
    }
  }

  useEffect(() => {
    let mounted = true

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, currentSession) => {
      if (!currentSession) {
        setSession(null)
        setUser(null)
      }
    })

    async function initialize() {
      try {
        const { data, error } = await supabase.auth.getSession()

        if (!mounted) return

        if (!error && data.session) {
          await checkAdmin(data.session)
        }
      } catch (error) {
        console.error('Erro ao verificar a sessão:', error)
      } finally {
        if (mounted) setLoading(false)
      }
    }

    initialize()

    return () => {
      mounted = false
      subscription.unsubscribe()
    }
  }, [])

  async function signIn(email, password) {
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    })

    if (error) {
      return { error }
    }

    const authorized = await checkAdmin(data.session)

    if (!authorized) {
      return {
        error: new Error('Usuário sem autorização administrativa.'),
      }
    }

    return { data, error: null }
  }

  async function signOut() {
    const { error } = await supabase.auth.signOut()

    if (!error) {
      setSession(null)
      setUser(null)
    }

    return { error }
  }

  return (
    <AuthContext.Provider
      value={{
        session,
        user,
        loading,
        signIn,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  return useContext(AuthContext)
}
