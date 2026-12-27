# Descriptions of the APIs

A pinned copy of each product's `openapi.yaml`. `SOURCES` names the commit of each copy.

`node scripts/gen-api.mjs --from <folder>` copies what each product has committed, from a folder that holds the clones of the products, and makes the types in `apps/console/src/api/generated`. `npm run check:api` fails when the types do not match the copies. Do not edit the copies by hand.
