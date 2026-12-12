import type { View } from "@effect/ui";
import type { Html } from "@effect/ui/html";
import { Dialog } from "@effect/ui-kit";

/** A dialog over the page, open for as long as it is drawn. */
export const Popup = <M, C extends View.Children<M>>(
  h: Html.H<M>,
  options: {
    readonly key: string;
    readonly title: string;
    readonly children: C;
    readonly onClose: () => M;
  },
) =>
  Dialog(h, {
    key: options.key,
    props: { open: true },
    onEmit: {
      RequestedOpen: () => undefined,
      RequestedClose: options.onClose,
      Settled: () => undefined,
    },
    view: (dialog) =>
      h.div(
        dialog
          .portal(h.dialog)
          ?.children(
            dialog.backdrop(h.div.class("backdrop")),
            dialog
              .viewport(h.div.class("viewport"))
              .children(
                dialog
                  .popup(h.div.class("popup"))
                  .children(
                    dialog.title(h.h2).children(options.title),
                    options.children,
                    dialog
                      .close(h.button.class("close").attr("aria-label", "Schließen"))
                      .children("×"),
                  ),
              ),
          ),
      ),
  });
