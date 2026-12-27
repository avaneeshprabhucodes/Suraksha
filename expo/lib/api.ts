import AsyncStorage from "@react-native-async-storage/async-storage";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

import { currentFix, lastFix } from "@/lib/location";
import { cleanPhone } from "@/lib/screen";
import type { Contact } from "@/lib/store";

const URL = process.env.EXPO_PUBLIC_API_URL ?? "";
const web = Platform.OS === "web";
export const serverUrl = URL;
export const getToken = () => (web ? AsyncStorage.getItem("token") : SecureStore.getItemAsync("token"));
const setToken = (t: string) => (web ? AsyncStorage.setItem("token", t) : SecureStore.setItemAsync("token", t));
export const intl = (p: string) => {
  const n = cleanPhone(p);
  return n.startsWith("+") ? n : `+91${n.slice(-10)}`;
};

export async function call(path: string, body?: object, method = "POST") {
  if (!URL) throw new Error("Server address not set");
  const token = await getToken();
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), 10000);
  try {
    const r = await fetch(URL + path, {
      method,
      signal: stop.signal,
      headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: method === "GET" || method === "DELETE" ? undefined : JSON.stringify(body ?? {}),
    });
    if (!r.ok) throw new Error(((await r.json().catch(() => ({}))) as { detail?: string }).detail ?? "Server error");
    return await r.json();
  } finally {
    clearTimeout(timer);
  }
}

export type Route = { kind: string; km: number; minutes: number; score: number; path: [number, number][]; segment_scores: number[]; why: string[] };
export async function registerPush() {
  const N = require("expo-notifications") as typeof import("expo-notifications");
  if (!(await N.requestPermissionsAsync()).granted) throw new Error("Notifications are turned off");
  await call("/push", { token: (await N.getExpoPushTokenAsync()).data });
}
export async function deleteAccount() {
  await call("/me", undefined, "DELETE");
  await (web ? AsyncStorage.removeItem("token") : SecureStore.deleteItemAsync("token"));
}
export async function getRoutes(from: { lat: number; lon: number }, to: { lat: number; lon: number }, when: string): Promise<Route[]> {
  if (!URL) throw new Error("Server address not set");
  const stop = new AbortController();
  setTimeout(() => stop.abort(), 30000);
  const r = await fetch(`${URL}/routes?lat1=${from.lat}&lon1=${from.lon}&lat2=${to.lat}&lon2=${to.lon}&when=${when}`, { signal: stop.signal }).catch(() => {
    throw new Error("Can't reach the server. Check it is running and the address is right.");
  });
  if (!r.ok) throw new Error(((await r.json().catch(() => ({}))) as { detail?: string }).detail ?? "Server error");
  return (await r.json()).routes;
}

export const sendCode = (phone: string) => call("/auth/start", { phone: intl(phone) });
export async function verifyCode(phone: string, code: string) {
  await setToken((await call("/auth/verify", { phone: intl(phone), code })).token);
}
export async function syncContacts(contacts: Contact[]) {
  for (const c of contacts) await call("/contacts", { name: c.name, phone: intl(c.phone) });
}

let timer: ReturnType<typeof setInterval> | undefined;
/** Sends the alert from the server, then keeps sending location. Throws if no contact was told. */
export async function startSos(silent: boolean, share: boolean) {
  const fix = share ? ((await lastFix()) ?? (await currentFix())) : null;
  const a = await call("/alerts", { silent, lat: fix?.lat, lon: fix?.lon });
  await AsyncStorage.setItem("alert", String(a.id));
  clearInterval(timer);
  if (share)
    timer = setInterval(async () => {
      const now = await currentFix();
      if (now) await call(`/alerts/${a.id}/ping`, { lat: now.lat, lon: now.lon }).catch(() => {});
    }, 10000);
  if (a.notified === 0) throw new Error("No confirmed contact was reached");
}
export async function endSos() {
  clearInterval(timer);
  const id = await AsyncStorage.getItem("alert");
  if (!id) return;
  await call(`/alerts/${id}/end`, {});
  await AsyncStorage.removeItem("alert");
}
