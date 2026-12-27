// A duplicated tab gets a copy of sessionStorage, and with it the refresh token. A token works once:
// the second tab to use it would end the session of both. Each tab therefore holds a lock under its
// own name. A tab that finds its name already held is a copy, and drops the copied token.

export type Locks = Pick<LockManager, 'request'>;

const NAME = 'odin.tab';

function hold(locks: Locks, id: string): Promise<boolean> {
  return new Promise((resolve) => {
    locks
      .request(`${NAME}.${id}`, { ifAvailable: true }, (lock) => {
        resolve(lock !== null);
        if (!lock) return undefined;
        // Held until the page is left, so that a reload of this tab gets the name back.
        return new Promise<void>((release) => {
          window.addEventListener('pagehide', () => release(), { once: true });
          window.addEventListener('pageshow', () => void hold(locks, id), { once: true });
        });
      })
      // Without locks there is no protection, and no reason to sign anyone out.
      .catch(() => resolve(true));
  });
}

export async function claimTab(
  storage: Storage,
  locks: Locks | undefined,
  dropCopy: () => void,
): Promise<void> {
  if (!locks) return;
  const id = storage.getItem(NAME);
  if (id && (await hold(locks, id))) return;
  if (id) dropCopy();
  const own = crypto.randomUUID();
  storage.setItem(NAME, own);
  await hold(locks, own);
}
