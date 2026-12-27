import { useEffect, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from "react-native";

import { ServerSettings } from "@/components/ServerSettings";
import { SupabaseAccountSection } from "@/components/SupabaseAccountSection";
import { Toggle } from "@/components/native";
import { Input } from "@/components/ui/Input";
import { useToast } from "@/components/ui/Toast";
import { getPin, isValidPin, setPin } from "@/lib/pin";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { readable } from "@/lib/layout";
import { useStore } from "@/lib/store";

export default function ProfileScreen() {
  const insets = useSafeAreaInsets();
  const pad = { ...readable, paddingHorizontal: 20, paddingTop: insets.top + 8, paddingBottom: insets.bottom + 32 };
  const store = useStore();
  const toast = useToast();
  const [hasPin, setHasPin] = useState(false);
  const [pin, setPinText] = useState("");

  useEffect(() => {
    getPin().then((p) => setHasPin(!!p));
  }, []);

  const savePin = async () => {
    if (!isValidPin(pin)) return;
    await setPin(pin);
    setHasPin(true);
    setPinText("");
    toast.show({ message: "PIN saved" });
  };
  const removePin = async () => {
    await setPin(null);
    setHasPin(false);
    toast.show({ message: "PIN removed" });
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <ScrollView className="flex-1 bg-background" contentContainerStyle={pad} keyboardShouldPersistTaps="handled">
        <Pressable
          accessibilityRole="button"
          onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))}
          className="min-h-[44px] justify-center self-start active:opacity-60"
        >
          <Text className="text-[17px] text-primary">‹ Back</Text>
        </Pressable>
        <Text className="text-[34px] font-bold text-foreground" style={{ lineHeight: 40 }}>
          Profile
        </Text>

        <Text className="mt-group text-[13px] font-semibold uppercase text-muted-foreground">Your name</Text>
        <Input
          className="mt-item"
          value={store.name}
          onChangeText={(t) => store.update({ name: t.slice(0, 40) })}
          placeholder="Shown in your SOS text"
          maxLength={40}
          textContentType="givenName"
          autoCapitalize="words"
        />

        <Text className="mt-group text-[13px] font-semibold uppercase text-muted-foreground">SOS</Text>
        <View className="mt-item gap-item rounded-card bg-card p-inset">
          <Toggle
            label="5-second countdown"
            detail="Time to cancel a mistaken tap"
            value={store.countdown}
            onChange={(v) => store.update({ countdown: v })}
          />
          <View className="h-hairline bg-border" />
          <Toggle
            label="Share my location"
            detail="Adds a map link to the SOS text"
            value={store.shareLocation}
            onChange={(v) => store.update({ shareLocation: v })}
          />
        </View>

        <Text className="mt-group text-[13px] font-semibold uppercase text-muted-foreground">Safety PIN</Text>
        <Text className="mt-inline text-[15px] text-muted-foreground">
          {hasPin ? "Ending emergency mode asks for your PIN." : "Set 4 digits so only you can end emergency mode."}
        </Text>
        <View className="mt-item flex-row gap-item">
          <Input
            className="flex-1"
            accessibilityLabel="New PIN"
            value={pin}
            onChangeText={(t) => setPinText(t.replace(/\D/g, "").slice(0, 4))}
            placeholder={hasPin ? "New 4-digit PIN" : "4-digit PIN"}
            keyboardType="number-pad"
            secureTextEntry
            maxLength={4}
          />
          <Pressable
            accessibilityRole="button"
            disabled={!isValidPin(pin)}
            onPress={savePin}
            className={`min-h-[44px] items-center justify-center rounded-control bg-primary px-5 active:opacity-90 ${isValidPin(pin) ? "" : "opacity-40"}`}
          >
            <Text className="text-[17px] font-bold text-primary-foreground">Save</Text>
          </Pressable>
        </View>
        {hasPin ? (
          <Pressable accessibilityRole="button" onPress={removePin} className="mt-stack min-h-[44px] justify-center self-start active:opacity-60">
            <Text className="text-[15px] font-semibold text-primary">Remove PIN</Text>
          </Pressable>
        ) : null}

        <SupabaseAccountSection />
        <ServerSettings />
        <Pressable accessibilityRole="button" onPress={() => router.push("/safety")} className="mt-group min-h-[52px] items-center justify-center rounded-control bg-secondary">
          <Text className="text-[17px] font-semibold text-foreground">Safety and privacy settings</Text>
        </Pressable>

        <Text className="mt-group text-[17px] font-semibold text-foreground">Appearance</Text>
        <View className="mt-item flex-row gap-stack">
          {(["system", "light", "dark"] as const).map((t) => (
            <Pressable
              key={t}
              accessibilityRole="button"
              accessibilityState={{ selected: store.theme === t }}
              onPress={() => store.update({ theme: t })}
              className={`min-h-[44px] flex-1 items-center justify-center rounded-control ${store.theme === t ? "bg-primary" : "bg-secondary"}`}
            >
              <Text className={`text-[15px] font-semibold ${store.theme === t ? "text-primary-foreground" : "text-foreground"}`}>{t[0]!.toUpperCase() + t.slice(1)}</Text>
            </Pressable>
          ))}
        </View>

        <Text className="mt-group text-center text-[22px] font-extrabold text-primary">Suraksha</Text>
        <Text className="mt-inline text-center text-[13px] text-muted-foreground">
          Suraksha supports, and never replaces, emergency services. In danger, call 112.
        </Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
