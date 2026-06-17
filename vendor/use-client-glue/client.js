"use client";
// A 'use client' module living in node_modules. The app reaches it only through
// a virtual module (opaque to rwsdk's directive scan), so it's registered with
// `forceClientPaths`. Evaluating it on the worker before the scan has written
// the use-client vendor barrel is what triggers the boot crash.
export function ClientWidget() {
  return null;
}
