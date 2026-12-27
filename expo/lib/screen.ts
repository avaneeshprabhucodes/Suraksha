import { Platform } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useTabBarClearance } from "@/components/floating-tab-bar";

import { readable } from "./layout";

/** Padding for a tab screen's scroll content: the native tab bar insets iOS itself. */
export function useTabScreenStyle() {
  const insets = useSafeAreaInsets();
  const clearance = useTabBarClearance();
  return {
    ...readable,
    paddingTop: (Platform.OS === "ios" ? 0 : insets.top) + 16,
    paddingBottom: Platform.OS === "web" ? clearance : 32,
    paddingHorizontal: 20,
  } as const;
}

export function timeAgo(at: number): string {
  const m = Math.max(1, Math.round((Date.now() - at) / 60000));
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  return d === 1 ? "Yesterday" : `${d} days ago`;
}

export const cleanPhone = (raw: string) => raw.replace(/[^\d+]/g, "");
