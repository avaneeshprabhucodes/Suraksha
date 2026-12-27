import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useEffect, useState } from "react";
import { FlatList, Pressable, Text, View } from "react-native";

import { TileMap } from "@/components/TileMap";
import { call } from "@/lib/api";
import { timeAgo, useTabScreenStyle } from "@/lib/screen";
import { type Report, type ReportCategory, reportCategories, useStore } from "@/lib/store";
import { expoSupabaseAdapter } from "@/lib/supabase/adapter";
import { symbolProps } from "@/lib/symbols";
import { useThemeColors } from "@/lib/theme";

const icons: Record<ReportCategory, Parameters<typeof symbolProps>[0]> = {
  Harassment: "exclamationmark.triangle.fill",
  "Poor lighting": "lightbulb.fill",
  "Isolated area": "eye.slash.fill",
  Stalking: "figure.walk",
  Other: "flag.fill",
};

export default function ReportsScreen() {
  const c = useThemeColors();
  const pad = useTabScreenStyle();
  const store = useStore();
  const [spots, setSpots] = useState<{ lat: number; lon: number; weight: number }[]>([]);
  const [remoteReports, setRemoteReports] = useState<Report[]>([]);
  useEffect(() => {
    call("/heatmap", undefined, "GET").then(setSpots).catch(() => {});
  }, []);
  useEffect(() => {
    if (!expoSupabaseAdapter.isEnabled()) return;
    let active = true;
    (async () => {
      const sess = await expoSupabaseAdapter.auth.getSession();
      if (!active || !sess.enabled || !sess.data) return;
      const res = await expoSupabaseAdapter.reports.listVisible();
      if (!active || !res.enabled) return;
      setRemoteReports(
        res.data.map((r) => ({
          id: r.id,
          category: reportCategories.includes(r.category as ReportCategory) ? (r.category as ReportCategory) : "Other",
          place: r.place,
          note: r.note,
          at: new Date(r.created_at).getTime(),
        })),
      );
    })().catch(() => {});
    return () => {
      active = false;
    };
  }, []);
  const reports = [
    ...remoteReports,
    ...store.reports.filter((local) => !remoteReports.some((r) => r.place === local.place && r.category === local.category)),
  ];
  const hasExamples = store.reports.some((r) => r.example);

  return (
    <FlatList
      className="flex-1 bg-background"
      contentContainerStyle={pad}
      data={reports}
      keyExtractor={(x) => x.id}
      ListHeaderComponent={
        <View className="pb-margin">
          <Text className="text-[34px] font-bold text-foreground" style={{ lineHeight: 40 }}>
            Unsafe spots
          </Text>
          <Text className="mt-inline text-[15px] text-muted-foreground">Anonymous reports from people nearby.</Text>
          {spots.length > 0 ? (
            <View className="mt-margin">
              <Text className="mb-stack text-[15px] text-foreground">{spots.length} hotspots from reviewed reports</Text>
              <TileMap lat={spots[0]!.lat} lon={spots[0]!.lon} zoom={13} height={220} spots={spots} />
            </View>
          ) : null}
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push("/report-new")}
            className="mt-margin min-h-[52px] items-center justify-center rounded-full bg-primary active:opacity-90"
          >
            <Text className="text-[17px] font-bold text-primary-foreground">Report a spot</Text>
          </Pressable>
          {hasExamples ? (
            <View className="mt-margin min-h-[44px] flex-row items-center justify-between">
              <Text className="flex-1 text-[13px] text-muted-foreground">Showing example reports</Text>
              <Pressable accessibilityRole="button" onPress={store.clearExamples} className="min-h-[44px] justify-center active:opacity-60">
                <Text className="text-[15px] font-semibold text-primary">Clear examples</Text>
              </Pressable>
            </View>
          ) : null}
        </View>
      }
      ItemSeparatorComponent={() => <View className="ml-[56px] h-hairline bg-border" />}
      renderItem={({ item }) => (
        <View className="flex-row gap-item py-item">
          <View className="h-[44px] w-[44px] items-center justify-center rounded-full bg-primary/10">
            <SymbolView {...symbolProps(icons[item.category])} size={20} tintColor={c.primary} />
          </View>
          <View className="flex-1">
            <View className="flex-row items-baseline justify-between gap-stack">
              <Text className="flex-1 text-[17px] font-semibold text-foreground">{item.category}</Text>
              <Text className="text-[13px] text-muted-foreground">{timeAgo(item.at)}</Text>
            </View>
            <Text className="text-[15px] text-foreground">{item.place}</Text>
            {item.note ? <Text className="mt-inline text-[15px] text-muted-foreground">{item.note}</Text> : null}
          </View>
        </View>
      )}
      ListEmptyComponent={
        <View className="items-center rounded-card bg-card p-group">
          <Text className="text-center text-[17px] font-semibold text-foreground">No reports yet</Text>
          <Text className="mt-inline text-center text-[15px] text-muted-foreground">Spots you and others report will show here.</Text>
        </View>
      }
    />
  );
}
