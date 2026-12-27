import type { AuthResponse, Session } from "@supabase/supabase-js";
import { getSupabaseClient, isSupabaseEnabled } from "./client";

export type ProfileRecord = {
  id: string;
  name: string;
  phone: string | null;
  created_at: string;
  updated_at: string;
};

export type ContactRecord = {
  id: string;
  user_id: string;
  name: string;
  phone: string;
  confirmed: boolean;
  created_at: string;
};

export type PlaceRecord = {
  id: string;
  user_id: string;
  name: string;
  lat: number;
  lon: number;
  radius: number;
  created_at: string;
};

export type ReportRecord = {
  id: string;
  user_id: string;
  category: string;
  lat: number | null;
  lon: number | null;
  place: string;
  note: string;
  status: "pending" | "approved" | "rejected";
  created_at: string;
};

export type AlertRecord = {
  id: string;
  user_id: string;
  silent: boolean;
  lat: number | null;
  lon: number | null;
  battery: number | null;
  started_at: string;
  ended_at: string | null;
};

export type EmailCredentials = { email: string; password: string };
export type PhoneCredentials = { phone: string };
export type PhoneOtpVerification = { phone: string; token: string };

/**
 * Provider-agnostic auth adapter supporting both Email/Password and Phone OTP
 * without hardcoding a single flow. Returns null when Supabase is disabled.
 */
export const supabaseAuthAdapter = {
  isEnabled: isSupabaseEnabled,

  async getSession(): Promise<Session | null> {
    const client = await getSupabaseClient();
    if (!client) return null;
    const { data, error } = await client.auth.getSession();
    if (error) throw error;
    return data.session;
  },

  async signUpWithEmail({ email, password }: EmailCredentials): Promise<AuthResponse | null> {
    const client = await getSupabaseClient();
    if (!client) return null;
    return client.auth.signUp({ email, password });
  },

  async signInWithEmail({ email, password }: EmailCredentials): Promise<AuthResponse | null> {
    const client = await getSupabaseClient();
    if (!client) return null;
    return client.auth.signInWithPassword({ email, password });
  },

  async sendPhoneOtp({ phone }: PhoneCredentials): Promise<AuthResponse | null> {
    const client = await getSupabaseClient();
    if (!client) return null;
    return client.auth.signInWithOtp({ phone });
  },

  async verifyPhoneOtp({ phone, token }: PhoneOtpVerification): Promise<AuthResponse | null> {
    const client = await getSupabaseClient();
    if (!client) return null;
    return client.auth.verifyOtp({ phone, token, type: "sms" });
  },

  async signOut(): Promise<void> {
    const client = await getSupabaseClient();
    if (!client) return;
    const { error } = await client.auth.signOut();
    if (error) throw error;
  },
};
