import { useStore } from "@/lib/store";

export const languages = { en: "English", kn: "ಕನ್ನಡ", hi: "हिन्दी" } as const;
export type Lang = keyof typeof languages;
const text = {
  startingIn: ["Starting emergency mode in", "ತುರ್ತು ಮೋಡ್ ಆರಂಭವಾಗುತ್ತದೆ", "आपातकालीन मोड शुरू होगा"],
  cancel: ["Cancel", "ರದ್ದುಮಾಡಿ", "रद्द करें"],
  emergency: ["Emergency mode", "ತುರ್ತು ಮೋಡ್", "आपातकालीन मोड"],
  getHelp: ["Get help now", "ಈಗಲೇ ಸಹಾಯ ಪಡೆಯಿರಿ", "अभी मदद लें"],
  call112: ["Call 112", "112 ಗೆ ಕರೆ ಮಾಡಿ", "112 पर कॉल करें"],
  safe: ["I'm safe — end emergency mode", "ನಾನು ಸುರಕ್ಷಿತ — ತುರ್ತು ಮೋಡ್ ನಿಲ್ಲಿಸಿ", "मैं सुरक्षित हूँ — आपातकालीन मोड बंद करें"],
  enterPin: ["Enter your PIN to end", "ನಿಲ್ಲಿಸಲು ನಿಮ್ಮ PIN ನಮೂದಿಸಿ", "बंद करने के लिए PIN डालें"],
  where: ["Where you are", "ನೀವು ಇರುವ ಸ್ಥಳ", "आप कहाँ हैं"],
  helpSms: ["I need help right now.", "ನನಗೆ ಈಗಲೇ ಸಹಾಯ ಬೇಕು.", "मुझे अभी मदद चाहिए।"],
} as const;

export function useT() {
  const { lang } = useStore();
  const i = lang === "kn" ? 1 : lang === "hi" ? 2 : 0;
  return (key: keyof typeof text) => text[key][i];
}
