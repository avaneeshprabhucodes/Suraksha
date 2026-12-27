import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useEffect } from "react";
import { Linking, Pressable, ScrollView, Text, View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withRepeat, withTiming } from "react-native-reanimated";

import { Toggle } from "@/components/native";
import { useTabScreenStyle } from "@/lib/screen";
import { useStore } from "@/lib/store";
import { symbolProps } from "@/lib/symbols";
import { useThemeColors } from "@/lib/theme";

const helplines = [
  { label: "Emergency", number: "112" },
  { label: "Women", number: "1091" },
  { label: "Police", number: "100" },
];

export default function HomeScreen() {
  const c = useThemeColors();
  const pad = useTabScreenStyle();
  const store = useStore();
  const pulse = useSharedValue(0);

  useEffect(() => {
    pulse.value = withRepeat(withTiming(1, { duration: 1800 }), -1, false);
  }, [pulse]);
  const halo = useAnimatedStyle(() => ({ transform: [{ scale: 1 + pulse.value * 0.22 }], opacity: 0.22 * (1 - pulse.value) }));

  return (
    <ScrollView className="flex-1 bg-background" contentContainerStyle={pad}>
      <View className="flex-row items-center gap-item">
        <View className="flex-1">
          <Text className="text-[15px] text-muted-foreground">Hey{store.name ? "," : ""}</Text>
          <Text className="text-[28px] font-bold text-foreground" style={{ lineHeight: 34 }} numberOfLines={1}>
            {store.name || "You're not alone"}
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Profile and settings"
          onPress={() => router.push("/profile")}
          className="h-[44px] w-[44px] items-center justify-center rounded-full bg-card active:opacity-70"
        >
          <SymbolView {...symbolProps("person.fill")} size={22} tintColor={c.foreground} />
        </Pressable>
      </View>

      <View className="mt-group items-center">
        <Text className="text-center text-[15px] text-muted-foreground">Help is one tap away.</Text>
        <Text className="text-center text-[15px] text-muted-foreground">
          Press <Text className="font-bold text-primary">SOS</Text> to alert your circle.
        </Text>
        <View className="mt-group items-center justify-center" style={{ width: 280, height: 280 }}>
          <Animated.View style={[{ position: "absolute", width: 230, height: 230, borderRadius: 115, backgroundColor: c.primary }, halo]} />
          <View className="absolute rounded-full bg-primary/10" style={{ width: 270, height: 270 }} />
          <View className="absolute rounded-full bg-primary/20" style={{ width: 234, height: 234 }} />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="SOS. Start emergency mode"
            onPress={() => router.push("/sos")}
            className="items-center justify-center rounded-full bg-primary active:opacity-90"
            style={{ width: 196, height: 196, boxShadow: "0 12px 28px rgba(224,36,43,0.4)" }}
          >
            <Text className="text-[44px] font-extrabold text-primary-foreground" style={{ lineHeight: 52, letterSpacing: 1 }}>
              SOS
            </Text>
          </Pressable>
        </View>
      </View>

      {store.loaded && store.contacts.length === 0 ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push("/contact-new")}
          className="mt-group min-h-[64px] flex-row items-center gap-item rounded-card bg-primary/10 p-inset active:opacity-80"
        >
          <SymbolView {...symbolProps("person.badge.plus")} size={26} tintColor={c.primary} />
          <View className="flex-1">
            <Text className="text-[17px] font-semibold text-foreground">Add a trusted contact</Text>
            <Text className="text-[15px] text-muted-foreground">SOS has no one to alert yet.</Text>
          </View>
          <SymbolView {...symbolProps("chevron.right")} size={16} tintColor={c.mutedForeground} />
        </Pressable>
      ) : (
        <View className="mt-group rounded-card bg-card p-inset">
          <Toggle
            label="Share my location in SOS"
            detail={`${store.contacts.length} contact${store.contacts.length === 1 ? "" : "s"} in your circle`}
            value={store.shareLocation}
            onChange={(v) => store.update({ shareLocation: v })}
          />
        </View>
      )}

      <Text className="mt-group text-[13px] font-semibold uppercase text-muted-foreground">Call for help</Text>
      <View className="mt-item flex-row gap-item">
        {helplines.map((h) => (
          <Pressable
            key={h.number}
            accessibilityRole="button"
            accessibilityLabel={`Call ${h.label} ${h.number}`}
            onPress={() => Linking.openURL(`tel:${h.number}`).catch(() => {})}
            className="min-h-[76px] flex-1 justify-center rounded-card bg-card p-item active:opacity-80"
          >
            <Text className="text-[22px] font-bold text-primary">{h.number}</Text>
            <Text className="text-[13px] text-muted-foreground" numberOfLines={1}>
              {h.label}
            </Text>
          </Pressable>
        ))}
      </View>
    </ScrollView>
  );
}
