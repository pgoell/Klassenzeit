import { expect, page, until, url } from "../tools.ts";

export async function http(url: string) {
  const health = await fetch(new URL("/api/health", url));
  expect("health route", `${health.status} ${await health.text()}`, "200 ok");
  expect("unknown API route", (await fetch(new URL("/api/gone", url))).status, 404);
  expect("a path the page routes gets the page", (await fetch(new URL("/some/route", url))).headers.get("content-type"), "text/html");
}

export async function legal(view: Bun.WebView) {
  const { picture, shows } = page(view);
  const open = (path: string) => view.navigate(new URL(path, url).href);
  const pages = { impressum: "Impressum", datenschutz: "Datenschutz" };
  for (const [from, links] of [["/", "footer"], ["/password", "footer"], ["/some/route", "footer"], ["/login", ".popup"], ["/signup", ".popup"], ["/forgot", ".popup"]]) {
    for (const [path, title] of Object.entries(pages)) {
      await open(from!);
      const link = `${links} a[href="/${path}"]`;
      await until(`${link} on ${from}`, async () => (await view.evaluate<boolean>(`!!document.querySelector(${JSON.stringify(link)})`)) || undefined);
      await view.evaluate(`document.querySelector(${JSON.stringify(link)}).scrollIntoView()`);
      await view.click(link);
      await shows("h1", title);
      expect(`${from} leads to the top of`, await view.evaluate("`${location.pathname} ${scrollY} ${document.title}`"), `/${path} 0 ${title} · Klassenzeit`);
    }
  }
  for (const [device, width, height] of [["desktop", 1280, 800], ["phone", 360, 740]] as const) {
    await view.resize(width, height);
    await open("/");
    await shows(".hero h1", "Stundenplan");
    expect(`the links are in view on the ${device} landing page`, await view.evaluate("document.querySelector('footer').getBoundingClientRect().bottom <= innerHeight"), true);
    await picture(`landing-${device}.png`);
    await open("/signup");
    await shows(".popup .legal-links", "Datenschutz");
    await picture(`sign-up-${device}.png`);
    for (const path of Object.keys(pages)) {
      await open(`/${path}`);
      await shows("h1", pages[path as keyof typeof pages]);
      expect(`/${path} fits the ${device} width`, await view.evaluate("document.documentElement.scrollWidth <= innerWidth"), true);
      const tall = await view.evaluate<number>("document.documentElement.scrollHeight");
      await view.resize(width, Math.max(tall, height));
      await picture(`${path}-${device}.png`);
      await view.resize(width, height);
    }
  }
  const answers = await Promise.all(["/", "/datenschutz", "/api/session"].map((path) => fetch(new URL(path, url))));
  expect("cookies set without a login", answers.flatMap((answer) => answer.headers.getSetCookie()).length, 0);
  expect("local and session storage", await view.evaluate("localStorage.length + sessionStorage.length"), 0);
  expect("hosts that the page loads from", await view.evaluate("[...new Set(performance.getEntriesByType('resource').map((entry) => new URL(entry.name).host))].join() === location.host"), true);
}
