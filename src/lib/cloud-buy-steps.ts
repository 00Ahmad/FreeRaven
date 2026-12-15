import type { CloudAddView } from "@/lib/cloud-plan";

export const BUY_STEP_COUNT = 4;

export function buyStep(view: CloudAddView): number | null {
  switch (view.kind) {
    case "offer": return 1;
    case "sign-in": case "signing-in": return 2;
    case "waiting": return view.browser === "signin" ? 2 : 3;
    case "starting": case "ready": case "team-starting": case "team-ready": return 4;
    default: return null;
  }
}

export function extraCloudStep(kind: string): number | null {
  switch (kind) {
    case "choose": return 1;
    case "name": return 2;
    case "waiting": return 3;
    case "starting": case "ready": return 4;
    default: return null;
  }
}
