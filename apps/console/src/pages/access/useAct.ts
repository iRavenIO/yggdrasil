// One write at a time, with its failure. Not a mutation of the query library: that would keep what was
// sent and what came back, secrets included, in its cache.
import { useState } from 'react';

export function useAct() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>();
  const act = async (work: () => Promise<void>) => {
    setBusy(true);
    setError(undefined);
    try {
      await work();
    } catch (thrown) {
      setError(thrown);
      // The caller's dialog stays open on a refusal.
      throw thrown;
    } finally {
      setBusy(false);
    }
  };
  return {
    busy,
    error,
    /** For a button: the failure is shown, and nothing is left to catch. */
    act: (work: () => Promise<void>) => {
      const done = act(work);
      done.catch(() => {});
      return done;
    },
  };
}
