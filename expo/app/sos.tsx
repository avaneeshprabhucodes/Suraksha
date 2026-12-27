import { router } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect, useRef, useState } from "react";
import { KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { PoliceNearby } from "@/components/PoliceNearby";
import { TileMap } from "@/components/TileMap";
import { endSos, getToken, startSos } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { askSosPermissions, native } from "@/lib/native";
import { configureNative } from "@/components/NativeSync";
import { impact, success } from "@/lib/haptics";
import { currentFix, type Fix, lastFix, mapsLink } from "@/lib/location";
import { getPin } from "@/lib/pin";
import { readable } from "@/lib/layout";
import { cleanPhone } from "@/lib/screen";
import { useStore } from "@/lib/store";
import { useThemeColors } from "@/lib/theme";

function smsUrl(numbers: string[], body: string) {
  const to = numbers.join(",");
  return Platform.OS === "ios" ? `sms:/open?addresses=${to}&body=${encodeURIComponent(body)}` : `sms:${to}?body=${encodeURIComponent(body)}`;
}

export default function SosScreen() {
  const c = useThemeColors();
  const insets = useSafeAreaInsets();
  const store = useStore();
  const t = useT();
  const [left, setLeft] = useState(store.countdown ? 5 : 0);
  const active = left <= 0;
  const [fix, setFix] = useState<Fix | null>(null);
  const [locating, setLocating] = useState(true);
  const [pin, setPinValue] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const [entry, setEntry] = useState("");
  const [wrong, setWrong] = useState(false);
  const opened = useRef(false);

  useEffect(() => {
    getPin().then(setPinValue);
  }, []);

  useEffect(() => {
    if (active) return;
    const t = setTimeout(() => {
      impact();
      setLeft((n) => n - 1);
    }, 1000);
    return () => clearTimeout(t);
  }, [left, active]);

  useEffect(() => {
    if (!active) return;
    let alive = true;
    (async () => {
      const cached = await lastFix();
      if (alive && cached) setFix(cached);
      if (store.shareLocation) {
        const now = await currentFix();
        if (alive && now) setFix(now);
      }
      if (alive) setLocating(false);
    })();
    return () => {
      alive = false;
    };
  }, [active, store.shareLocation]);

  const [server, setServer] = useState("");
  useEffect(() => {
    if (!active || !store.loaded) return;
    if (native) {
      let poll: ReturnType<typeof setInterval>;
      (async () => {
        if (!(await askSosPermissions())) return setServer("Allow location and SMS, or text and call below.");
        await configureNative(store);
        native?.sos();
        poll = setInterval(() => {
          const rows = Object.entries(JSON.parse(native?.status() ?? "{}") as Record<string, string>);
          setServer(rows.map(([who, state]) => `${who}: ${state}`).join("\n"));
        }, 2000);
      })();
      return () => clearInterval(poll);
    }
    getToken().then((token) => {
      if (!token) return;
      startSos(false, store.shareLocation)
        .then(() => setServer("Your contacts were sent a server SMS."))
        .catch((e: Error) => setServer(`Server alert problem: ${e.message}. Text or call now.`));
    });
  }, [active, store.loaded, store.shareLocation]);

  const message = () => {
    const who = store.name || "I";
    const where = fix && store.shareLocation ? ` My location: ${mapsLink(fix)}` : "";
    return `SOS from Suraksha: ${who === "I" ? "" : `${who}: `}${t("helpSms")}${where}`;
  };
  const textContacts = () => {
    opened.current = true;
    Linking.openURL(smsUrl(store.contacts.map((x) => cleanPhone(x.phone)), message())).catch(() => {});
  };
  const finish = () => {
    if (native) native.safe(entry);
    else endSos().catch(() => {});
    success();
    router.back();
  };
  const safe = () => {
    if (!pin) return finish();
    setAsking(true);
  };
  const checkPin = (value: string) => {
    setEntry(value);
    setWrong(false);
    if (value.length < 4) return;
    if (value === pin) finish();
    else {
      setWrong(true);
      setEntry("");
    }
  };

  if (!active) {
    return (
      <View className="flex-1 items-center justify-center bg-primary px-margin" style={{ paddingTop: insets.top, paddingBottom: insets.bottom }}>
        <StatusBar style="light" />
        <Text className="text-[17px] text-primary-foreground">{t("startingIn")}</Text>
        <Text className="font-extrabold text-primary-foreground" style={{ fontSize: 160, lineHeight: 190 }}>
          {left}
        </Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => router.back()}
          className="mt-group min-h-[56px] items-center justify-center self-stretch rounded-full bg-background active:opacity-80"
        >
          <Text className="text-[17px] font-bold text-primary">{t("cancel")}</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <StatusBar style="light" />
      <ScrollView
        className="flex-1 bg-background"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ ...readable, paddingBottom: insets.bottom + 32 }}
      >
        <View className="bg-primary px-margin pb-group" style={{ paddingTop: insets.top + 20 }}>
          <Text className="text-[15px] font-semibold text-primary-foreground/80">{t("emergency")}</Text>
          <Text className="text-[34px] font-extrabold text-primary-foreground" style={{ lineHeight: 40 }}>
            {t("getHelp")}
          </Text>
        </View>

        <View className="gap-item px-margin pt-margin">
          {server ? <Text className="text-[15px] font-semibold text-foreground">{server}</Text> : null}
          <Pressable
            accessibilityRole="button"
            onPress={() => Linking.openURL("tel:112").catch(() => {})}
            className="min-h-[64px] items-center justify-center rounded-card bg-primary active:opacity-90"
          >
            <Text className="text-[20px] font-bold text-primary-foreground">{t("call112")}</Text>
          </Pressable>
          {store.contacts.length > 0 ? (
            <Pressable
              accessibilityRole="button"
              onPress={textContacts}
              className="min-h-[64px] items-center justify-center rounded-card bg-foreground active:opacity-90"
            >
              <Text className="text-[17px] font-bold text-background">
                Text {store.contacts.length === 1 ? store.contacts[0]?.name : `my ${store.contacts.length} contacts`}
              </Text>
              <Text className="text-[13px] text-background/70">Opens your messages with the alert written</Text>
            </Pressable>
          ) : (
            <View className="rounded-card bg-card p-inset">
              <Text className="text-[15px] text-muted-foreground">You have no trusted contacts yet, so there is no one to text. Call 112.</Text>
            </View>
          )}
        </View>

        <PoliceNearby fix={fix} />

        <View className="px-margin pt-group">
          <Text className="text-[13px] font-semibold uppercase text-muted-foreground">{t("where")}</Text>
          <View className="mt-item">
            {fix ? (
              <>
                <TileMap lat={fix.lat} lon={fix.lon} />
                <Text className="mt-stack text-[15px] text-foreground" style={{ fontVariant: ["tabular-nums"] }}>
                  {fix.lat.toFixed(5)}, {fix.lon.toFixed(5)}
                </Text>
                <Text className="text-[13px] text-muted-foreground">
                  {store.shareLocation ? "Added to the text to your contacts." : "Location sharing is off, so this is not in the text."}
                </Text>
              </>
            ) : (
              <View className="min-h-[120px] items-center justify-center rounded-card bg-card p-inset">
                <Text className="text-center text-[15px] text-muted-foreground">
                  {locating ? "Finding your location…" : "Location isn't available. Tell your contacts where you are."}
                </Text>
              </View>
            )}
          </View>
        </View>

        <View className="px-margin pt-group">
          {asking ? (
            <View className="rounded-card bg-card p-inset">
              <Text className="text-[17px] font-semibold text-foreground">{t("enterPin")}</Text>
              <TextInput
                autoFocus
                accessibilityLabel="PIN"
                value={entry}
                onChangeText={(t) => checkPin(t.replace(/\D/g, "").slice(0, 4))}
                keyboardType="number-pad"
                secureTextEntry
                maxLength={4}
                placeholder="••••"
                placeholderTextColor={c.mutedForeground}
                className="mt-item min-h-[52px] rounded-control bg-input px-4 text-center text-[22px] text-foreground"
              />
              {wrong ? <Text className="mt-stack text-[15px] text-destructive">That PIN isn't right. Try again.</Text> : null}
            </View>
          ) : (
            <Pressable
              accessibilityRole="button"
              onPress={safe}
              className="min-h-[52px] items-center justify-center rounded-full bg-secondary active:opacity-80"
            >
              <Text className="text-[17px] font-semibold text-foreground">{t("safe")}</Text>
            </Pressable>
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
