import { render, route } from "rwsdk/router";
import { defineApp } from "rwsdk/worker";

import { Document } from "@/app/document";
import { setCommonHeaders } from "@/app/headers";

// The route component comes from a VIRTUAL module that transitively imports a
// node_modules `"use client"` module (registered via forceClientPaths in
// vite.config.mts). Evaluating the worker entry — which @cloudflare/vite-plugin
// does at boot to read export types, before rwsdk's directive scan populates
// the use-client vendor barrel — pulls that `"use client"` module in and throws
// `(ssr) No module found ... for "use client" directive`. See redwoodjs/sdk#1231.
import ReproPage from "virtual:repro-route";

export type AppContext = {};

// A Durable Object export. Its presence is what makes @cloudflare/vite-plugin
// run its boot-time export-types probe (getWorkerEntryExportTypes) — it
// evaluates this worker entry to read the DO's RPC/export types. That eval runs
// the static `import ReproPage from "virtual:repro-route"` above, pulling in the
// node_modules "use client" glue before the directive scan has written the
// vendor barrel → the #1231 crash.
export class ReproDurableObject {
  constructor(
    _state: DurableObjectState,
    _env: unknown,
  ) {}
  async fetch(_request: Request): Promise<Response> {
    return new Response("ok");
  }
}

export default defineApp([
  setCommonHeaders(),
  ({ ctx }) => {
    // setup ctx here
    ctx;
  },
  render(Document, [route("/", ReproPage)]),
]);
