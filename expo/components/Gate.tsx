import { usePathname } from "expo-router";
import { type ReactNode, useEffect, useState } from "react";
import { AppState, Pressable, Text, View } from "react-native";

import { native } from "@/lib/native";
import { useStore } from "@/lib/store";

const keys = ["7", "8", "9", "÷", "4", "5", "6", "×", "1", "2", "3", "−", "C", "0", "=", "+"];

/** Disguise (a working calculator) and biometric lock. The SOS screen is never locked. */
export function Gate({ children }: { children: ReactNode }) {
  const s = useStore();
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [entry, setEntry] = useState("");

  useEffect(() => {
    const sub = AppState.addEventListener("change", (x) => x === "background" && setOpen(false));
    return () => sub.remove();
  }, []);
  const unlock = async () => {
    const auth = require("expo-local-authentication") as typeof import("expo-local-authentication");
    if ((await auth.authenticateAsync({ promptMessage: "Unlock" })).success) setOpen(true);
  };

  const locked = s.loaded && !open && path !== "/sos" && (s.disguise || s.biometric);
  const press = (k: string) => {
    if (k === "C") return setEntry("");
    if (k !== "=") return setEntry((e) => e + k);
    // code opens the app; code followed by 9 sends a silent SOS
    if (entry === s.disguiseCode) { setEntry(""); return s.biometric ? void unlock() : setOpen(true); }
    if (entry === `${s.disguiseCode}9`) { native?.sos(); return setEntry("0"); }
    const parts = entry.split(/([÷×−+])/);
    let total = Number(parts[0]);
    for (let i = 1; i < parts.length; i += 2) {
      const n = Number(parts[i + 1]);
      total = parts[i] === "+" ? total + n : parts[i] === "−" ? total - n : parts[i] === "×" ? total * n : total / n;
    }
    setEntry(Number.isFinite(total) ? String(total) : "");
  };

  return (
    <View style={{ flex: 1 }}>
      {children}
      {locked ? (
        <View className="absolute inset-0 justify-end bg-background p-4">
          {s.disguise ? (
            <>
              <Text className="p-4 text-right text-[48px] text-foreground">{entry || "0"}</Text>
              <View className="flex-row flex-wrap">
                {keys.map((k) => (
                  <Pressable key={k} accessibilityRole="button" onPress={() => press(k)} className="h-[72px] w-1/4 items-center justify-center active:bg-secondary">
                    <Text className="text-[28px] text-foreground">{k}</Text>
                  </Pressable>
                ))}
              </View>
            </>
          ) : (
            <Pressable accessibilityRole="button" onPress={unlock} className="min-h-[56px] items-center justify-center rounded-full bg-primary">
              <Text className="text-[17px] font-bold text-primary-foreground">Unlock Suraksha</Text>
            </Pressable>
          )}
        </View>
      ) : null}
    </View>
  );
}
