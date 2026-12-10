export interface ServerPerfMeta {
  supabaseCalls: number;
  revalidateMs: number;
  addSupabaseCalls: (count?: number) => void;
  measureRevalidate: (fn: () => void) => void;
}

/**
 * Measures server action duration, Supabase call count, and revalidation duration
 * with structured `[perf][server]` logging.
 */
export async function withServerPerf<T>(
  actionName: string,
  fn: (meta: ServerPerfMeta) => Promise<T>,
  options: { defaultSupabaseCalls?: number; metadata?: Record<string, unknown> } = {}
): Promise<T> {
  const start = performance.now();
  let supabaseCalls = options.defaultSupabaseCalls ?? 1;
  let revalidateMs = 0;

  const meta: ServerPerfMeta = {
    get supabaseCalls() {
      return supabaseCalls;
    },
    get revalidateMs() {
      return revalidateMs;
    },
    addSupabaseCalls(count = 1) {
      supabaseCalls += count;
    },
    measureRevalidate(revalFn: () => void) {
      const rStart = performance.now();
      try {
        revalFn();
      } finally {
        revalidateMs += performance.now() - rStart;
      }
    },
  };

  try {
    return await fn(meta);
  } finally {
    const totalMs = performance.now() - start;
    console.info(
      `[perf][server] ${actionName}`,
      JSON.stringify({
        durationMs: Number(totalMs.toFixed(2)),
        revalidateDurationMs: Number(revalidateMs.toFixed(2)),
        supabaseCalls,
        ...(options.metadata ?? {}),
      })
    );
  }
}
