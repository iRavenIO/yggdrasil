# serve

The program of the front end containers: it serves built pages on a public listener, and health and mail templates on an internal one. The console uses it with the base path `/console/`, the portal (draupnir) with `/`.

## Files

| File | What it holds |
|---|---|
| `main.go` | flags, the two listeners, time limits, the clean stop |
| `site.go` | the paths, the headers, the one log line per request |
| `policy.go` | the content security policy and the read of the brand |
| `mail.go` | `/_mail/` |
| `main_test.go` | the tests |

## Run

From this folder, after `npm run build` at the root:

```sh
GOWORK=off go run . -files=../apps/console/dist -base=/console/ -listen=127.0.0.1:8080 -internal=127.0.0.1:8081
```

Other flags: `-mail` (folder that `build-mail.mjs` wrote), `-frame-preview` (the one path this origin may frame), `-odin` (internal address of Odin, for the logo), `-brand-every`.

## Depends on

The Go standard library only. It imports nothing of Odin.

## Rules

- Nothing outside the folder of files is served: no `..`, encoded slash, backslash, dot file, source map, link that leaves it, or directory listing.
- `/_mail/`, `/healthz` and `/readyz` are never on the public listener; the pages are never on the internal one.
- Every answer has the headers. Only a checked https origin (http for `localhost` and `127.0.0.1`) of the logo enters the policy; a bad or missing answer of Odin keeps the last good one.
- A log line names the kind of request, never the path or the query.

## Test

```sh
GOWORK=off go test -race -count=1 ./...
```
