import AsyncStorage from "@react-native-async-storage/async-storage";
import * as SecureStore from "expo-secure-store";
import { colorScheme } from "nativewind";
import { Platform } from "react-native";
import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useState } from "react";

export type Contact = { id: string; name: string; phone: string };
export type ReportCategory = "Harassment" | "Poor lighting" | "Isolated area" | "Stalking" | "Other";
export const reportCategories: ReportCategory[] = ["Harassment", "Poor lighting", "Isolated area", "Stalking", "Other"];
export type Report = { id: string; category: ReportCategory; place: string; note: string; at: number; example?: boolean };

export const MAX_CONTACTS = 5;

type State = {
  name: string;
  contacts: Contact[];
  reports: Report[];
  countdown: boolean;
  shareLocation: boolean;
  shake: boolean;
  silent: boolean;
  theme: "system" | "light" | "dark";
  protection: boolean; power: boolean; sensitivity: number; testMode: boolean; myPhone: string;
  disguise: boolean; disguiseCode: string; biometric: boolean; lang: "en" | "kn" | "hi";
  offLimit: number; offSecs: number; stillSecs: number;
};

const hour = 3600_000;
const exampleReports = (): Report[] => [
  { id: "ex1", category: "Poor lighting", place: "Underpass near Majestic bus stand", note: "Two street lights out since last week.", at: Date.now() - 5 * hour, example: true },
  { id: "ex2", category: "Harassment", place: "Outside Indiranagar metro, gate B", note: "Group passing comments at people leaving the station after 9 pm.", at: Date.now() - 27 * hour, example: true },
  { id: "ex3", category: "Isolated area", place: "Service road behind Koramangala 5th block", note: "", at: Date.now() - 3 * 24 * hour, example: true },
  { id: "ex4", category: "Stalking", place: "Jayanagar 4th block market lane", note: "Followed for two streets by a man on a bike.", at: Date.now() - 6 * 24 * hour, example: true },
];

const initial: State = { name: "", contacts: [], reports: exampleReports(), countdown: true, shareLocation: true, shake: true, silent: false, theme: "system",
  protection: false, power: false, sensitivity: 2.3, testMode: false, myPhone: "", disguise: false, disguiseCode: "", biometric: false, lang: "en", offLimit: 300, offSecs: 120, stillSecs: 300 };
const KEY = "suraksha.state.v1";
// Contacts are kept in the phone's encrypted store (web preview has none).
const PEOPLE = "suraksha.contacts";
const vault = Platform.OS !== "web";

type Store = State & {
  loaded: boolean;
  update: (patch: Partial<State>) => void;
  addContact: (c: Omit<Contact, "id">) => void;
  removeContact: (id: string) => void;
  addReport: (r: Omit<Report, "id" | "at">) => void;
  clearExamples: () => void;
};

const Ctx = createContext<Store | null>(null);
const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>(initial);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    Promise.all([AsyncStorage.getItem(KEY), vault ? SecureStore.getItemAsync(PEOPLE) : null])
      .then(([raw, people]) => {
        const saved = raw ? (JSON.parse(raw) as Partial<State>) : {};
        setState({ ...initial, ...saved, ...(people ? { contacts: JSON.parse(people) as Contact[] } : {}) });
      })
      .catch(() => {})
      .finally(() => setLoaded(true));
  }, []);

  useEffect(() => {
    if (!loaded) return;
    if (vault) SecureStore.setItemAsync(PEOPLE, JSON.stringify(state.contacts)).catch(() => {});
    AsyncStorage.setItem(KEY, JSON.stringify(vault ? { ...state, contacts: undefined } : state)).catch(() => {});
  }, [state, loaded]);

  useEffect(() => {
    if (loaded) colorScheme.set(state.theme);
  }, [state.theme, loaded]);

  const update = useCallback((patch: Partial<State>) => setState((s) => ({ ...s, ...patch })), []);
  const addContact = useCallback(
    (c: Omit<Contact, "id">) =>
      setState((s) => (s.contacts.length >= MAX_CONTACTS ? s : { ...s, contacts: [...s.contacts, { ...c, id: newId() }] })),
    [],
  );
  const removeContact = useCallback(
    (id: string) => setState((s) => ({ ...s, contacts: s.contacts.filter((c) => c.id !== id) })),
    [],
  );
  const addReport = useCallback(
    (r: Omit<Report, "id" | "at">) => setState((s) => ({ ...s, reports: [{ ...r, id: newId(), at: Date.now() }, ...s.reports] })),
    [],
  );
  const clearExamples = useCallback(() => setState((s) => ({ ...s, reports: s.reports.filter((r) => !r.example) })), []);

  const value = useMemo(
    () => ({ ...state, loaded, update, addContact, removeContact, addReport, clearExamples }),
    [state, loaded, update, addContact, removeContact, addReport, clearExamples],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore(): Store {
  const v = useContext(Ctx);
  if (!v) throw new Error("StoreProvider missing");
  return v;
}
