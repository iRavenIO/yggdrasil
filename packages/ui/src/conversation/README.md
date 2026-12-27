# Conversation

The content of a model call as turns, for the doors `openai_chat`, `anthropic_messages` and `openai_responses`.

- `parse.ts`: reads requests, answers and streams. What it cannot read is kept as JSON.
- `Conversation.tsx`: shows the turns, with a switch to raw JSON. `from` leaves out turns shown elsewhere and says how many.
- `fixtures/`: made-up bodies after the public formats.
- `Conversation.test.tsx`, `Conversation.stories.tsx`.

All of it is hostile input: text stays text, no Markdown, no HTML; only `http` and `https` addresses are links; nothing outside is loaded. It shows at most 200 turns, 50 parts a turn and 20,000 characters a text.

Depends on `../json-view`, `../media-view`, `../switch`. Test: `npx vitest run packages/ui/src/conversation`.
