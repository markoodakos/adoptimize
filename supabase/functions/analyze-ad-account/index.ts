import { createClient } from "@supabase/supabase-js";
import {
  assertAnalyzeConfig,
  authenticateAccessToken,
  handleAnalyzeRequest,
  OPENAI_TIMEOUT_MS,
  requestRecommendations,
  reserveAnalyzeAttempt,
  type AnalyzeInput,
} from "./analyze.ts";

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

Deno.serve((req: Request) =>
  handleAnalyzeRequest(req, {
    ensureConfigured: () => {
      assertAnalyzeConfig({
        supabaseUrl: readEnv("SUPABASE_URL"),
        anonKey: readEnv("SUPABASE_ANON_KEY"),
        serviceRoleKey: readEnv("SUPABASE_SERVICE_ROLE_KEY"),
        openAiApiKey: readEnv("OPENAI_API_KEY"),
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
    reserveUsage: (userId) =>
      reserveAnalyzeAttempt(userId, {
        supabaseUrl: readEnv("SUPABASE_URL"),
        serviceRoleKey: readEnv("SUPABASE_SERVICE_ROLE_KEY"),
        createUsageClient: (url, key) => {
          const client = createClient(url, key, authOptions);
          return {
            rpc: async (fn: string, args: { p_user_id: string }) => {
              const { data, error } = await client.rpc(fn, args);
              return {
                data,
                error: error ? { message: "rpc_failed" } : null,
              };
            },
          };
        },
      }),
    createRecommendations: (input: AnalyzeInput) =>
      requestRecommendations(input, {
        apiKey: readEnv("OPENAI_API_KEY"),
        fetchImpl: fetch,
        timeoutMs: OPENAI_TIMEOUT_MS,
      }),
  })
);
