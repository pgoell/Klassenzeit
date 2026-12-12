import { Query } from "@effect/ui";
import { Context, Effect, Layer, Schema } from "effect";
import { HttpClientRequest } from "effect/http";
import { Api, Refused } from "../accounts/Api.ts";

/** The German states, by the codes of ISO 3166-2. */
export const states = {
  BW: "Baden-Württemberg",
  BY: "Bayern",
  BE: "Berlin",
  BB: "Brandenburg",
  HB: "Bremen",
  HH: "Hamburg",
  HE: "Hessen",
  MV: "Mecklenburg-Vorpommern",
  NI: "Niedersachsen",
  NW: "Nordrhein-Westfalen",
  RP: "Rheinland-Pfalz",
  SL: "Saarland",
  SN: "Sachsen",
  ST: "Sachsen-Anhalt",
  SH: "Schleswig-Holstein",
  TH: "Thüringen",
} as const;

export const School = Schema.Struct({
  id: Schema.Number,
  name: Schema.String,
  state: Schema.Literals(Object.keys(states) as ReadonlyArray<keyof typeof states>),
  /** Empty unless the admin asks. */
  planners: Schema.Array(Schema.Struct({ id: Schema.Number, email: Schema.String })),
});

const Schooling = Schema.Struct({
  email: Schema.String,
  admin: Schema.Boolean,
  schools: Schema.Array(School),
});

const refusals = {
  404: "Diese Schule gibt es nicht mehr.",
  422: "Dieser Name geht nicht. Er darf höchstens 200 Zeichen und keine Tabulatoren enthalten.",
};

/** Schools and who plans for them, as the server's `/api` offers them. */
export class Schools extends Context.Service<
  Schools,
  {
    /** The schools of this account, or all of them for the admin. Fails when another tab has logged someone else in. */
    of(email: string): Effect.Effect<typeof Schooling.Type, Refused>;
    create(name: string, state: string): Effect.Effect<void, Refused>;
    change(school: number, name: string, state: string): Effect.Effect<void, Refused>;
    remove(school: number): Effect.Effect<void, Refused>;
    addPlanner(school: number, email: string): Effect.Effect<void, Refused>;
    removePlanner(school: number, account: number): Effect.Effect<void, Refused>;
  }
>()("klassenzeit/Schools") {
  static readonly layerHttp = Layer.effect(
    Schools,
    Effect.gen(function* () {
      const { read, send } = yield* Api;
      return Schools.of({
        of: (email) =>
          read("/schools", Schooling).pipe(
            Effect.filterOrFail(
              (answer) => answer.email === email,
              () => new Refused({ reason: "Inzwischen ist ein anderes Konto angemeldet." }),
            ),
          ),
        create: (name, state) =>
          send(
            HttpClientRequest.post("/schools").pipe(
              HttpClientRequest.bodyJsonUnsafe({ name, state }),
            ),
            refusals,
          ),
        change: (school, name, state) =>
          send(
            HttpClientRequest.put(`/schools/${school}`).pipe(
              HttpClientRequest.bodyJsonUnsafe({ name, state }),
            ),
            refusals,
          ),
        remove: (school) => send(HttpClientRequest.delete(`/schools/${school}`), {}),
        addPlanner: (school, email) =>
          send(
            HttpClientRequest.post(`/schools/${school}/planners`).pipe(
              HttpClientRequest.bodyJsonUnsafe({ email }),
            ),
            {
              404: "Zu dieser Adresse gibt es noch kein Konto. Die Person muss sich zuerst registrieren.",
              422: "Das ist keine gültige E-Mail-Adresse.",
            },
          ),
        removePlanner: (school, account) =>
          send(HttpClientRequest.delete(`/schools/${school}/planners/${account}`), {}),
      });
    }),
  );
}

export const SchoolsTag = Query.Tag("schools");

/** Kept by address, so that whoever logs in next on this page never sees these. */
export class GetSchools extends Query.Service<GetSchools>()("schools/GetSchools", {
  args: { email: Schema.String },
  success: Schooling,
  error: Refused,
  staleTime: "30 seconds",
  tags: [SchoolsTag],
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const schools = yield* Schools;
      return ({ email }) => schools.of(email);
    }),
  );
}
