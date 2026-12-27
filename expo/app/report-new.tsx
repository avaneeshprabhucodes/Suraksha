import { router } from "expo-router";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";

import { Field, Sheet } from "@/components/Sheet";
import { Input } from "@/components/ui/Input";
import { useToast } from "@/components/ui/Toast";
import { call, serverUrl } from "@/lib/api";
import { currentFix } from "@/lib/location";
import { type ReportCategory, reportCategories, useStore } from "@/lib/store";
import { expoSupabaseAdapter } from "@/lib/supabase/adapter";

export default function NewReport() {
  const store = useStore();
  const toast = useToast();
  const [category, setCategory] = useState<ReportCategory>("Harassment");
  const [place, setPlace] = useState("");
  const [note, setNote] = useState("");
  const [tried, setTried] = useState(false);
  const placeOk = place.trim().length > 0;

  const save = async () => {
    setTried(true);
    if (!placeOk) return;
    const cleanPlace = place.trim().slice(0, 120);
    const cleanNote = note.trim().slice(0, 500);
    if (serverUrl) {
      // The shared report is pinned to where you are now.
      try {
        const here = await currentFix();
        if (!here) throw new Error("Turn on location to share this report");
        await call("/reports", { category, lat: here.lat, lon: here.lon, note: cleanNote });
        toast.show({ message: "Sent for review" });
      } catch (e) {
        return toast.show({ message: (e as Error).message });
      }
    }
    if (expoSupabaseAdapter.isEnabled()) {
      try {
        const sess = await expoSupabaseAdapter.auth.getSession();
        if (sess.enabled && sess.data) {
          const here = await currentFix().catch(() => null);
          await expoSupabaseAdapter.reports.create({
            user_id: sess.data.user.id,
            category,
            place: cleanPlace,
            note: cleanNote,
            lat: here?.lat ?? null,
            lon: here?.lon ?? null,
          });
        }
      } catch (e) {
        toast.show({ message: (e as Error).message });
      }
    }
    store.addReport({ category, place: cleanPlace, note: cleanNote });
    router.back();
  };

  return (
    <Sheet title="Report an unsafe spot" action="Submit report" onAction={save}>
      <Field label="What is it?">
        <View className="flex-row flex-wrap gap-stack">
          {reportCategories.map((k) => {
            const on = k === category;
            return (
              <Pressable
                key={k}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                onPress={() => setCategory(k)}
                className={`min-h-[44px] items-center justify-center rounded-full px-4 active:opacity-80 ${on ? "bg-primary" : "bg-secondary"}`}
              >
                <Text className={`text-[15px] font-semibold ${on ? "text-primary-foreground" : "text-foreground"}`}>{k}</Text>
              </Pressable>
            );
          })}
        </View>
      </Field>
      <Field label="Where?" error={tried && !placeOk ? "Say where this is." : undefined}>
        <Input value={place} onChangeText={setPlace} placeholder="Street, landmark or area" maxLength={120} />
      </Field>
      <Field label="What happened? (optional)">
        <Input value={note} onChangeText={setNote} placeholder="Anything others should know" maxLength={500} multiline className="min-h-[96px]" style={{ textAlignVertical: "top" }} />
      </Field>
      <Text className="text-[13px] text-muted-foreground">Reports carry no name or number.</Text>
    </Sheet>
  );
}
