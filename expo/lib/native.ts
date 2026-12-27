import { requireOptionalNativeModule } from "expo";
import { PermissionsAndroid, Platform } from "react-native";

type Native = { configure(json: string): boolean; protect(on: boolean): void; sos(): void; safe(pin: string): void; status(): string };
/** Null on iOS, web and Expo Go: the service needs an Android development build. */
export const native = Platform.OS === "android" ? requireOptionalNativeModule<Native>("SurakshaNative") : null;

export async function askSosPermissions() {
  const P = PermissionsAndroid.PERMISSIONS;
  const got = await PermissionsAndroid.requestMultiple([P.ACCESS_FINE_LOCATION!, P.SEND_SMS!, P.POST_NOTIFICATIONS!]);
  return got[P.ACCESS_FINE_LOCATION!] === "granted" && got[P.SEND_SMS!] === "granted";
}
