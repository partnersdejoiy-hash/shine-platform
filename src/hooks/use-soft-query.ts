import { useQueries, type RequestForQueries } from "convex/react";
import { getFunctionName, type FunctionReference } from "convex/server";
import { useMemo } from "react";

/**
 * useQuery for things Shine can live without for a moment: badges, counts, presence dots.
 * If the server fails on it, this gives `undefined` (as if still loading) instead of throwing,
 * so one busy query can't take the whole app down. It tries again with the next update.
 */
export function useSoftQuery<Q extends FunctionReference<"query">>(query: Q, args: Q["_args"] | "skip" = {} as Q["_args"]): Q["_returnType"] | undefined {
  const key = JSON.stringify(args);
  const requests = useMemo(
    (): RequestForQueries => (args === "skip" ? {} : { q: { query, args: args as Record<string, never> } }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [getFunctionName(query), key],
  );
  const r = useQueries(requests).q;
  if (r instanceof Error) {
    console.warn(`[SHINE] ${getFunctionName(query)} failed for now:`, r.message.split("\n")[0]);
    return undefined;
  }
  return r as Q["_returnType"] | undefined;
}
