// Cross-connection quota check for a disposable LOCAL Postgres only.
// This file does not prove anything until it is run against that database.
//
//   deno run --allow-env --allow-net supabase/tests/analyze_usage_concurrency.ts
//
// Refuses hosted Supabase URLs. Apply the migration before running.
// Exit 0 means the races passed. Exit 2 means a UTC-day rollover made the run inconclusive.
// Exit 1 means a check failed.

const databaseUrl = Deno.env.get("ANALYZE_USAGE_TEST_DATABASE_URL")?.trim() ?? "";

if (!databaseUrl) {
  console.log(
    "NOT_EXECUTED: live permission and concurrency checks require ANALYZE_USAGE_TEST_DATABASE_URL on a disposable local Postgres. No database was contacted.",
  );
  Deno.exit(0);
}

let hostname = "";
try {
  hostname = new URL(databaseUrl).hostname;
} catch {
  console.error("REFUSING unparseable database URL.");
  Deno.exit(1);
}

if (hostname !== "localhost" && hostname !== "127.0.0.1") {
  console.error(`REFUSING non-local database host "${hostname}".`);
  Deno.exit(1);
}

if (/supabase\.(co|com)/i.test(databaseUrl)) {
  console.error("REFUSING hosted Supabase database.");
  Deno.exit(1);
}

const { default: postgres } = await import("npm:postgres");

type Reservation = { allowed: boolean; reason?: string };
type GlobalSnapshot = { existed: boolean; attemptCount: number };

const sql = postgres(databaseUrl, { max: 20, prepare: false });

const singleUser = "10000000-0000-4000-8000-0000000000ff";
const firstRowUsers = [
  "10000000-0000-4000-8000-000000000201",
  "10000000-0000-4000-8000-000000000202",
  "10000000-0000-4000-8000-000000000203",
  "10000000-0000-4000-8000-000000000204",
];
const boundaryUsers = [
  "10000000-0000-4000-8000-000000000301",
  "10000000-0000-4000-8000-000000000302",
  "10000000-0000-4000-8000-000000000303",
  "10000000-0000-4000-8000-000000000304",
  "10000000-0000-4000-8000-000000000305",
  "10000000-0000-4000-8000-000000000306",
];
const cleanupIds = [singleUser, ...firstRowUsers, ...boundaryUsers];
const snapshots = new Map<string, GlobalSnapshot>();
let fixturesCaptured = false;
let exitCode = 0;

class InconclusiveRun extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InconclusiveRun";
  }
}

function safeMessage(error: unknown): string {
  const text = error instanceof Error ? error.message : "database check failed";
  if (databaseUrl && text.includes(databaseUrl)) return "database operation failed";
  return text;
}

async function currentUtcDay(): Promise<string> {
  const rows = await sql<{ day: string }[]>`
    SELECT (pg_catalog.clock_timestamp() AT TIME ZONE 'utc')::date::text AS day
  `;
  const day = rows[0]?.day;
  if (!day) throw new Error("database clock did not return a UTC day");
  return day;
}

async function snapshotDay(day: string): Promise<void> {
  if (snapshots.has(day)) return;
  const rows = await sql<{ attempt_count: number }[]>`
    SELECT attempt_count
    FROM public.analyze_usage_global_daily
    WHERE usage_date = ${day}::date
  `;
  snapshots.set(day, {
    existed: rows.length > 0,
    attemptCount: rows[0]?.attempt_count ?? 0,
  });
}

async function reserveAsServiceRole(userId: string): Promise<Reservation> {
  const rows = await sql.begin(async (tx) => {
    await tx`SET LOCAL ROLE service_role`;
    return await tx<{ result: Reservation }[]>`
      SELECT public.reserve_analyze_attempt(${userId}::uuid) AS result
    `;
  });
  const result = rows[0]?.result;
  if (!result || typeof result.allowed !== "boolean") {
    throw new Error("reservation returned an unexpected payload");
  }
  return result;
}

async function reserveAll(userIds: string[]): Promise<PromiseSettledResult<Reservation>[]> {
  return await Promise.allSettled(userIds.map((userId) => reserveAsServiceRole(userId)));
}

function fulfilled(results: PromiseSettledResult<Reservation>[]): Reservation[] {
  const failed = results.find((result) => result.status === "rejected");
  if (failed && failed.status === "rejected") throw failed.reason;
  return results.map((result) => {
    if (result.status !== "fulfilled") throw new Error("reservation did not finish");
    return result.value;
  });
}

try {
  const privileges = await sql<{ ok: boolean }[]>`
    SELECT (
      NOT has_function_privilege('anon', 'public.reserve_analyze_attempt(uuid)', 'EXECUTE')
      AND NOT has_function_privilege('authenticated', 'public.reserve_analyze_attempt(uuid)', 'EXECUTE')
      AND NOT has_function_privilege('public', 'public.reserve_analyze_attempt(uuid)', 'EXECUTE')
      AND has_function_privilege('service_role', 'public.reserve_analyze_attempt(uuid)', 'EXECUTE')
      AND NOT has_table_privilege('anon', 'public.analyze_usage_user_daily', 'INSERT')
      AND NOT has_table_privilege('authenticated', 'public.analyze_usage_global_daily', 'UPDATE')
    ) AS ok
  `;
  if (!privileges[0]?.ok) {
    throw new Error("EXECUTED privilege check failed");
  }

  const startDay = await currentUtcDay();
  await snapshotDay(startDay);
  fixturesCaptured = true;

  const sameDay = async (phase: string) => {
    const day = await currentUtcDay();
    if (day !== startDay) {
      throw new InconclusiveRun(
        `UTC day changed from ${startDay} to ${day} during ${phase}. Results were not treated as a pass or a failure.`,
      );
    }
    return day;
  };

  await sameDay("fixture setup");
  await sql`
    INSERT INTO public.analyze_usage_global_daily (usage_date, attempt_count)
    VALUES (${startDay}::date, 0)
    ON CONFLICT (usage_date) DO UPDATE SET attempt_count = 0
  `;

  const singleRace = fulfilled(await reserveAll(Array.from({ length: 12 }, () => singleUser)));
  await sameDay("same-user cooldown race");
  const singleAllowed = singleRace.filter((result) => result.allowed).length;
  if (singleAllowed !== 1) {
    throw new Error(`EXECUTED single-user race allowed ${singleAllowed}, expected 1`);
  }
  if (singleRace.some((result) => !result.allowed && result.reason !== "cooldown")) {
    throw new Error("EXECUTED same-user race returned a denial other than cooldown");
  }

  const firstRows = fulfilled(await reserveAll(firstRowUsers));
  await sameDay("first-row creation");
  if (firstRows.some((result) => !result.allowed)) {
    throw new Error("EXECUTED first-row race denied a user who still had quota");
  }
  const created = await sql<{ user_id: string; attempt_count: number }[]>`
    SELECT user_id::text, attempt_count
    FROM public.analyze_usage_user_daily
    WHERE usage_date = ${startDay}::date
      AND user_id::text IN ${sql(firstRowUsers)}
  `;
  if (created.length !== firstRowUsers.length || created.some((row) => row.attempt_count !== 1)) {
    throw new Error("EXECUTED first-row race did not create one counted row per user");
  }

  await sameDay("global boundary setup");
  await sql`
    UPDATE public.analyze_usage_global_daily
    SET attempt_count = 49
    WHERE usage_date = ${startDay}::date
  `;
  const boundary = fulfilled(await reserveAll(boundaryUsers));
  await sameDay("global boundary race");
  const boundaryAllowed = boundary.filter((result) => result.allowed).length;
  const boundaryDenied = boundary.filter((result) => !result.allowed);
  if (boundaryAllowed !== 1 || boundaryDenied.length !== boundaryUsers.length - 1) {
    throw new Error(`EXECUTED global boundary race allowed ${boundaryAllowed}`);
  }
  if (boundaryDenied.some((result) => result.reason !== "global_daily_limit")) {
    throw new Error("EXECUTED global boundary race returned a denial other than global_daily_limit");
  }
  const finalGlobal = await sql<{ attempt_count: number }[]>`
    SELECT attempt_count
    FROM public.analyze_usage_global_daily
    WHERE usage_date = ${startDay}::date
  `;
  if (finalGlobal[0]?.attempt_count !== 50) {
    throw new Error(`EXECUTED global counter is ${finalGlobal[0]?.attempt_count}, expected 50`);
  }

  console.log("EXECUTED: privilege checks passed.");
  console.log("EXECUTED: 12 concurrent service_role reservations for one user allowed exactly 1.");
  console.log("EXECUTED: concurrent first reservations for distinct users each created one counted row.");
  console.log("EXECUTED: with the global count seeded to 49, exactly one concurrent reservation succeeded and the counter stayed at 50.");
} catch (error) {
  if (error instanceof InconclusiveRun) {
    exitCode = 2;
    console.log(`INCONCLUSIVE: ${safeMessage(error)}`);
  } else {
    exitCode = 1;
    console.error(`FAILED: ${safeMessage(error)}`);
  }
} finally {
  if (fixturesCaptured) {
    try {
      const touched = await sql<{ day: string; added: number }[]>`
        SELECT usage_date::text AS day, COALESCE(SUM(attempt_count), 0)::int AS added
        FROM public.analyze_usage_user_daily
        WHERE user_id::text IN ${sql(cleanupIds)}
        GROUP BY usage_date
      `;
      for (const row of touched) {
        if (snapshots.has(row.day)) continue;
        await sql`
          UPDATE public.analyze_usage_global_daily
          SET attempt_count = GREATEST(attempt_count - ${row.added}, 0)
          WHERE usage_date = ${row.day}::date
        `;
      }
      await sql`
        DELETE FROM public.analyze_usage_user_daily
        WHERE user_id::text IN ${sql(cleanupIds)}
      `;
      await sql`
        DELETE FROM public.analyze_usage_user_cooldown
        WHERE user_id::text IN ${sql(cleanupIds)}
      `;
      for (const [day, snapshot] of snapshots) {
        if (snapshot.existed) {
          await sql`
            UPDATE public.analyze_usage_global_daily
            SET attempt_count = ${snapshot.attemptCount}
            WHERE usage_date = ${day}::date
          `;
        } else {
          await sql`
            DELETE FROM public.analyze_usage_global_daily
            WHERE usage_date = ${day}::date
          `;
        }
      }
    } catch (error) {
      console.error(`cleanup failed: ${safeMessage(error)}`);
      if (exitCode === 0) exitCode = 1;
    }
  }
  try {
    await sql.end({ timeout: 5 });
  } catch (error) {
    console.error(`failed to close database connections: ${safeMessage(error)}`);
    if (exitCode === 0) exitCode = 1;
  }
}

Deno.exit(exitCode);
