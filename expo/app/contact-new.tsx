import { router } from "expo-router";
import { useState } from "react";

import { Field, Sheet } from "@/components/Sheet";
import { Input } from "@/components/ui/Input";
import { cleanPhone } from "@/lib/screen";
import { useStore } from "@/lib/store";

export default function NewContact() {
  const store = useStore();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [tried, setTried] = useState(false);
  const digits = cleanPhone(phone).replace(/\D/g, "");
  const phoneOk = digits.length >= 7 && digits.length <= 15;
  const nameOk = name.trim().length > 0;

  const save = () => {
    setTried(true);
    if (!nameOk || !phoneOk) return;
    store.addContact({ name: name.trim().slice(0, 60), phone: phone.trim().slice(0, 20) });
    router.back();
  };

  return (
    <Sheet title="Add contact" action="Add to my circle" onAction={save}>
      <Field label="Name" error={tried && !nameOk ? "Enter their name." : undefined}>
        <Input autoFocus value={name} onChangeText={setName} placeholder="Amma" maxLength={60} textContentType="name" autoCapitalize="words" />
      </Field>
      <Field label="Mobile number" error={tried && !phoneOk ? "Enter a mobile number with 7 to 15 digits." : undefined}>
        <Input value={phone} onChangeText={setPhone} placeholder="+91 98450 00000" maxLength={20} keyboardType="phone-pad" textContentType="telephoneNumber" />
      </Field>
    </Sheet>
  );
}
