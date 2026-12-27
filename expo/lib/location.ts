import AsyncStorage from "@react-native-async-storage/async-storage";

export type Fix = { lat: number; lon: number; accuracy: number | null; at: number };
const KEY = "suraksha.lastFix";

/** The last place the phone knew it was, kept so an SOS still has coordinates without a signal. */
export async function lastFix(): Promise<Fix | null> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Fix) : null;
  } catch {
    return null;
  }
}

/** Asks for location access if needed and returns where the phone is now, or null when it can't tell. */
export async function currentFix(): Promise<Fix | null> {
  try {
    const L = require("expo-location") as typeof import("expo-location");
    const { status } = await L.requestForegroundPermissionsAsync();
    if (status !== "granted") return null;
    const p = await L.getCurrentPositionAsync({ accuracy: L.Accuracy.Balanced });
    const fix: Fix = { lat: p.coords.latitude, lon: p.coords.longitude, accuracy: p.coords.accuracy ?? null, at: Date.now() };
    AsyncStorage.setItem(KEY, JSON.stringify(fix)).catch(() => {});
    return fix;
  } catch {
    return null;
  }
}

export const mapsLink = (f: Fix) => `https://www.openstreetmap.org/?mlat=${f.lat.toFixed(5)}&mlon=${f.lon.toFixed(5)}#map=17/${f.lat.toFixed(5)}/${f.lon.toFixed(5)}`;
