export const accent = "#e0242b";
export const accentTint = "#fbdfe0";

export const tabs = [
  { name: "index", title: "SOS", sf: { default: "shield", selected: "shield.fill" }, md: "shield", web: "shield" },
  { name: "routes", title: "Routes", sf: { default: "map", selected: "map.fill" }, md: "map", web: "map" },
  { name: "reports", title: "Reports", sf: { default: "exclamationmark.bubble", selected: "exclamationmark.bubble.fill" }, md: "report", web: "report" },
  { name: "circle", title: "Circle", sf: { default: "person.2", selected: "person.2.fill" }, md: "group", web: "group" },
] as const;
