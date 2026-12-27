# The API

How the console talks to the products.

## Files

- `client.ts`: the one client: the token, one renewal at a time, errors, the idempotency key, `apiStream` for a stream, and `apiBytes` for a file, whose bytes never get a type that a browser opens. A body can be sent as it is (`raw`). Only paths of this installation.
- `query.ts`: the React Query client.
- `errors.ts`: the words of an error.
- `health.ts`: which product is down.
- `client.test.ts`: tests of the client.
- `hooks/`: one file per product.
- `generated/`: types made from `../../../../api/*.yaml` by `npm run gen:api`. Do not edit.

## Test

```
npx vitest run apps/console/src/api
```
