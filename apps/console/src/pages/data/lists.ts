// The two ways to read a list of files: its first page, and one page more. A list is kept under the
// number of its place in the history of the look.
import { readFiles } from '../../api/hooks/muninn';
import type { Place } from '../../api/hooks/muninn';
import type { Listing, Looks } from './look';

export const root: Place = { prefix: '', kind: '', trash: false };

export const readList = (lists: Looks<Listing>, space: string, n: number, place: Place) =>
  void lists.run(String(n), async (signal) => {
    const { files, next_after: after } = await readFiles(space, place, undefined, signal);
    return { files, pages: 1, ...(after && { after }) };
  });

export const readMore = (lists: Looks<Listing>, space: string, n: number, place: Place) => {
  const before = lists.of(String(n)).value;
  if (!before?.after) return;
  void lists.run(
    String(n),
    async (signal) => {
      const { files, next_after: after } = await readFiles(space, place, before.after, signal);
      return {
        files: [...before.files, ...files],
        pages: before.pages + 1,
        ...(after && { after }),
      };
    },
    true,
  );
};
