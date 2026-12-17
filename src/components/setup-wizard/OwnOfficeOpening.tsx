import { useState, type ReactNode } from "react";
import { StartingServer } from "./StartingServer";

/** The desktop app's own page while its office has no session yet (a new office's server still starting and signing in): a
 * plain wizard-styled splash until it is ready, never the pairing page. Only when the server does not come up does it offer
 * trying again, or `other` (the pairing page). */
export function OwnOfficeOpening({ other }: { other: ReactNode }) {
  const [showOther, setShowOther] = useState(false);
  if (showOther) return <>{other}</>;
  return <StartingServer onOther={() => setShowOther(true)} onReady={() => location.replace("/")} />;
}
