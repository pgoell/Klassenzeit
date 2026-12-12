import { Query } from "@effect/ui";
import { Context, Effect, Layer, Schema } from "effect";
import { HttpClientRequest } from "effect/http";
import { Api, Refused } from "../../accounts/Api.ts";
import { Subject, SubjectsTag } from "./subjects/Subjects.ts";

export const Period = Schema.Struct({
  number: Schema.Number,
  /** Times as `08:00`. */
  starts: Schema.String,
  ends: Schema.String,
  /** From 1 for Monday to 6 for Saturday. */
  weekdays: Schema.Array(Schema.Number),
});

export const Term = Schema.Struct({
  /** Dates as `2026-08-01`. */
  starts: Schema.String,
  ends: Schema.String,
  periods: Schema.Array(Period),
});

export const Data = Schema.Struct({
  subjects: Schema.Array(Subject),
  term: Schema.NullOr(Term),
});

/** Everything a school has entered, as the server's `/api` gives and takes it. */
export class SchoolData extends Context.Service<
  SchoolData,
  {
    of(school: number): Effect.Effect<typeof Data.Type, Refused>;
    setTerm(school: number, term: typeof Term.Type): Effect.Effect<void, Refused>;
  }
>()("klassenzeit/SchoolData") {
  static readonly layerHttp = Layer.effect(
    SchoolData,
    Effect.gen(function* () {
      const { read, send } = yield* Api;
      return SchoolData.of({
        of: (school) => read(`/schools/${school}/data`, Data),
        setTerm: (school, term) =>
          send(
            HttpClientRequest.put(`/schools/${school}/term`).pipe(
              HttpClientRequest.bodyJsonUnsafe(term),
            ),
            {
              404: "Diese Schule gibt es nicht mehr.",
              422: "Diese Zeiten gehen nicht. Jede Stunde braucht Beginn und Ende und darf erst anfangen, wenn die vorige vorbei ist. Das Halbjahr muss enden, nachdem es beginnt.",
            },
          ),
      });
    }),
  );
}

export const DataTag = Query.Tag("school-data");

/** Asked again by every page that opens, as a colleague may have saved something since. */
export class GetData extends Query.Service<GetData>()("schools/GetData", {
  args: { school: Schema.Number },
  success: Data,
  error: Refused,
  staleTime: 0,
  tags: [DataTag, SubjectsTag],
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const data = yield* SchoolData;
      return ({ school }) => data.of(school);
    }),
  );
}
