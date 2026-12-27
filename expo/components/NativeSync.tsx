import { useEffect } from "react";

import { getToken, intl, serverUrl } from "@/lib/api";
import { native } from "@/lib/native";
import { useStore } from "@/lib/store";

export async function configureNative(s: ReturnType<typeof useStore>) {
  if (!native) return;
  native.configure(JSON.stringify({
    name: s.name, contacts: s.contacts.map((c) => intl(c.phone)), url: serverUrl, token: (await getToken()) ?? "",
    silent: s.silent, shake: s.shake, power: s.power, g: s.sensitivity, testMode: s.testMode, self: s.myPhone ? intl(s.myPhone) : "",
  }));
  if (s.protection) native.protect(true);
}

/** Keeps the background service's copy of the settings current. */
export function NativeSync() {
  const s = useStore();
  useEffect(() => {
    if (s.loaded) configureNative(s).catch(() => {});
  }, [s.loaded, s.name, s.contacts, s.silent, s.shake, s.power, s.sensitivity, s.testMode, s.myPhone, s.protection]);
  return null;
}
