import type { Html } from "@effect/ui/html";
import { FeedbackPage } from "../schools/feedback/FeedbackPage.ts";
import { Overview } from "../schools/overview/Overview.ts";
import { type Place, SchoolBar, SchoolPage } from "../schools/SchoolPage.ts";
import { Avatar } from "./frame/Avatar.ts";
import { Brand } from "./frame/Brand.ts";

/** What someone with an account sees: the bar, and below it the page that the address names. */
export const SignedIn = <M>(
  h: Html.H<M>,
  options: {
    readonly email: string;
    readonly school: typeof Place.Type | undefined;
    readonly feedback: boolean;
    readonly error: string;
    readonly onLogOut: M;
  },
) => {
  const { email, school, feedback, error, onLogOut } = options;
  const key = `${school?.id} ${email}`;
  return h.div
    .class("app")
    .children(
      h.div
        .class("topbar-wrap")
        .children(
          h.header
            .class("topbar")
            .children(
              Brand(h),
              school !== undefined && SchoolBar(h, { key, props: { email, ...school } }),
              h.div
                .class("topbar-actions")
                .children(
                  Avatar(h, email),
                  h.button.class("button quiet").on("click", onLogOut).children("Abmelden"),
                ),
            ),
        ),
      h.section
        .class("start")
        .children(
          error !== "" && h.p.attr("role", "alert").children(error),
          feedback && FeedbackPage(h, { key: email, props: { email } }),
          school !== undefined && SchoolPage(h, { key, props: { email, ...school } }),
          !feedback && school === undefined && Overview(h, { key: email, props: { email } }),
        ),
    );
};
