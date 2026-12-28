import { createContext, useContext } from 'react';

/** One line of what a write changes, in words. A secret is named here and never shown. */
export interface Change {
  label: string;
  value: string;
}

/**
 * Sends a write. When the server first wants a proof of who is here, the person is asked for one and
 * the same write is sent once more. A person who gives none gets the refusal, as from any write.
 */
export type Prove = <T>(changes: Change[], send: () => Promise<T>) => Promise<T>;

export const ProofContext = createContext<Prove>((_changes, send) => send());

export const useProof = () => useContext(ProofContext);
