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

/** A lesson in the week, by its weekday and its number. */
export const Lesson = Schema.Struct({ weekday: Schema.Number, period: Schema.Number });

export const ColourBy = Schema.Literals(["subjects", "teachers"]);

export const Teacher = Schema.Struct({
  id: Schema.Number,
  name: Schema.String,
  short: Schema.String,
  /** Hex colour such as `#fce7b2`, or nothing when uncoloured. */
  colour: Schema.NullOr(Schema.String),
  /** Per week. Nothing when the half-year is new to the teacher. */
  hours: Schema.NullOr(Schema.Number),
  subjects: Schema.Array(Schema.Number),
  absences: Schema.Array(Lesson),
});

export const Room = Schema.Struct({
  id: Schema.Number,
  name: Schema.String,
  /** How many classes can have a lesson in it at the same time. */
  units_at_once: Schema.Number,
  /** Empty for an ordinary classroom. */
  subjects: Schema.Array(Schema.Number),
  /** The only lessons it can be used in. Nothing when it is always free. */
  lessons: Schema.NullOr(Schema.Array(Lesson)),
});

export const SubjectHours = Schema.Struct({ subject: Schema.Number, hours: Schema.Number });

export const Curriculum = Schema.Struct({
  id: Schema.Number,
  /** Such as Grundschule. */
  track: Schema.String,
  first_grade: Schema.Number,
  last_grade: Schema.Number,
  /** Hours per week. */
  subjects: Schema.Array(SubjectHours),
});

export const Class = Schema.Struct({
  id: Schema.Number,
  name: Schema.String,
  curriculum: Schema.Number,
  room: Schema.NullOr(Schema.Number),
  teachers: Schema.Array(Schema.Number),
  /** Weekly hours that differ from the Stundentafel; 0 drops a subject for this class. */
  subjects: Schema.Array(SubjectHours),
});

export const Data = Schema.Struct({
  colour_by: ColourBy,
  subjects: Schema.Array(Subject),
  classes: Schema.Array(Class),
  curricula: Schema.Array(Curriculum),
  rooms: Schema.Array(Room),
  teachers: Schema.Array(Teacher),
  term: Schema.NullOr(Term),
});

/** What a school has a list of, and why the server may not take one or let it go. */
const kinds = {
  classes: {
    404: "Diese Klasse oder etwas, das zu ihr gehört, gibt es nicht mehr. Bitte laden Sie die Seite neu.",
    409: "Eine Klasse mit diesem Namen gibt es schon.",
    422: "Bitte prüfen Sie die Angaben. Der Name darf höchstens 200 Zeichen haben.",
  },
  curricula: {
    404: "Diese Stundentafel oder ein Fach gibt es nicht mehr. Bitte laden Sie die Seite neu.",
    409: "Für diesen Bildungsgang beginnt schon eine andere Stundentafel mit dieser Klassenstufe.",
    422: "Bitte prüfen Sie die Angaben.",
    needed: "Eine Klasse hat diese Stundentafel noch. Geben Sie ihr zuerst eine andere.",
  },
  rooms: {
    404: "Diesen Raum, ein Fach oder eine Stunde gibt es nicht mehr. Bitte laden Sie die Seite neu.",
    409: "Einen Raum mit diesem Namen gibt es schon.",
    422: "Bitte prüfen Sie die Angaben. Der Name darf höchstens 200 Zeichen haben.",
    needed:
      "Dieser Raum ist noch der Klassenraum einer Klasse. Geben Sie ihr zuerst einen anderen.",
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
    setColourBy(school: number, colourBy: typeof ColourBy.Type): Effect.Effect<void, Refused>;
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
        setColourBy: (school, colourBy) =>
          send(
            HttpClientRequest.put(`/schools/${school}/colours`).pipe(
              HttpClientRequest.bodyJsonUnsafe({ colour_by: colourBy }),
            ),
            {
              404: "Diese Schule gibt es nicht mehr.",
              422: "Diese Einstellung geht nicht.",
            },
          ),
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
        remove: (school, kind, id) => {
          const texts = kinds[kind];
          return send(
            HttpClientRequest.delete(`/schools/${school}/${kind}/${id}`),
            "needed" in texts ? { 409: texts.needed } : {},
          );
        },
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
