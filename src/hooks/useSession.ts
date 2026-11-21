import { useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

// One session listener per component. Reads the stored session only; it makes
// no network request when nobody is signed in.
export const useSession = () => {
  const [session, setSession] = useState<Session | null | undefined>(undefined);

  useEffect(() => {
    let active = true;
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (active) setSession(session);
    });
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (active) setSession(session);
    });
    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  const loading = session === undefined;
  return { session: session ?? null, loading, isGuest: !loading && !session };
};
