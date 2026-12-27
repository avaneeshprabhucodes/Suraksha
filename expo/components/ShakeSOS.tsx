import { router, usePathname } from "expo-router";
import { Accelerometer } from "expo-sensors";
import { useEffect } from "react";
import { Platform, Vibration } from "react-native";

import { startSos } from "@/lib/api";
import { native } from "@/lib/native";
import { useStore } from "@/lib/store";

/** Three hard shakes within 1.5 s. Works while the app is open. */
export function ShakeSOS() {
  const { shake, silent, shareLocation, loaded, protection } = useStore();
  const path = usePathname();
  useEffect(() => {
    if (Platform.OS === "web" || !loaded || !shake || (native && protection) || path === "/sos") return;
    let hits: number[] = [];
    let quietUntil = 0;
    Accelerometer.setUpdateInterval(100);
    const sub = Accelerometer.addListener(({ x, y, z }) => {
      const now = Date.now();
      if (now < quietUntil || Math.hypot(x, y, z) < 2.3) return;
      hits = [...hits.filter((t) => now - t < 1500), now];
      if (hits.length < 3) return;
      hits = [];
      quietUntil = now + 15000;
      // A failed silent alert must not go unnoticed: one long buzz.
      if (silent) startSos(true, shareLocation).catch(() => Vibration.vibrate(1500));
      else router.push("/sos");
    });
    return () => sub.remove();
  }, [shake, silent, shareLocation, loaded, path, protection]);
  return null;
}
