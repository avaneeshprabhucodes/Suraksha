import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";

const KEY = "suraksha.pin";

type Secure = { getItemAsync(k: string): Promise<string | null>; setItemAsync(k: string, v: string): Promise<void>; deleteItemAsync(k: string): Promise<void> };

// The PIN lives in the phone's secure storage; the web preview has none, so it falls back to plain storage there.
function secure(): Secure | null {
  if (Platform.OS === "web") return null;
  try {
    return require("expo-secure-store") as Secure;
  } catch {
    return null;
  }
}

export async function getPin(): Promise<string | null> {
  const s = secure();
  try {
    return s ? await s.getItemAsync(KEY) : await AsyncStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export async function setPin(pin: string | null): Promise<void> {
  const s = secure();
  if (pin === null) return s ? s.deleteItemAsync(KEY) : AsyncStorage.removeItem(KEY);
  return s ? s.setItemAsync(KEY, pin) : AsyncStorage.setItem(KEY, pin);
}

export const isValidPin = (pin: string) => /^\d{4}$/.test(pin);
