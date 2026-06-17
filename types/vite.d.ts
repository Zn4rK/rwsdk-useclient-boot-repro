declare module "*?url" {
  const result: string;
  export default result;
}

declare module "virtual:repro-route" {
  import type { ComponentType } from "react";
  const ReproPage: ComponentType;
  export default ReproPage;
}
