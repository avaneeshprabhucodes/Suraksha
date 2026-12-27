import type { AuthResponse, Session, SupabaseClient } from "@supabase/supabase-js";

export type SupabaseAdapterResult<T> =
  { enabled: true; data: T } | { enabled: false; reason: "disabled" | "missing_env" };

export type SupabaseProfile = {
  id: string;
  name: string;
  phone: string | null;
};

export type SupabaseContact = {
  id: string;
  user_id: string;
  name: string;
  phone: string;
  confirmed: boolean;
};

export type SupabasePlace = {
  id: string;
  user_id: string;
  name: string;
  lat: number;
  lon: number;
  radius: number;
};

export type SupabaseReport = {
  id: string;
  user_id: string;
  category: string;
  place: string;
  note: string;
  lat: number | null;
  lon: number | null;
  status: "pending" | "approved" | "rejected";
  created_at: string;
};

/**
 * Checks the EXPO_PUBLIC_USE_SUPABASE feature flag and required public env vars.
 * Uses static dot access so Metro can inline EXPO_PUBLIC_* values at build time.
 */
export function isExpoSupabaseEnabled(): boolean {
  if (process.env.EXPO_PUBLIC_USE_SUPABASE !== "true") return false;
  return Boolean(
    process.env.EXPO_PUBLIC_SUPABASE_URL && process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  );
}

async function getClient(): Promise<SupabaseClient | null> {
  if (!isExpoSupabaseEnabled()) return null;
  const mod = await import("../../integrations/supabase/client");
  return mod.supabase;
}

function disabledResult<T>(): SupabaseAdapterResult<T> {
  const reason = process.env.EXPO_PUBLIC_USE_SUPABASE === "true" ? "missing_env" : "disabled";
  return { enabled: false, reason };
}

/**
 * Additive, reversible Supabase adapter for the Expo app.
 * Leaves expo/lib/store.tsx (AsyncStorage/SecureStore) and expo/lib/api.ts untouched
 * while EXPO_PUBLIC_USE_SUPABASE is false.
 */
export const expoSupabaseAdapter = {
  isEnabled: isExpoSupabaseEnabled,

  auth: {
    async getSession(): Promise<SupabaseAdapterResult<Session | null>> {
      const client = await getClient();
      if (!client) return disabledResult();
      const { data, error } = await client.auth.getSession();
      if (error) throw error;
      return { enabled: true, data: data.session };
    },

    async signUpWithEmail(
      email: string,
      password: string,
    ): Promise<SupabaseAdapterResult<AuthResponse>> {
      const client = await getClient();
      if (!client) return disabledResult();
      const data = await client.auth.signUp({ email, password });
      return { enabled: true, data };
    },

    async signInWithEmail(
      email: string,
      password: string,
    ): Promise<SupabaseAdapterResult<AuthResponse>> {
      const client = await getClient();
      if (!client) return disabledResult();
      const data = await client.auth.signInWithPassword({ email, password });
      return { enabled: true, data };
    },

    async sendPhoneOtp(phone: string): Promise<SupabaseAdapterResult<AuthResponse>> {
      const client = await getClient();
      if (!client) return disabledResult();
      const data = await client.auth.signInWithOtp({ phone });
      return { enabled: true, data };
    },

    async verifyPhoneOtp(
      phone: string,
      token: string,
    ): Promise<SupabaseAdapterResult<AuthResponse>> {
      const client = await getClient();
      if (!client) return disabledResult();
      const data = await client.auth.verifyOtp({ phone, token, type: "sms" });
      return { enabled: true, data };
    },

    async signOut(): Promise<SupabaseAdapterResult<void>> {
      const client = await getClient();
      if (!client) return disabledResult();
      const { error } = await client.auth.signOut();
      if (error) throw error;
      return { enabled: true, data: undefined };
    },
  },

  contacts: {
    async list(): Promise<SupabaseAdapterResult<SupabaseContact[]>> {
      const client = await getClient();
      if (!client) return disabledResult();
      const { data, error } = await client
        .from("contacts")
        .select("id, user_id, name, phone, confirmed")
        .order("created_at", { ascending: true });
      if (error) throw error;
      return { enabled: true, data: (data ?? []) as SupabaseContact[] };
    },

    async add(input: {
      user_id: string;
      name: string;
      phone: string;
    }): Promise<SupabaseAdapterResult<SupabaseContact>> {
      const client = await getClient();
      if (!client) return disabledResult();
      const { data, error } = await client
        .from("contacts")
        .insert(input)
        .select("id, user_id, name, phone, confirmed")
        .single();
      if (error) throw error;
      return { enabled: true, data: data as SupabaseContact };
    },

    async remove(id: string): Promise<SupabaseAdapterResult<void>> {
      const client = await getClient();
      if (!client) return disabledResult();
      const { error } = await client.from("contacts").delete().eq("id", id);
      if (error) throw error;
      return { enabled: true, data: undefined };
    },

    async removeByPhone(userId: string, phone: string): Promise<SupabaseAdapterResult<void>> {
      const client = await getClient();
      if (!client) return disabledResult();
      const { error } = await client.from("contacts").delete().eq("user_id", userId).eq("phone", phone);
      if (error) throw error;
      return { enabled: true, data: undefined };
    },
  },

  reports: {
    async listVisible(): Promise<SupabaseAdapterResult<SupabaseReport[]>> {
      const client = await getClient();
      if (!client) return disabledResult();
      const { data, error } = await client
        .from("reports")
        .select("id, user_id, category, place, note, lat, lon, status, created_at")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return { enabled: true, data: (data ?? []) as SupabaseReport[] };
    },

    async create(input: {
      user_id: string;
      category: string;
      place: string;
      note: string;
      lat?: number | null;
      lon?: number | null;
    }): Promise<SupabaseAdapterResult<SupabaseReport>> {
      const client = await getClient();
      if (!client) return disabledResult();
      const { data, error } = await client
        .from("reports")
        .insert(input)
        .select("id, user_id, category, place, note, lat, lon, status, created_at")
        .single();
      if (error) throw error;
      return { enabled: true, data: data as SupabaseReport };
    },
  },
};
