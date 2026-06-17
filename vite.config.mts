import { createRequire } from "node:module";
import { defineConfig, type Plugin } from "vite";
import { redwood } from "rwsdk/vite";
import { cloudflare } from "@cloudflare/vite-plugin";

const require = createRequire(import.meta.url);

// Absolute path to the `"use client"` module that lives in node_modules.
// (`use-client-glue` is installed from a committed tarball, so it's a REAL
// node_modules dir — not a symlinked workspace package that Vite would skip.)
const CLIENT_GLUE = require.resolve("use-client-glue/client");

// A virtual module that renders the node_modules `"use client"` component.
// rwsdk's directive scan is esbuild-based and CANNOT traverse virtual modules,
// so the `"use client"` module reached through here is invisible to the scan —
// which is exactly why a real app registers it with `forceClientPaths`.
const VIRTUAL_ID = "virtual:repro-route";
function reproRoutePlugin(): Plugin {
  const resolved = "\0" + VIRTUAL_ID;
  return {
    name: "repro:virtual-route",
    resolveId(id) {
      if (id === VIRTUAL_ID) return resolved;
    },
    load(id) {
      if (id === resolved) {
        return [
          `import { createElement } from "react";`,
          `import { ClientWidget } from "use-client-glue/client";`,
          `export default function ReproPage() {`,
          `  return createElement(ClientWidget);`,
          `}`,
        ].join("\n");
      }
    },
  };
}

export default defineConfig({
  plugins: [
    reproRoutePlugin(),
    cloudflare({
      viteEnvironment: { name: "worker" },
    }),
    // The directive scan can't see the `"use client"` glue (it's reached only
    // through the virtual route above), so register it explicitly. This is the
    // condition from redwoodjs/sdk#1231.
    redwood({
      forceClientPaths: [CLIENT_GLUE],
    }),
  ],
});
