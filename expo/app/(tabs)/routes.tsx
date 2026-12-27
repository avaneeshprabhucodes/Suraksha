import { useEffect, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";

import { TileMap } from "@/components/TileMap";
import { call, getRoutes, getToken, type Route } from "@/lib/api";
import { currentFix } from "@/lib/location";
import { timeBucket } from "@/lib/safety";
import { useTabScreenStyle } from "@/lib/screen";
import { useStore } from "@/lib/store";

const places = [
  { name: "MG Road Metro", lat: 12.9756, lon: 77.6068 },
  { name: "Indiranagar 100 Ft Road", lat: 12.9719, lon: 77.6412 },
  { name: "Jayanagar 4th Block", lat: 12.9279, lon: 77.5837 },
];
type Trip = { id: number | null; kind: string };

export default function RoutesScreen() {
  const pad = useTabScreenStyle();
  const { offLimit, offSecs, stillSecs } = useStore();
  const [place, setPlace] = useState(places[0]!);
  const [routes, setRoutes] = useState<Route[]>([]);
  const [trip, setTrip] = useState<Trip | null>(null);
  const [off, setOff] = useState(0);
  const [asked, setAsked] = useState(false);
  const [shown, setShown] = useState("safest");
  const [status, setStatus] = useState("Choose where you're going.");

  const find = async (to: typeof place) => {
    setPlace(to);
    setStatus("Finding routes…");
    try {
      const here = await Promise.race([currentFix(), new Promise<null>((done) => setTimeout(() => done(null), 15000))]);
      if (!here) return setStatus("Turn on location to get routes.");
      const found = await getRoutes(here, to, timeBucket(new Date().getHours()));
      setRoutes(found);
      setStatus("");
      return found;
    } catch (e) {
      setRoutes([]);
      setStatus((e as Error).message);
    }
  };

  const stop = () => {
    if (trip?.id) call(`/trips/${trip.id}/end`).catch(() => setStatus("Couldn't end the trip on the server."));
    setTrip(null);
    setAsked(false);
    setOff(0);
  };
  const start = async (r: Route) => {
    if (!(await getToken())) return setStatus("Verify your phone in Profile to track a trip.");
    try {
      const { id } = await call("/trips", { route: r.path, off_limit: offLimit, off_secs: offSecs, still_secs: stillSecs });
      setTrip({ id, kind: r.kind });
      setStatus("");
    } catch (e) {
      setStatus((e as Error).message);
    }
  };
  // Rerouting is your choice, so that going off route still raises the check-in.
  const reroute = async () => {
    const next = (await find(place))?.find((r) => r.kind === trip?.kind);
    if (!next || !trip?.id) return;
    await call(`/trips/${trip.id}/route`, { route: next.path }).then(() => setOff(0)).catch((e: Error) => setStatus(e.message));
  };

  useEffect(() => {
    if (!trip?.id) return;
    const t = setInterval(async () => {
      const now = await currentFix();
      if (!now) return;
      try {
        const r = await call(`/trips/${trip.id}/ping`, { lat: now.lat, lon: now.lon });
        if (r.state === "arrived") {
          setTrip(null);
          setStatus("You've arrived.");
        }
        setOff(r.off_m ?? 0);
        setAsked(r.state === "are_you_ok");
      } catch {
        setStatus("Trip tracking lost the server.");
      }
    }, 10000);
    return () => clearInterval(t);
  }, [trip]);

  const button = (label: string, press: () => void, main = true) => (
    <Pressable accessibilityRole="button" onPress={press} className={`mt-stack min-h-[44px] items-center justify-center rounded-control px-4 ${main ? "bg-primary" : "bg-secondary"}`}>
      <Text className={`text-[15px] font-semibold ${main ? "text-primary-foreground" : "text-foreground"}`}>{label}</Text>
    </Pressable>
  );

  return (
    <ScrollView className="flex-1 bg-background" contentContainerStyle={pad}>
      <Text className="text-[34px] font-bold text-foreground" style={{ lineHeight: 40 }}>Safer routes</Text>
      {trip ? null : places.map((p) => <View key={p.name}>{button(p.name, () => find(p), p === place)}</View>)}
      <View className="mt-margin">
        <TileMap lat={place.lat} lon={place.lon} zoom={15} height={240} path={routes.find((x) => x.kind === (trip?.kind ?? shown))?.path} scores={routes.find((x) => x.kind === (trip?.kind ?? shown))?.segment_scores} />
      </View>
      {status ? <Text className="mt-item text-[15px] text-foreground">{status}</Text> : null}
      {asked ? (
        <View className="mt-item rounded-card bg-card p-inset">
          <Text className="text-[17px] font-bold text-primary">Are you OK? Contacts are alerted in 60 seconds.</Text>
          {button("I'm OK", () => call(`/trips/${trip?.id}/ok`).then(() => setAsked(false)).catch((e: Error) => setStatus(e.message)))}
        </View>
      ) : null}
      {trip && off > 60 ? button(`You're ${off} m off route. Reroute`, reroute) : null}
      {trip
        ? button(`End ${trip.kind} trip`, stop, false)
        : routes.map((r) => (
            <View key={r.kind} className="mt-item rounded-card bg-card p-inset">
              <Text className="text-[17px] font-bold capitalize text-foreground">{r.kind}: score {r.score}/100</Text>
              <Text className="text-[15px] text-muted-foreground">{r.km} km, about {r.minutes} min on foot</Text>
              <Text className="text-[15px] text-foreground">{r.why.join(" · ")}</Text>
              {button("Show on map", () => setShown(r.kind), false)}
              {button("Start trip", () => start(r))}
            </View>
          ))}
      <Text className="mt-margin text-[13px] text-muted-foreground">
        Advisory only: scores come from fixed rules, not incident records. Map data © OpenStreetMap contributors.
      </Text>
    </ScrollView>
  );
}
