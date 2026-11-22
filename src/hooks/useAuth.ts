import { useEffect, useState } from "react"
import { supabase } from "@/integrations/supabase/client"
import { useSession } from "@/hooks/useSession"

interface Profile {
  id: string
  full_name: string | null
  avatar_url: string | null
  email: string | null
}

// Session state plus the signed-in user's profile row. Guests never query profiles.
export const useAuth = () => {
  const { session, loading: sessionLoading, isGuest } = useSession()
  const userId = session?.user?.id ?? null
  const [profile, setProfile] = useState<Profile | null>(null)
  const [profileFor, setProfileFor] = useState<string | null>(null)

  useEffect(() => {
    if (!userId) return
    let active = true
    supabase
      .from("profiles")
      .select("*")
      .eq("id", userId)
      .maybeSingle()
      .then(({ data }) => {
        if (!active) return
        setProfile(data)
        setProfileFor(userId)
      })
    return () => {
      active = false
    }
  }, [userId])

  const getInitials = (name: string | null): string => {
    if (!name) return "?"
    return name
      .split(" ")
      .map(n => n[0])
      .join("")
      .toUpperCase()
      .slice(0, 2)
  }

  return {
    profile: userId && profileFor === userId ? profile : null,
    loading: sessionLoading || (userId !== null && profileFor !== userId),
    isGuest,
    getInitials,
  }
}
