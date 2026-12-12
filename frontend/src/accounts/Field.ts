import type { Renderer, Validation } from "@effect/ui";
import type { Html } from "@effect/ui/html";

/** A labelled input with the errors of its field below it. */
export const Field = <M>(
  h: Html.H<M>,
  options: {
    readonly label: string;
    readonly type: "email" | "password" | "text";
    /** What a password manager fills in: a token of the HTML autofill spec. */
    readonly autocomplete: string;
    readonly field: Validation.Field<unknown>;
    readonly value: string;
    readonly disabled: boolean;
    readonly ref?: Renderer.Ref<HTMLInputElement>;
    readonly onInput: (value: string) => M;
  },
) => {
  const input = h.input
    .attrs({
      type: options.type,
      autocomplete: options.autocomplete,
      "aria-invalid": options.field._tag === "Invalid" ? "true" : undefined,
    })
    .value(options.value)
    .disabled(options.disabled)
    .on("input", ({ value }) => options.onInput(value));
  return h.div
    .class("field")
    .children(
      h.label.children(options.label, options.ref === undefined ? input : input.ref(options.ref)),
      options.field._tag === "Invalid"
        ? h.p.attr("role", "alert").children(options.field.errors.join(" "))
        : null,
    );
};
