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

/** Whether there is a lesson with this number on this weekday. */
export const takesPlace = (
  periods: (typeof Term.Type)["periods"],
  { weekday, period }: { readonly weekday: number; readonly period: number },
) => periods.some((one) => one.number === period && one.weekdays.includes(weekday));

const Absence = Schema.Struct({ weekday: Schema.Number, period: Schema.Number });

export const Teacher = Schema.Struct({
  id: Schema.Number,
  name: Schema.String,
  short: Schema.String,
  /** Per week. Nothing when the half-year is new to the teacher. */
  hours: Schema.NullOr(Schema.Number),
  subjects: Schema.Array(Schema.Number),
  absences: Schema.Array(Absence),
});

export const Room = Schema.Struct({
  id: Schema.Number,
  name: Schema.String,
  /** How many classes can have a lesson in it at the same time. */
  units_at_once: Schema.Number,
  /** Empty for an ordinary classroom. */
  subjects: Schema.Array(Schema.Number),
});

export const Data = Schema.Struct({
  subjects: Schema.Array(Subject),
  rooms: Schema.Array(Room),
  teachers: Schema.Array(Teacher),
  term: Schema.NullOr(Term),
});

/** What a school has a list of, and why the server may not take one. */
const kinds = {
  rooms: {
    404: "Diesen Raum oder ein Fach gibt es nicht mehr. Bitte laden Sie die Seite neu.",
    409: "Einen Raum mit diesem Namen gibt es schon.",
    422: "Bitte prüfen Sie die Angaben. Der Name darf höchstens 200 Zeichen haben.",
  },
  teachers: {
    404: "Diese Lehrkraft, ein Fach oder eine Stunde gibt es nicht mehr. Bitte laden Sie die Seite neu.",
    409: "Dieses Kürzel hat schon eine andere Lehrkraft.",
    422: "Bitte prüfen Sie die Angaben. Name und Kürzel dürfen höchstens 200 Zeichen haben, das Deputat höchstens 99 Stunden.",
  },
} as const;

export const Kind = Schema.Literals(Object.keys(kinds) as ReadonlyArray<keyof typeof kinds>);

/** Everything a school has entered, as the server's `/api` gives and takes it. */
export class SchoolData extends Context.Service<
  SchoolData,
  {
    of(school: number): Effect.Effect<typeof Data.Type, Refused>;
    setTerm(school: number, term: typeof Term.Type): Effect.Effect<void, Refused>;
    /** Adds one when there is no `id`. `body` is all of it but the `id`. */
    save(
      school: number,
      kind: typeof Kind.Type,
      id: number | null,
      body: unknown,
    ): Effect.Effect<void, Refused>;
    remove(school: number, kind: typeof Kind.Type, id: number): Effect.Effect<void, Refused>;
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
        save: (school, kind, id, body) =>
          send(
            (id === null
              ? HttpClientRequest.post(`/schools/${school}/${kind}`)
              : HttpClientRequest.put(`/schools/${school}/${kind}/${id}`)
            ).pipe(HttpClientRequest.bodyJsonUnsafe(body)),
            kinds[kind],
          ),
        remove: (school, kind, id) =>
          send(HttpClientRequest.delete(`/schools/${school}/${kind}/${id}`), kinds[kind]),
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
