import { Query } from "@effect/ui";
import { Context, Effect, Layer, Schema } from "effect";
import { HttpClientRequest } from "effect/http";
import { Api, Refused } from "../../../accounts/Api.ts";

export const Subject = Schema.Struct({ id: Schema.Number, name: Schema.String });

const refusals = {
  404: "Dieses Fach oder diese Schule gibt es nicht mehr.",
  409: "Dieses Fach gibt es schon.",
  422: "Dieser Name geht nicht. Er darf höchstens 200 Zeichen und keine Tabulatoren enthalten.",
};

/** The subjects of a school, as the server's `/api` offers them. */
export class Subjects extends Context.Service<
  Subjects,
  {
    of(school: number): Effect.Effect<ReadonlyArray<typeof Subject.Type>, Refused>;
    add(school: number, name: string): Effect.Effect<void, Refused>;
    rename(school: number, subject: number, name: string): Effect.Effect<void, Refused>;
    remove(school: number, subject: number): Effect.Effect<void, Refused>;
  }
>()("klassenzeit/Subjects") {
  static readonly layerHttp = Layer.effect(
    Subjects,
    Effect.gen(function* () {
      const { read, send } = yield* Api;
      return Subjects.of({
        of: (school) => read(`/schools/${school}/subjects`, Schema.Array(Subject)),
        add: (school, name) =>
          send(
            HttpClientRequest.post(`/schools/${school}/subjects`).pipe(
              HttpClientRequest.bodyJsonUnsafe({ name }),
            ),
            refusals,
          ),
        rename: (school, subject, name) =>
          send(
            HttpClientRequest.put(`/schools/${school}/subjects/${subject}`).pipe(
              HttpClientRequest.bodyJsonUnsafe({ name }),
            ),
            refusals,
          ),
        remove: (school, subject) =>
          send(HttpClientRequest.delete(`/schools/${school}/subjects/${subject}`), {
            409: "Dieses Fach steht noch in einer Stundentafel oder bei einer Klasse. Nehmen Sie es dort zuerst heraus.",
          }),
      });
    }),
  );
}

export const SubjectsTag = Query.Tag("subjects");

export class GetSubjects extends Query.Service<GetSubjects>()("subjects/GetSubjects", {
  args: { school: Schema.Number },
  success: Schema.Array(Subject),
  error: Refused,
  staleTime: "30 seconds",
  tags: [SubjectsTag],
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const subjects = yield* Subjects;
      return ({ school }) => subjects.of(school);
    }),
  );
}
