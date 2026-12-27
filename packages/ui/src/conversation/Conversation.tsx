import { say } from '../say';
import { useMemo, useState } from 'react';

import { mutedText, wrap } from '../classes';
import { cn } from '../cn';
import { JsonView } from '../json-view/JsonView';
import { MediaView } from '../media-view/MediaView';
import type { MediaViewProps } from '../media-view/MediaView';
import { Switch } from '../switch/Switch';
import { parseConversation } from './parse';
import type { Part, Turn } from './parse';

export interface ConversationLabels {
  role?: (role: string) => string;
  raw?: string;
  input?: string;
  output?: string;
  call?: (name: string) => string;
  result?: string;
  failed?: string;
  thinking?: string;
  refusal?: string;
  address?: string;
  inline?: (type: string) => string;
  files?: string;
  more?: string;
  cut?: string;
  empty?: string;
  earlier?: (count: number) => string;
}

export interface ConversationProps {
  door: string;
  input: string;
  output: string;
  ticket: MediaViewProps['ticket'];
  /** The files of the span; those that no turn shows are listed after the turns. */
  media?: string[];
  /** So many turns at the start are not shown, as they stand elsewhere already. It is said. */
  from?: number;
  labels?: ConversationLabels;
  mediaLabels?: MediaViewProps['labels'];
  jsonLabels?: { name?: string; cut?: string };
}

/** A conversation is shown up to these bounds; the raw JSON has the rest. */
const TURNS = 200;
const PARTS = 50;
const CHARS = 20_000;
const FILES = 16;

/** Only an address of the web is a link, and it is only asked for when the person follows it. */
function Address({ address, label }: { address: string; label: string }) {
  const shown = address.slice(0, 2000);
  const web = /^https?:\/\//i.test(address) && URL.canParse(address);
  return (
    <p className={wrap}>
      <span className={mutedText}>{label} </span>
      {web ? (
        <a
          href={address}
          target="_blank"
          rel="noopener noreferrer"
          referrerPolicy="no-referrer"
          className="text-link underline decoration-line-control"
        >
          <bdi>{shown}</bdi>
        </a>
      ) : (
        <bdi>{shown}</bdi>
      )}
    </p>
  );
}

export function Conversation({
  door,
  input,
  output,
  ticket,
  media = [],
  from = 0,
  labels,
  mediaLabels,
  jsonLabels,
}: ConversationProps) {
  const [raw, setRaw] = useState(false);
  const turns = useMemo(() => parseConversation(door, input, output), [door, input, output]);
  const json = (value: unknown, name?: string) => (
    <JsonView value={value} labels={{ ...jsonLabels, ...(name !== undefined && { name }) }} />
  );
  const file = (reference: string, key?: number) => (
    <MediaView
      key={key}
      reference={reference}
      ticket={ticket}
      {...(mediaLabels && { labels: mediaLabels })}
    />
  );
  const plain = (value: string) => (
    <div dir="auto" className={cn(wrap, 'whitespace-pre-wrap')}>
      {value.slice(0, CHARS)}
      {value.length > CHARS && (
        <p className={mutedText}>{labels?.cut ?? say('Only the first part is shown.')}</p>
      )}
    </div>
  );
  const note = (value: string) => <p className={mutedText}>{value}</p>;

  const part = (one: Part, key: number) => {
    switch (one.type) {
      case 'text':
        return <div key={key}>{plain(one.text)}</div>;
      case 'thinking':
      case 'refusal':
        return (
          <div key={key} className="border-s-2 border-border ps-2">
            {note(
              one.type === 'thinking'
                ? (labels?.thinking ?? say('Thinking'))
                : (labels?.refusal ?? say('Refusal')),
            )}
            {plain(one.text)}
          </div>
        );
      case 'media':
        return file(one.reference, key);
      case 'address':
        return (
          <Address
            key={key}
            address={one.address}
            label={labels?.address ?? say('Outside address, not loaded:')}
          />
        );
      case 'inline':
        return (
          <p key={key} className={mutedText}>
            {labels?.inline?.(one.media) ??
              say('A file held inside the body, not shown ({{type}})', { type: one.media })}
          </p>
        );
      case 'call':
        return (
          <div key={key} className="flex min-w-0 flex-col gap-1">
            <p className={cn(wrap, 'font-semibold')}>
              {labels?.call?.(one.name.slice(0, 200)) ??
                say('Tool call: {{name}}', { name: one.name.slice(0, 200) })}{' '}
              <bdi className={mutedText}>{one.id.slice(0, 100)}</bdi>
            </p>
            {json(one.args ?? {}, one.name.slice(0, 200))}
          </div>
        );
      case 'result':
        return (
          <div key={key} className="flex min-w-0 flex-col gap-1 border-s-2 border-border ps-2">
            <p className={cn(wrap, 'font-semibold')}>
              {labels?.result ?? say('Tool result')}{' '}
              <bdi className={mutedText}>{one.id.slice(0, 100)}</bdi>
              {one.error && <span className="text-danger"> {labels?.failed ?? say('Failed')}</span>}
            </p>
            {parts(one.parts)}
          </div>
        );
      case 'json':
        return <div key={key}>{json(one.value)}</div>;
    }
  };
  const more = () => note(labels?.more ?? say('There is more. See the raw JSON.'));
  const parts = (list: Part[]) => (
    <>
      {list.slice(0, PARTS).map(part)}
      {list.length > PARTS && more()}
    </>
  );

  const placed = new Set<string>();
  const collect = (list: Part[]) => {
    for (const one of list) {
      if (one.type === 'media') placed.add(one.reference);
      else if (one.type === 'result') collect(one.parts);
    }
  };
  turns.forEach((turn: Turn) => collect(turn.parts));
  const others = media.filter((one) => !placed.has(one)).slice(0, FILES);

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <Switch label={labels?.raw ?? say('Raw JSON')} checked={raw} onCheckedChange={setRaw} />
      {raw ? (
        <>
          {input && json(input, labels?.input ?? say('Input'))}
          {output && json(output, labels?.output ?? say('Output'))}
        </>
      ) : (
        <>
          {turns.length === 0 && others.length === 0 && note(labels?.empty ?? say('No content'))}
          {from > 0 &&
            note(
              labels?.earlier?.(from) ??
                say('Turns shown above and not repeated: {{from}}', { from }),
            )}
          <ol className="flex min-w-0 flex-col gap-3">
            {turns.slice(from, from + TURNS).map((turn, index) => {
              const role = turn.role.slice(0, 40);
              return (
                <li
                  key={index}
                  data-role={role}
                  className="flex min-w-0 flex-col gap-2 border-b border-border pb-3 last:border-0 last:pb-0"
                >
                  {role && (
                    <p className="text-small font-semibold text-text-muted">
                      {labels?.role?.(role) ?? role}
                    </p>
                  )}
                  {parts(turn.parts)}
                </li>
              );
            })}
          </ol>
          {turns.length > from + TURNS && more()}
          {others.length > 0 && (
            <div className="flex min-w-0 flex-col gap-2">
              <p className="font-semibold">{labels?.files ?? say('Files')}</p>
              {others.map((reference, index) => file(reference, index))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
