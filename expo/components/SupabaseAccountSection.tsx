import type { Session } from "@supabase/supabase-js";
import { useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";

import { Input } from "@/components/ui/Input";
import { useToast } from "@/components/ui/Toast";
import { expoSupabaseAdapter } from "@/lib/supabase/adapter";

export function SupabaseAccountSection() {
  const toast = useToast();
  const enabled = expoSupabaseAdapter.isEnabled();
  const [session, setSession] = useState<Session | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!enabled) return;
    expoSupabaseAdapter.auth
      .getSession()
      .then((res) => {
        if (res.enabled) setSession(res.data);
      })
      .catch(() => {});
  }, [enabled]);

  if (!enabled) return null;

  const trimmedEmail = email.trim();
  const canSubmit = trimmedEmail.length > 0 && password.length >= 6 && !busy;

  const signIn = async () => {
    if (!canSubmit) return;
    setBusy(true);
    try {
      const res = await expoSupabaseAdapter.auth.signInWithEmail(trimmedEmail, password);
      if (!res.enabled) return;
      if (res.data.error) throw res.data.error;
      setSession(res.data.data.session);
      setPassword("");
      toast.show({ message: "Signed in" });
    } catch (e) {
      toast.show({ message: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };

  const signUp = async () => {
    if (!canSubmit) return;
    setBusy(true);
    try {
      const res = await expoSupabaseAdapter.auth.signUpWithEmail(trimmedEmail, password);
      if (!res.enabled) return;
      if (res.data.error) throw res.data.error;
      setSession(res.data.data.session);
      setPassword("");
      toast.show({
        message: res.data.data.session ? "Account created" : "Check your email to confirm your account",
      });
    } catch (e) {
      toast.show({ message: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };

  const signOut = async () => {
    setBusy(true);
    try {
      await expoSupabaseAdapter.auth.signOut();
      setSession(null);
      toast.show({ message: "Signed out" });
    } catch (e) {
      toast.show({ message: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <View className="mt-group gap-item rounded-card bg-card p-inset">
      <Text className="text-[13px] font-semibold uppercase text-muted-foreground">Cloud account</Text>
      {session ? (
        <>
          <Text className="text-[15px] text-foreground">Signed in as {session.user.email ?? "Supabase user"}</Text>
          <Pressable
            accessibilityRole="button"
            disabled={busy}
            onPress={signOut}
            className="min-h-[44px] items-center justify-center rounded-control bg-secondary px-5 active:opacity-80"
          >
            <Text className="text-[15px] font-semibold text-foreground">Sign out</Text>
          </Pressable>
        </>
      ) : (
        <>
          <Text className="text-[15px] text-muted-foreground">Sign in with email to sync your circle and reports.</Text>
          <Input
            accessibilityLabel="Email"
            placeholder="you@example.com"
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            textContentType="emailAddress"
            value={email}
            onChangeText={setEmail}
          />
          <Input
            accessibilityLabel="Password"
            placeholder="Password (min 6 characters)"
            secureTextEntry
            textContentType="password"
            value={password}
            onChangeText={setPassword}
          />
          <View className="flex-row gap-stack">
            <Pressable
              accessibilityRole="button"
              disabled={!canSubmit}
              onPress={signIn}
              className={`min-h-[44px] flex-1 items-center justify-center rounded-control bg-primary px-4 active:opacity-90 ${canSubmit ? "" : "opacity-40"}`}
            >
              <Text className="text-[15px] font-bold text-primary-foreground">Sign in</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              disabled={!canSubmit}
              onPress={signUp}
              className={`min-h-[44px] flex-1 items-center justify-center rounded-control bg-secondary px-4 active:opacity-80 ${canSubmit ? "" : "opacity-40"}`}
            >
              <Text className="text-[15px] font-semibold text-foreground">Create account</Text>
            </Pressable>
          </View>
        </>
      )}
    </View>
  );
}
