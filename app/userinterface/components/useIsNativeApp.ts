"use client";

import { useSyncExternalStore } from "react";

type CapacitorWindow = Window & { Capacitor?: { isNativePlatform?: () => boolean } };

const subscribe = () => () => {};
const getSnapshot = () => !!(window as CapacitorWindow).Capacitor?.isNativePlatform?.();
const getServerSnapshot = () => false;

// True only inside the Capacitor iOS/Android app. Always false on the server and
// during hydration, so the server HTML and the first browser render always match.
export function useIsNativeApp() {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
