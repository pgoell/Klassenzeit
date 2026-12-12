import { admin, expect, mailedLink, note, page, until, url } from "../tools.ts";
import { classes } from "./classes.ts";
import { giveFeedback, readFeedback } from "./feedback.ts";
import { rooms } from "./rooms.ts";
import { subjects } from "./subjects.ts";
import { teachers } from "./teachers.ts";
import { times } from "./times.ts";

/** A school from its creation by the admin until its planner is gone again. */
export async function schools(view: Bun.WebView) {
  const { fill, pictures, shows, submit } = page(view);
  const planner = `lena-${Date.now()}@example.com`;
  const school = ".schools section:first-child";
  const signUp = async (email: string) => {
    await view.navigate(new URL("/signup", url).href);
    await fill("email", email);
    await submit();
    await view.navigate(await mailedLink(email, "Registrierung bei Klassenzeit"));
    await fill("password", "correct horse battery");
    await submit();
    await shows(`.avatar[title="${email}"] + button`, "Abmelden");
  };
  const logIn = async (email: string) => {
    await view.navigate(new URL("/login", url).href);
    await fill("email", email);
    await fill("password", "correct horse battery");
    await submit();
    await shows(`.avatar[title="${email}"] + button`, "Abmelden");
  };
  const logOut = async () => {
    await view.click(".avatar + button");
    await shows("header .button", "Anmelden");
  };

  const edit = async () => {
    await view.click(".schools tbody tr button");
    await shows(".edit h2", "Lindenschule");
  };

  await view.resize(1280, 900);
  await signUp(admin);
  await shows(".work", "Noch gibt es keine Schulen.");
  await view.click(".head button");
  await view.click(".edit [type=submit]");
  await shows(".edit [role=alert]", "Bitte geben Sie den Namen der Schule ein.");
  await view.click(".edit input[type=text]");
  await view.type("Lindenschule");
  await view.evaluate(`(() => { const select = document.querySelector(".edit select"); select.value = "HE"; select.dispatchEvent(new Event("change", { bubbles: true })); })()`);
  await view.click(".edit [type=submit]");
  await shows(".schools tbody", "LindenschuleHessenniemand");
  await edit();
  await fill("email", planner);
  await view.click(".planners [type=submit]");
  await shows(".planners [role=alert]", "Zu dieser Adresse gibt es noch kein Konto.");
  await logOut();

  await signUp(planner);
  await shows(".start", "Ihr Konto gehört noch zu keiner Schule.");
  await pictures("no-school");
  await logOut();

  await logIn(admin);
  await edit();
  await fill("email", planner);
  await view.click(".planners [type=submit]");
  await shows(".planners li", planner);
  await pictures("admin");
  await subjects(view, "the admin", ["Sport", "Ökonomie", "Deutsch"]);
  await logOut();

  await logIn(planner);
  await shows(".schools tbody", "Lindenschule");
  expect("buttons and forms a planner sees", await view.evaluate("document.querySelectorAll('.start button, .start form').length"), 0);
  await pictures("planner");
  await subjects(view, "the planner", ["Musik"]);
  await giveFeedback(view);
  await times(view);
  await teachers(view);
  await rooms(view);
  await classes(view);
  await view.evaluate("fetch('/api/session', { method: 'DELETE' }).then(() => dispatchEvent(new Event('focus')))");
  await shows("header .button", "Anmelden");
  note("ok    logging out in another tab empties this one when it comes to the front");

  const address = await view.evaluate<string>("location.href");
  await signUp(`stranger-${Date.now()}@example.com`);
  await view.navigate(address);
  await shows(".start", "Diese Schule gibt es nicht, oder Ihr Konto gehört nicht zu ihr.");
  await logOut();

  await logIn(admin);
  await readFeedback(view, planner);
  await edit();
  await view.click(".planners li button");
  await shows(".planners", "Noch plant niemand");
  await view.evaluate("document.querySelector('.edit input').select()");
  await view.click(".edit input");
  await view.evaluate("document.querySelector('.edit input').select()");
  await view.type("Talschule");
  await view.press("Enter");
  await shows(".schools tbody", "TalschuleHessenniemand");
  await view.click(".schools tbody tr button");
  await view.click(".edit > .plain");
  await shows(".confirm", "Talschule mit allem löschen, was dort eingetragen ist?");
  await pictures("delete-school");
  await view.click(".confirm .button:last-child");
  await shows(".work", "Noch gibt es keine Schulen.");
  await logOut();
}
