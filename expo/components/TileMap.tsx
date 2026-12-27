import { Image } from "expo-image";
import { SymbolView } from "expo-symbols";
import { createElement, useState } from "react";
import { Platform, Text, View } from "react-native";
import Svg, { Circle, Line, Polyline } from "react-native-svg";

import { symbolProps } from "@/lib/symbols";
import { useThemeColors } from "@/lib/theme";

const TILE = 256;

/** A still OpenStreetMap view centred on one point, with a pin. */
export function TileMap({ lat, lon, zoom = 16, height = 180, path, scores, spots }: { lat: number; lon: number; zoom?: number; height?: number; path?: [number, number][]; scores?: number[] | undefined; spots?: { lat: number; lon: number; weight: number }[] }) {
  const c = useThemeColors();
  const [width, setWidth] = useState(0);
  // Position on the whole world map, from 0 to 1.
  const world = (la: number, lo: number): [number, number] => {
    const r = (la * Math.PI) / 180;
    return [(lo + 180) / 360, (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2];
  };
  const line = (path ?? []).map(([a, b]) => world(a, b));
  let centre = world(lat, lon);
  let z = zoom;
  if (line.length > 1 && width > 0) {
    const xs = line.map((p) => p[0]);
    const ys = line.map((p) => p[1]);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    centre = [(x0 + x1) / 2, (y0 + y1) / 2];
    z = 17;
    while (z > 10 && ((x1 - x0) * TILE * 2 ** z > Math.min(width, 500) - 32 || (y1 - y0) * TILE * 2 ** z > height - 32)) z--;
  }
  const n = 2 ** z;
  const xt = centre[0] * n;
  const yt = centre[1] * n;
  const at = (p: [number, number]) => [width / 2 + (p[0] * n - xt) * TILE, height / 2 + (p[1] * n - yt) * TILE];
  const pin = at(line[line.length - 1] ?? world(lat, lon));
  const tx = Math.floor(xt);
  const ty = Math.floor(yt);
  const tiles: { x: number; y: number }[] = [];
  for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) tiles.push({ x: tx + dx, y: ty + dy });

  return (
    <View
      accessibilityLabel={`Map at ${lat.toFixed(4)}, ${lon.toFixed(4)}`}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      className="overflow-hidden rounded-card bg-muted"
      style={{ height }}
    >
      {width > 0
        ? tiles.map((tile) => {
            const key = `${z}-${tile.x}-${tile.y}`;
            const uri = `https://tile.openstreetmap.org/${z}/${tile.x}/${tile.y}.png`;
            const style = { position: "absolute" as const, width: TILE, height: TILE, left: width / 2 + (tile.x - xt) * TILE, top: height / 2 + (tile.y - yt) * TILE };
            // OpenStreetMap blocks requests that don't say who is asking: a Referer on web, a User-Agent on phones.
            return Platform.OS === "web" ? (
              createElement("img", { key, src: uri, alt: "", referrerPolicy: "origin", style })
            ) : (
              <Image key={key} source={{ uri, headers: { "User-Agent": "Suraksha/1.0 (RNSIT student project)" } }} style={style} />
            );
          })
        : null}
      {spots && width > 0 ? (
        <Svg width={width} height={height} style={{ position: "absolute" }}>
          {spots.map((h) => {
            const [x, y] = at(world(h.lat, h.lon));
            return <Circle key={`${h.lat},${h.lon}`} cx={x} cy={y} r={14 + Math.min(h.weight, 10) * 2} fill={c.primary} fillOpacity={0.35} />;
          })}
        </Svg>
      ) : null}
      {line.length > 1 && width > 0 ? (
        <Svg width={width} height={height} style={{ position: "absolute" }}>
          {scores ? (
            line.slice(1).map((p, i) => {
              const [x1, y1] = at(line[i]!);
              const [x2, y2] = at(p);
              const v = scores[i] ?? 0;
              return <Line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke={v >= 65 ? "#1a8f4c" : v >= 45 ? "#d98b00" : "#d32f2f"} strokeWidth={5} strokeLinecap="round" />;
            })
          ) : (
            <Polyline points={line.map((p) => at(p).join(",")).join(" ")} fill="none" stroke={c.primary} strokeWidth={5} strokeLinejoin="round" />
          )}
        </Svg>
      ) : null}
      <View pointerEvents="none" style={{ position: "absolute", left: pin[0]! - 18, top: pin[1]! - 34 }}>
        <SymbolView {...symbolProps("mappin.circle.fill", { android: "location_on" })} size={36} tintColor={c.primary} />
      </View>
      <View pointerEvents="none" className="absolute bottom-0 right-0 bg-background/80 px-2 py-1">
        <Text className="text-[10px] text-muted-foreground">© OpenStreetMap contributors</Text>
      </View>
    </View>
  );
}
