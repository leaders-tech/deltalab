/*
This file gives React panels the latest lab snapshot (is the ball held, swinging, what the protractor shows).
Edit this file when panels need the snapshot in another way.
Do not copy this file. Use this hook in every panel that reads the engine.
*/

import { useEffect, useState } from "react";
import type { LabEngine, Snapshot } from "./engine";

export function useSnapshot(engine: LabEngine | null): Snapshot | null {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  useEffect(() => {
    if (!engine) return;
    return engine.subscribe(setSnapshot);
  }, [engine]);
  return snapshot;
}
