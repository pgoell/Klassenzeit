import type { Html } from "@effect/ui/html";

const paths = {
  clock: "M12 6v6l4 2m6-2a10 10 0 1 1-20 0 10 10 0 0 1 20 0Z",
  book: "M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21.5m0-16v16m0 0A2.5 2.5 0 0 1 6.5 19H20",
  grid: "M4 5a1 1 0 0 1 1-1h5v7H4V5Zm10-1h5a1 1 0 0 1 1 1v6h-6V4ZM4 13h6v7H5a1 1 0 0 1-1-1v-6Zm10 0h6v6a1 1 0 0 1-1 1h-5v-7Z",
  users:
    "M16 19v-1.5a3.5 3.5 0 0 0-3.5-3.5h-5A3.5 3.5 0 0 0 4 17.5V19m12-11a3 3 0 1 1-6 0 3 3 0 0 1 6 0Zm4 11v-1.5a3.5 3.5 0 0 0-2.5-3.35M16.5 5.15a3 3 0 0 1 0 5.7",
  teacher: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 8a7 7 0 0 1 14 0",
  door: "M5 20V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v15M3 20h18M15 11.5h.01",
  school: "M3 10.5 12 4l9 6.5M5 9.5V20h14V9.5M10 20v-5h4v5",
  plus: "M12 5v14M5 12h14",
  chat: "M5 6h14a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H9l-4 3v-3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2Z",
  mic: "M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3Zm6 8a6 6 0 0 1-12 0m6 6v4m-3 0h6",
  check: "M5 12.5 9.5 17 19 7.5",
  arrowRight: "M5 12h14m-5-5 5 5-5 5",
  sparkle: "M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Z",
  info: "M12 16v-4m0-4h.01M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z",
  search: "M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16Zm10 2-4.35-4.35",
} as const;

export type IconName = keyof typeof paths;

/** A crisp 16px stroke icon for navigation tabs, buttons and hints. */
export const Icon = <M>(h: Html.H<M>, name: IconName, size = 16) =>
  h.svg
    .class("ic")
    .attrs({
      width: `${size}`,
      height: `${size}`,
      viewBox: "0 0 24 24",
      fill: "none",
      stroke: "currentColor",
      "stroke-width": "1.9",
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
      "aria-hidden": "true",
    })
    .children(h.path.attr("d", paths[name]));
