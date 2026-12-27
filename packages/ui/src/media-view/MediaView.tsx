import { say } from '../say';
import { useCallback, useEffect, useRef, useState } from 'react';

import { Button } from '../button/Button';
import { errorText, mutedText } from '../classes';
import { readReference } from './reference';

export interface Ticket {
  /** An address that needs no other credential. It is given to the element and nowhere else. */
  url: string;
}

export interface MediaViewProps {
  reference: string;
  /** Asks for an address of the file, good for a short time. */
  ticket: (reference: string) => Promise<Ticket>;
  labels?: {
    image?: string;
    audio?: string;
    video?: string;
    show?: string;
    play?: string;
    download?: string;
    loading?: string;
    missing?: string;
  };
}

const kindWord = (kind: 'image' | 'audio' | 'video' | 'document') =>
  ({
    image: say('image'),
    audio: say('audio'),
    video: say('video'),
    document: say('document'),
  })[kind];

export function MediaView({ reference, ticket, labels }: MediaViewProps) {
  const file = readReference(reference);
  const [url, setUrl] = useState<string>();
  const [state, setState] = useState<'idle' | 'loading' | 'broken'>('idle');
  const [holder, setHolder] = useState<HTMLDivElement | null>(null);
  // Set while an address is asked for, so that one element asks once.
  const asking = useRef(false);
  // A new address is asked once after a failure, until the file has loaded again.
  const renewed = useRef(false);
  // The same address once more makes a new element, or nothing would be loaded.
  const [again, setAgain] = useState(0);
  const given = useRef<string>(undefined);
  const resume = useRef<{ at: number; play: boolean } | undefined>(undefined);
  const played = useRef(false);

  const ask = useCallback(async () => {
    if (asking.current) return;
    asking.current = true;
    setState('loading');
    try {
      const answer = await ticket(reference);
      if (answer.url === given.current) setAgain((n) => n + 1);
      given.current = answer.url;
      setUrl(answer.url);
      setState('idle');
    } catch {
      setState('broken');
    } finally {
      asking.current = false;
    }
  }, [reference, ticket]);

  // A picture is asked for when it comes into view, and not before.
  const picture = file?.kind === 'image';
  const watching = typeof IntersectionObserver !== 'undefined';
  useEffect(() => {
    if (!picture || !holder || url || !watching) return;
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      observer.disconnect();
      void ask();
    });
    observer.observe(holder);
    return () => observer.disconnect();
  }, [picture, holder, url, watching, ask]);

  const failed = (element?: HTMLMediaElement) => {
    if (renewed.current) {
      setUrl(undefined);
      setState('broken');
      return;
    }
    renewed.current = true;
    if (element) resume.current = { at: element.currentTime, play: played.current };
    void ask();
  };

  const loaded = (element: HTMLMediaElement) => {
    renewed.current = false;
    const back = resume.current;
    resume.current = undefined;
    if (back) element.currentTime = back.at;
    if (!back || back.play) void element.play()?.catch(() => {});
  };

  if (!file || state === 'broken') {
    return (
      <p role="status" className={errorText}>
        {labels?.missing ?? say('This file cannot be had.')}
      </p>
    );
  }
  const name = `${labels?.[file.kind === 'document' ? 'download' : file.kind] ?? kindWord(file.kind)} (${file.type})`;
  const player = {
    controls: true,
    preload: 'auto' as const,
    'aria-label': name,
    onPlay: () => (played.current = true),
    onPause: (event: { currentTarget: HTMLMediaElement }) => {
      // A player that failed pauses as well; that is not the person's wish.
      if (!event.currentTarget.error) played.current = false;
    },
  };

  // A PDF is saved, not opened: opening it would put the address in the address bar.
  const save = async () => {
    setState('loading');
    try {
      const answer = await fetch((await ticket(reference)).url, { redirect: 'error' });
      if (!answer.ok) throw new Error('refused');
      const object = URL.createObjectURL(await answer.blob());
      const link = document.createElement('a');
      link.href = object;
      link.download = `${file.sha256.slice(0, 12)}.pdf`;
      link.click();
      URL.revokeObjectURL(object);
      setState('idle');
    } catch {
      setState('broken');
    }
  };

  return (
    <div ref={setHolder} className="flex min-w-0 flex-col items-start gap-2">
      {file.kind === 'document' && (
        <Button onClick={() => void save()} loading={state === 'loading'}>
          {name}
        </Button>
      )}
      {picture && url && (
        <img
          key={`${again} ${url}`}
          src={url}
          alt={name}
          referrerPolicy="no-referrer"
          onLoad={() => (renewed.current = false)}
          onError={() => failed()}
          className="max-h-editor max-w-full rounded-row border border-border"
        />
      )}
      {picture && !url && !watching && (
        <Button onClick={() => void ask()}>{labels?.show ?? say('Show the picture')}</Button>
      )}
      {(file.kind === 'audio' || file.kind === 'video') && !url && (
        <Button onClick={() => void ask()} loading={state === 'loading'}>
          {`${labels?.play ?? say('Play')}: ${name}`}
        </Button>
      )}
      {file.kind === 'audio' && url && (
        <audio
          key={again}
          {...player}
          src={url}
          onLoadedData={(event) => loaded(event.currentTarget)}
          onError={(event) => failed(event.currentTarget)}
          className="w-full"
        />
      )}
      {file.kind === 'video' && url && (
        <video
          key={again}
          {...player}
          src={url}
          onLoadedData={(event) => loaded(event.currentTarget)}
          onError={(event) => failed(event.currentTarget)}
          className="max-h-editor max-w-full rounded-row"
        />
      )}
      {picture && state === 'loading' && (
        <p role="status" className={mutedText}>
          {labels?.loading ?? say('Loading')}
        </p>
      )}
    </div>
  );
}
