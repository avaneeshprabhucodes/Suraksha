import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { configureNative } from "@/components/NativeSync";
import { Toggle } from "@/components/native";
import { Input } from "@/components/ui/Input";
import { useToast } from "@/components/ui/Toast";
import { call, deleteAccount, registerPush } from "@/lib/api";
import { languages } from "@/lib/i18n";
import { readable } from "@/lib/layout";
import { currentFix } from "@/lib/location";
import { askSosPermissions, native } from "@/lib/native";
import { useStore } from "@/lib/store";

type Place = { id: number; name: string };

export default function Safety() {
  const s = useStore();
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const [places, setPlaces] = useState<Place[]>([]);
  const [name, setName] = useState("");
  const [sure, setSure] = useState(false);
  const run = (job: () => Promise<unknown>) => job().catch((e: Error) => toast.show({ message: e.message }));
  const load = () => call("/places", undefined, "GET").then(setPlaces).catch(() => {});
  useEffect(() => { load(); }, []);

  const button = (label: string, press: () => void, on = false) => (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: on }} onPress={press} className={`min-h-[44px] items-center justify-center rounded-control px-4 ${on ? "bg-primary" : "bg-secondary"}`}>
      <Text className={`text-[15px] font-semibold ${on ? "text-primary-foreground" : "text-foreground"}`}>{label}</Text>
    </Pressable>
  );
  const head = (t: string) => <Text className="mt-group text-[13px] font-semibold uppercase text-muted-foreground">{t}</Text>;
  const choice = <K extends "sensitivity" | "offLimit" | "offSecs" | "stillSecs">(key: K, options: [string, number][]) => (
    <View className="flex-row gap-stack">
      {options.map(([label, v]) => <View key={label} className="flex-1">{button(label, () => s.update({ [key]: v }), s[key] === v)}</View>)}
    </View>
  );

  return (
    <ScrollView className="flex-1 bg-background" keyboardShouldPersistTaps="handled" contentContainerStyle={{ ...readable, gap: 8, paddingHorizontal: 20, paddingTop: insets.top + 8, paddingBottom: insets.bottom + 32 }}>
      {button("‹ Back", () => router.back())}
      {native ? (
        <>
          {head("Background protection")}
          <Toggle label="Keep watching" detail="Shake, widget, tile and lock-screen SOS" value={s.protection}
            onChange={(v) => run(async () => {
              if (v && !(await askSosPermissions())) throw new Error("Location and SMS permission are needed");
              s.update({ protection: v });
              if (!v) native?.protect(false);
            })} />
          <Toggle label="Power button" detail="Press 4 times within 3 seconds" value={s.power} onChange={(v) => s.update({ power: v })} />
          <Text className="text-foreground">Shake force needed</Text>
          {choice("sensitivity", [["Light", 1.8], ["Medium", 2.3], ["Hard", 2.8]])}
          <Toggle label="Test mode" detail="Alerts go only to your own number" value={s.testMode} onChange={(v) => s.update({ testMode: v })} />
          <Input accessibilityLabel="Your phone number" placeholder="Your phone number" keyboardType="phone-pad" value={s.myPhone} onChangeText={(t) => s.update({ myPhone: t })} />
          {button("Apply now", () => run(() => configureNative(s)))}
        </>
      ) : <Text className="text-muted-foreground">Background SOS needs the Android development build.</Text>}

      {button("Open emergency mode (to end an alert)", () => router.push("/sos"))}

      {head("Privacy")}
      <Input accessibilityLabel="Calculator code" placeholder="Calculator code (digits)" keyboardType="number-pad" value={s.disguiseCode} onChangeText={(t) => s.update({ disguiseCode: t.replace(/\D/g, ""), disguise: false })} />
      <Toggle label="Disguise as calculator" detail="Code then = opens. Code, 9, then = sends a silent SOS" value={s.disguise}
        onChange={(v) => (v && s.disguiseCode.length < 4 ? toast.show({ message: "Set a code of 4 digits or more first" }) : s.update({ disguise: v }))} />
      <Toggle label="Fingerprint or face lock" detail="Uses your phone's screen lock" value={s.biometric}
        onChange={(v) => run(async () => {
          const auth = require("expo-local-authentication") as typeof import("expo-local-authentication");
          if (v && !(await auth.authenticateAsync({ promptMessage: "Confirm" })).success) return;
          s.update({ biometric: v });
        })} />

      {head("Language (emergency screen)")}
      <View className="flex-row gap-stack">
        {(Object.keys(languages) as (keyof typeof languages)[]).map((k) => <View key={k} className="flex-1">{button(languages[k], () => s.update({ lang: k }), s.lang === k)}</View>)}
      </View>

      {head("Trip check-in")}
      <Text className="text-foreground">Off route by</Text>
      {choice("offLimit", [["150 m", 150], ["300 m", 300], ["600 m", 600]])}
      <Text className="text-foreground">For longer than</Text>
      {choice("offSecs", [["1 min", 60], ["2 min", 120], ["5 min", 300]])}
      <Text className="text-foreground">Or stopped for</Text>
      {choice("stillSecs", [["3 min", 180], ["5 min", 300], ["10 min", 600]])}

      {head("Safe places (arrival and departure alerts)")}
      {places.map((p) => <View key={p.id}>{button(`Remove ${p.name}`, () => run(() => call(`/places/${p.id}`, undefined, "DELETE").then(load)))}</View>)}
      <Input accessibilityLabel="Place name" placeholder="Name this spot (Home, College)" value={name} onChangeText={setName} maxLength={40} />
      {button("Add where I am now", () => run(async () => {
        const here = await currentFix();
        if (!here || !name.trim()) throw new Error("Turn on location and enter a name");
        await call("/places", { name: name.trim(), lat: here.lat, lon: here.lon });
        setName("");
        await load();
      }))}

      {head("Account")}
      {button("Get alerts from people who trust me", () => run(registerPush))}
      {button(sure ? "Tap again to delete for good" : "Delete my account", () => (sure ? run(async () => {
        await deleteAccount();
        native?.protect(false);
        s.update({ protection: false, contacts: [] });
        setSure(false);
      }) : setSure(true)))}
    </ScrollView>
  );
}
