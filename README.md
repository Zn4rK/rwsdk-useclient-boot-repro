# rwsdk dev: `forceClientPaths` node_modules `"use client"` module crashes boot / poisons `.vite`

Minimal reproduction for **[redwoodjs/sdk#1231](https://github.com/redwoodjs/sdk/issues/1231)** — pure rwsdk, no app framework.

- `rwsdk@1.2.12`, `@cloudflare/vite-plugin@1.40.2`, `vite@7.3.5`, react `19.2.6`.

## The conditions (the only thing this app adds to the starter)

1. A `"use client"` module that lives in **`node_modules`** — `use-client-glue/client.js`. It's installed from a committed tarball (`use-client-glue-1.0.0.tgz`) so it's a **real `node_modules` directory**, not a symlinked workspace package that Vite would skip optimizing. (Stand-in for any third-party client glue — e.g. a data-layer hydrator.)
2. It's reached **only through a virtual module** (`virtual:repro-route` in `vite.config.mts`). rwsdk's directive scan is esbuild-based and can't traverse virtual modules, so the `"use client"` module is invisible to the scan — which is why it's registered with **`forceClientPaths`** (`vite.config.mts`).
3. A **Durable Object** is exported from the worker (`src/worker.tsx`). Its presence is what makes `@cloudflare/vite-plugin` run its boot-time export-types probe, which evaluates the worker entry — and thus the `"use client"` glue.

That's it. `worker.tsx` renders the virtual route; `vite.config.mts` registers the glue via `forceClientPaths`.

## What it shows

### 1. The mechanism (`forceClientPaths` → vendor barrel)

```bash
npm install
npm run dev
```

On a clean `.vite`, rwsdk writes the use-client **vendor barrel** after the directive scan, and the dep-optimizer rebuilds it populated:

```
node_modules/.vite/deps_ssr/rwsdk___vendor_client_barrel.js
  →  export default { "/node_modules/use-client-glue/client.js": client_exports }
```

So a small app **self-heals** and serves `200`. (The live cold-boot race — where the probe evaluates the glue before the scan writes the barrel — is timing-dependent, and in a small app the scan usually wins. The deterministic defect below does not depend on winning that race.)

### 2. The durable defect — `getConfigHash` doesn't cover the barrel (issue point #2)

The barrel is in `optimizeDeps.include`, but its contents are written by `writeFileSync` **outside Vite's module graph**, and `getConfigHash` doesn't include them. So if the prebundle ever captures the **empty** barrel (which happens when the export-types probe prebundles it during the cold-boot pre-scan window), that empty prebundle is reused on every boot — `"Hash is consistent. Skipping."` — until `node_modules/.vite` is deleted by hand.

This reproduces that defect **deterministically**, by emptying the already-built barrel prebundle without touching the optimizer hash:

```bash
npm run dev          # build the populated prebundle, load http://localhost:5173/ once, then Ctrl-C
npm run poison       # empties .vite/deps*/rwsdk___vendor_client_barrel.js (optimizer hash left intact)
npm run dev          # does NOT re-optimize — reuses the stale prebundle and crashes the boot:
```

```
error when starting dev server:
TypeError: Cannot read properties of undefined (reading 'ClientWidget')
```

(That's `registerClientReference` reading an export off an empty prebundled module — the second failure mode in the issue. The `No module found … for "use client"` variant is the same root cause when the lookup id is absent rather than the module empty.)

If `getConfigHash` covered the barrel / `clientFiles` membership, the last step would re-optimize and recover instead of reusing the poisoned prebundle.

## Files of interest

- `vite.config.mts` — `forceClientPaths` + the virtual route that reaches the `node_modules` `"use client"` module.
- `src/worker.tsx` — the virtual route is the page; the exported Durable Object drives the export-types probe.
- `vendor/use-client-glue/` — source of the vendored `"use client"` package (packed into `use-client-glue-1.0.0.tgz`).
- `scripts/poison-prebundle.mjs` — empties the barrel prebundle to demonstrate the `getConfigHash` gap.
