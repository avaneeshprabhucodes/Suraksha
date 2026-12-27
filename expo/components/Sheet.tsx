import { router } from "expo-router";
import type { ReactNode } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { readable } from "@/lib/layout";

/** A modal form: title, Cancel, the fields, and one action pinned under them. */
export function Sheet({ title, action, onAction, disabled, children }: { title: string; action: string; onAction: () => void; disabled?: boolean; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <ScrollView
        className="flex-1 bg-background"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ ...readable, paddingHorizontal: 20, paddingTop: (Platform.OS === "ios" ? 0 : insets.top) + 12, paddingBottom: insets.bottom + 32 }}
      >
        <View className="min-h-[44px] flex-row items-center justify-between">
          <Text className="flex-1 text-[22px] font-bold text-foreground">{title}</Text>
          <Pressable accessibilityRole="button" onPress={() => router.back()} className="min-h-[44px] min-w-[44px] items-end justify-center active:opacity-60">
            <Text className="text-[17px] text-primary">Cancel</Text>
          </Pressable>
        </View>
        <View className="mt-margin gap-inset">{children}</View>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: !!disabled }}
          disabled={disabled}
          onPress={onAction}
          className={`mt-group min-h-[52px] items-center justify-center rounded-full bg-primary active:opacity-90 ${disabled ? "opacity-40" : ""}`}
        >
          <Text className="text-[17px] font-bold text-primary-foreground">{action}</Text>
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

export function Field({ label, error, children }: { label: string; error?: string; children: ReactNode }) {
  return (
    <View className="gap-stack">
      <Text className="text-[15px] font-semibold text-foreground">{label}</Text>
      {children}
      {error ? <Text className="text-[13px] text-destructive">{error}</Text> : null}
    </View>
  );
}
