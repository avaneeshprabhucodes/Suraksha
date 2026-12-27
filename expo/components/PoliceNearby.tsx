import { Linking, Pressable, Text, View } from "react-native";

import stations from "@/lib/police.json";
import type { Fix } from "@/lib/location";

const km = (a: Fix, b: { lat: number; lon: number }) => Math.hypot((a.lat - b.lat) * 110.54, (a.lon - b.lon) * 108.5);
const open = (url: string) => Linking.openURL(url).catch(() => {});

export function PoliceNearby({ fix }: { fix: Fix | null }) {
  const near = fix ? stations.map((s) => ({ ...s, d: km(fix, s) })).sort((a, b) => a.d - b.d).slice(0, 3) : [];
  return (
    <View className="gap-item px-margin pt-group">
      <Pressable accessibilityRole="button" onPress={() => open("tel:1091")} className="min-h-[52px] items-center justify-center rounded-full bg-secondary">
        <Text className="text-[17px] font-semibold text-foreground">Call women helpline 1091</Text>
      </Pressable>
      {near.length > 0 && near[0]!.d < 25 ? (
        <View className="rounded-card bg-card p-inset">
          <Text className="text-[17px] font-bold text-foreground">Nearest police stations</Text>
          {near.map((s) => (
            <View key={`${s.lat},${s.lon}`} className="pt-item">
              <Text className="text-[15px] text-foreground">{s.name} · {s.d.toFixed(1)} km in a straight line</Text>
              <View className="flex-row gap-group">
                <Pressable accessibilityRole="link" className="min-h-[44px] justify-center" onPress={() => open(`https://www.google.com/maps/dir/?api=1&destination=${s.lat},${s.lon}`)}>
                  <Text className="text-[15px] font-semibold text-primary">Directions</Text>
                </Pressable>
                {s.phone ? (
                  <Pressable accessibilityRole="button" className="min-h-[44px] justify-center" onPress={() => open(`tel:${s.phone.split(";")[0]}`)}>
                    <Text className="text-[15px] font-semibold text-primary">Call</Text>
                  </Pressable>
                ) : null}
              </View>
            </View>
          ))}
          <Text className="text-[13px] text-muted-foreground">© OpenStreetMap contributors (ODbL)</Text>
        </View>
      ) : null}
    </View>
  );
}
