import { useCallback, useEffect, useRef, useState } from "react";

import { currentCall } from "./call";
import { isMacPlatform } from "./keyboard-shortcuts";
import type { speechBridge } from "./speech";

type ModifierEvent = Pick<KeyboardEvent, "altKey" | "ctrlKey" | "code" | "repeat">;

export const pushToTalkKeys = () => (isMacPlatform() ? "Control + Option" : "Ctrl + Alt");

export function isPushToTalkPress(event: ModifierEvent): boolean {
  const modifier =
    event.code === "AltLeft" ||
    event.code === "AltRight" ||
    event.code === "ControlLeft" ||
    event.code === "ControlRight";
  return modifier && event.altKey && event.ctrlKey && !event.repeat;
}

export interface PushToTalk {
  active: boolean;
  available: boolean;
  press: () => boolean;
  release: () => void;
}

export function usePushToTalk(targetId: string, bridge: ReturnType<typeof speechBridge>, enabled: boolean, onError: () => void): PushToTalk {
  const [active, setActive] = useState(false);
  const held = useRef(false);
  const enabledRef = useRef(enabled);
  const onErrorRef = useRef(onError);
  enabledRef.current = enabled;
  onErrorRef.current = onError;

  useEffect(() => {
    if (enabled) return;
    held.current = false;
    setActive(false);
  }, [enabled]);

  const press = useCallback(() => {
    if (!bridge?.speechFinish || held.current || !enabledRef.current || currentCall() !== targetId) return false;
    held.current = true;
    setActive(true);
    void bridge.speechStart().catch(() => {
      held.current = false;
      setActive(false);
      onErrorRef.current();
    });
    return true;
  }, [bridge, targetId]);

  const release = useCallback(() => {
    if (!held.current) return;
    held.current = false;
    setActive(false);
    void bridge?.speechFinish?.();
  }, [bridge]);

  useEffect(() => {
    if (!bridge?.speechFinish) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (isPushToTalkPress(event) && press()) event.preventDefault();
    };
    const onKeyUp = (event: KeyboardEvent) => {
      if (!held.current || (event.altKey && event.ctrlKey)) return;
      event.preventDefault();
      release();
    };
    const onBlur = () => release();

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
      held.current = false;
    };
  }, [bridge, press, release]);

  return { active, available: Boolean(bridge?.speechFinish), press, release };
}
