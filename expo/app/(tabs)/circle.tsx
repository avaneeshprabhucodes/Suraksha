import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useEffect } from "react";
import { FlatList, Linking, Pressable, Text, View } from "react-native";

import { useToast } from "@/components/ui/Toast";
import { cleanPhone, useTabScreenStyle } from "@/lib/screen";
import { type Contact, MAX_CONTACTS, useStore } from "@/lib/store";
import { expoSupabaseAdapter } from "@/lib/supabase/adapter";
import { symbolProps } from "@/lib/symbols";
import { useThemeColors } from "@/lib/theme";

export default function CircleScreen() {
  const c = useThemeColors();
  const pad = useTabScreenStyle();
  const store = useStore();
  const toast = useToast();
  const full = store.contacts.length >= MAX_CONTACTS;

  useEffect(() => {
    if (!expoSupabaseAdapter.isEnabled()) return;
    let active = true;
    (async () => {
      const sess = await expoSupabaseAdapter.auth.getSession();
      if (!active || !sess.enabled || !sess.data) return;
      const res = await expoSupabaseAdapter.contacts.list();
      if (!active || !res.enabled) return;
      for (const remote of res.data) {
        if (!store.contacts.some((local) => local.phone === remote.phone)) {
          store.addContact({ name: remote.name, phone: remote.phone });
        }
      }
    })().catch(() => {});
    return () => {
      active = false;
    };
  }, [store.loaded]);

  const remove = (contact: Contact) => {
    store.removeContact(contact.id);
    if (expoSupabaseAdapter.isEnabled()) {
      expoSupabaseAdapter.auth
        .getSession()
        .then((sess) => {
          if (sess.enabled && sess.data) {
            return expoSupabaseAdapter.contacts.removeByPhone(sess.data.user.id, contact.phone);
          }
        })
        .catch(() => {});
    }
    toast.show({
      message: `${contact.name} removed`,
      action: {
        label: "Undo",
        onPress: () => {
          store.addContact({ name: contact.name, phone: contact.phone });
          if (expoSupabaseAdapter.isEnabled()) {
            expoSupabaseAdapter.auth
              .getSession()
              .then((sess) => {
                if (sess.enabled && sess.data) {
                  return expoSupabaseAdapter.contacts.add({ user_id: sess.data.user.id, name: contact.name, phone: contact.phone });
                }
              })
              .catch(() => {});
          }
        },
      },
    });
  };

  return (
    <FlatList
      className="flex-1 bg-background"
      contentContainerStyle={pad}
      data={store.contacts}
      keyExtractor={(x) => x.id}
      ListHeaderComponent={
        <View className="pb-margin">
          <Text className="text-[34px] font-bold text-foreground" style={{ lineHeight: 40 }}>
            My circle
          </Text>
          <Text className="mt-inline text-[15px] text-muted-foreground">
            The people SOS alerts, in this order. Up to {MAX_CONTACTS}.
          </Text>
        </View>
      }
      ItemSeparatorComponent={() => <View className="ml-[60px] h-hairline bg-border" />}
      renderItem={({ item, index }) => (
        <View className="min-h-[64px] flex-row items-center gap-item">
          <View className="h-[48px] w-[48px] items-center justify-center rounded-full bg-primary/10">
            <Text className="text-[17px] font-bold text-primary">{item.name.slice(0, 1).toUpperCase()}</Text>
          </View>
          <View className="flex-1">
            <Text className="text-[17px] font-semibold text-foreground" numberOfLines={1}>
              {item.name}
            </Text>
            <Text className="text-[15px] text-muted-foreground">
              {index === 0 ? "First to be alerted · " : ""}
              {item.phone}
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Call ${item.name}`}
            onPress={() => Linking.openURL(`tel:${cleanPhone(item.phone)}`).catch(() => {})}
            className="min-h-[44px] min-w-[44px] items-center justify-center rounded-full active:bg-secondary"
          >
            <SymbolView {...symbolProps("phone.fill")} size={20} tintColor={c.primary} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Remove ${item.name}`}
            onPress={() => remove(item)}
            className="min-h-[44px] min-w-[44px] items-center justify-center rounded-full active:bg-secondary"
          >
            <SymbolView {...symbolProps("trash")} size={20} tintColor={c.mutedForeground} />
          </Pressable>
        </View>
      )}
      ListEmptyComponent={
        <View className="items-center rounded-card bg-card p-group">
          <SymbolView {...symbolProps("person.2.fill")} size={40} tintColor={c.primary} />
          <Text className="mt-item text-center text-[17px] font-semibold text-foreground">No one in your circle yet</Text>
          <Text className="mt-inline text-center text-[15px] text-muted-foreground">
            Add family or friends you trust. They get your SOS text.
          </Text>
        </View>
      }
      ListFooterComponent={
        full ? (
          <Text className="mt-margin text-center text-[15px] text-muted-foreground">Your circle is full. Remove someone to add another.</Text>
        ) : (
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push("/contact-new")}
            className="mt-margin min-h-[52px] items-center justify-center rounded-full bg-primary active:opacity-90"
          >
            <Text className="text-[17px] font-bold text-primary-foreground">Add contact</Text>
          </Pressable>
        )
      }
    />
  );
}
