import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";

import { Toggle } from "@/components/native";
import { Input } from "@/components/ui/Input";
import { useToast } from "@/components/ui/Toast";
import { getToken, sendCode, syncContacts, verifyCode } from "@/lib/api";
import { useStore } from "@/lib/store";

export function ServerSettings() {
  const store = useStore();
  const toast = useToast();
  const [on, setOn] = useState(false);
  const [sent, setSent] = useState(false);
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  useEffect(() => {
    getToken().then((t) => setOn(!!t));
  }, []);
  const run = (job: () => Promise<unknown>) => job().catch((e: Error) => toast.show({ message: e.message }));
  const next = () =>
    run(async () => {
      if (!sent) {
        const r = await sendCode(phone);
        if (r.dev_code) setCode(r.dev_code);
        return setSent(true);
      }
      await verifyCode(phone, code);
      setOn(true);
      await syncContacts(store.contacts);
    });
  const button = (label: string, press: () => void) => (
    <Pressable accessibilityRole="button" onPress={press} className="min-h-[44px] items-center justify-center rounded-control bg-primary px-5">
      <Text className="text-[15px] font-bold text-primary-foreground">{label}</Text>
    </Pressable>
  );
  return (
    <View className="mt-group gap-item">
      <Toggle label="Shake to SOS" detail="Three hard shakes while the app is open" value={store.shake} onChange={(v) => store.update({ shake: v })} />
      {on ? (
        <>
          <Toggle label="Silent SOS" detail="A shake alerts contacts with nothing on screen" value={store.silent} onChange={(v) => store.update({ silent: v })} />
          {button("Send contact confirmations", () => run(() => syncContacts(store.contacts)))}
          {button("Open emergency mode to end an alert", () => router.push("/sos"))}
        </>
      ) : (
        <>
          <Text className="text-[15px] text-muted-foreground">Verify your phone to use silent SOS and server alerts.</Text>
          <Input accessibilityLabel="Phone number" placeholder="Phone number" keyboardType="phone-pad" value={phone} onChangeText={setPhone} />
          {sent ? <Input accessibilityLabel="Code" placeholder="6-digit code" keyboardType="number-pad" value={code} onChangeText={setCode} /> : null}
          {button(sent ? "Verify" : "Send code", next)}
        </>
      )}
    </View>
  );
}
