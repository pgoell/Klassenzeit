import type { Html } from "@effect/ui/html";

/** Left halves of 12 pixel wide faces. The right half mirrors them. */
const animals = [
  {
    colours: { a: "#e8762c", b: "#8f3d12", k: "#14171a", w: "#fff6ea" },
    half: `
a.....
aa....
aba.aa
aaaaaa
aaaaaa
aakaaa
aakaaa
waaaaa
wwwaaa
.wwwwk
..wwww
....ww`,
  },
  {
    colours: { a: "#6f7885", b: "#4a515c", k: "#14171a", p: "#f4a3ad", w: "#f3f4f6" },
    half: `
a.....
aa....
apa.ab
aaaaab
aaaaaa
aakaaa
aakaaa
aaaaaa
bbaawp
aaawww
.aaaww
...aaa`,
  },
  {
    colours: { a: "#8a5a34", b: "#d9b183", k: "#14171a", w: "#ffffff", y: "#f5b528" },
    half: `
a.....
aaa.aa
aaaaaa
awwwaa
wwwwwa
wwkkwa
wwkkwy
awwway
aaaaaa
abbabb
.abbab
..aaaa`,
  },
  {
    colours: { k: "#23272c", w: "#ffffff" },
    half: `
.kk...
kkkk..
kkwwww
.wwwww
wwwwww
wwkkww
wkkwww
wkkkww
wwwwwk
.wwwww
..wwww`,
  },
  {
    colours: { a: "#4f9d45", b: "#b9e08f", k: "#14171a", w: "#ffffff" },
    half: `
.aaa..
awwwa.
awkwa.
awwwaa
aaaaaa
aaaaak
akaaaa
aakkkk
abbbbb
.abbbb
..aaaa`,
  },
].map(({ colours, half }) => ({
  colours: colours as Readonly<Record<string, string>>,
  rows: half
    .trim()
    .split("\n")
    .map((row) => [...row, ...[...row].reverse()]),
}));

const grounds = ["#ffcf5a", "#8fc4fa", "#f9aea2", "#c6b8f5", "#7edadb", "#f7a6d0"];

/** A round pixel animal that is always the same for one address, and names it on hover. */
export const Avatar = <M>(h: Html.H<M>, email: string) => {
  const hash = [...email].reduce((sum, char) => (sum * 31 + char.charCodeAt(0)) >>> 0, 7);
  const animal = animals[hash % animals.length];
  const ground = grounds[Math.floor(hash / animals.length) % grounds.length];
  return h.span
    .class("avatar")
    .attrs({ role: "img", "aria-label": email, title: email, style: `background:${ground}` })
    .children(
      h.svg.attrs({ viewBox: "-2 -2 16 16", "aria-hidden": "true" }).children(
        animal?.rows.flatMap((row, y) =>
          row.map(
            (pixel, x) =>
              pixel !== "." &&
              h.rect.attrs({
                x: `${x}`,
                y: `${y}`,
                width: "1",
                height: "1",
                fill: animal.colours[pixel] ?? "",
              }),
          ),
        ),
      ),
    );
};
