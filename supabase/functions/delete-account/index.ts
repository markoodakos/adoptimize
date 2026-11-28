import { createClient } from "@supabase/supabase-js";
import {
  assertDeleteConfig,
  authenticateAccessToken,
  deleteAuthUser,
  handleDeleteRequest,
  purgeAnalyzeUsage,
} from "./delete.ts";

function readEnv(name: string): string {
  const value = Deno.env.get(name);
  return typeof value === "string" ? value.trim() : "";
}

const authOptions = {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
    detectSessionInUrl: false,
  },
} as const;

// The service role key is used only here, inside the function.
Deno.serve((req: Request) =>
  handleDeleteRequest(req, {
    ensureConfigured: () => {
      assertDeleteConfig({
        supabaseUrl: readEnv("SUPABASE_URL"),
        anonKey: readEnv("SUPABASE_ANON_KEY"),
        serviceRoleKey: readEnv("SUPABASE_SERVICE_ROLE_KEY"),
      });
    },
    authenticate: (token) =>
      authenticateAccessToken(token, {
        supabaseUrl: readEnv("SUPABASE_URL"),
        anonKey: readEnv("SUPABASE_ANON_KEY"),
        serviceRoleKey: readEnv("SUPABASE_SERVICE_ROLE_KEY"),
        createAuthClient: (url, key) => {
          const client = createClient(url, key, authOptions);
          return {
            auth: {
              getUser: (jwt: string) => client.auth.getUser(jwt),
            },
          };
        },
      }),
    purgeUsage: (userId) =>
      purgeAnalyzeUsage(userId, {
        supabaseUrl: readEnv("SUPABASE_URL"),
        serviceRoleKey: readEnv("SUPABASE_SERVICE_ROLE_KEY"),
        createPurgeClient: (url, key) => {
          const client = createClient(url, key, authOptions);
          return {
            rpc: async (fn: string, args: { p_user_id: string }) => {
              const { error } = await client.rpc(fn, args);
              return { error: error ? { message: "rpc_failed" } : null };
            },
          };
        },
      }),
    deleteUser: (userId) =>
      deleteAuthUser(userId, {
        supabaseUrl: readEnv("SUPABASE_URL"),
        serviceRoleKey: readEnv("SUPABASE_SERVICE_ROLE_KEY"),
        createAdminClient: (url, key) => {
          const client = createClient(url, key, authOptions);
          return {
            auth: {
              admin: {
                deleteUser: async (id: string) => {
                  const { error } = await client.auth.admin.deleteUser(id);
                  // Keep only what the not-found check needs; never pass messages on.
                  return {
                    error: error
                      ? { status: error.status, code: error.code ?? null }
                      : null,
                  };
                },
              },
            },
          };
        },
      }),
  })
);
