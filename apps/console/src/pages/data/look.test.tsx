// @vitest-environment jsdom
// A look shows the answer to the last question only, whatever comes late, and keeps it until it is
// taken away.
import { act, renderHook } from '@testing-library/react';
import { beforeEach, expect, test, vi } from 'vitest';

import { ApiError } from '../../api/client';
import { useLooks } from './look';

const lost = vi.fn();
beforeEach(() => lost.mockClear());

/** Looks whose questions are answered by hand, in any order, and do not mind being ended. */
function asked() {
  const view = renderHook(() => useLooks<string>(lost));
  const ask = (key = 'a', more = false) => {
    let resolve: (text: string) => void = () => {};
    let reject: (error: unknown) => void = () => {};
    const answer = new Promise<string>((yes, no) => {
      resolve = yes;
      reject = no;
    });
    let done: Promise<string | undefined> = Promise.resolve(undefined);
    act(() => {
      done = view.result.current.run(key, () => answer, more);
    });
    return { resolve, reject, done: () => act(() => done) };
  };
  return { ...view, ask, of: (key = 'a') => view.result.current.of(key) };
}

test('an answer to the question before is dropped', async () => {
  const { of, ask } = asked();
  const first = ask();
  const second = ask();
  second.resolve('second');
  expect(await second.done()).toBe('second');
  first.resolve('first');
  expect(await first.done()).toBeUndefined();
  expect(of()).toMatchObject({ busy: false, value: 'second' });
});

test('a late refusal closes nothing, and one in time closes the space', async () => {
  const closed = new ApiError(403, 'consent_needed', 'no', '');
  const { of, ask } = asked();
  const first = ask();
  const second = ask();
  first.reject(closed);
  await first.done();
  expect(of()).toEqual({ busy: true });
  expect(lost).not.toHaveBeenCalled();
  second.reject(closed);
  await second.done();
  expect(lost).toHaveBeenCalledWith(closed);
});

test('an answer after the look was taken away, or the page left, is dropped', async () => {
  const { of, result, ask, unmount } = asked();
  const first = ask();
  act(() => result.current.forget());
  first.resolve('first');
  expect(await first.done()).toBeUndefined();
  expect(of()).toEqual({ busy: false });
  const second = ask();
  unmount();
  second.resolve('second');
  expect(await second.done()).toBeUndefined();
});

test('each key has its own answer, and what is read on is added to it', async () => {
  const { of, result, ask } = asked();
  const [one, two] = [ask('a'), ask('b')];
  one.resolve('one');
  two.resolve('two');
  await one.done();
  await two.done();
  const { at } = of('a');
  expect(at).toBeInstanceOf(Date);
  const more = ask('a', true);
  expect(of('a')).toEqual({ busy: true, value: 'one', at });
  const failed = new ApiError(503, 'store_unavailable', 'no', '');
  more.reject(failed);
  await more.done();
  // What was read stays beside the refusal of the next part, with the time it was read.
  expect(of('a')).toEqual({ busy: false, value: 'one', at, error: failed });
  act(() => result.current.forget((key) => key === 'a'));
  expect(of('a')).toEqual({ busy: false });
  expect(of('b')).toMatchObject({ value: 'two' });
});
