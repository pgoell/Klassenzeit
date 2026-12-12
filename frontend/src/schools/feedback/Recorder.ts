import { Context, Effect, Layer } from "effect";
import { Refused } from "../../accounts/Api.ts";

const failed = new Refused({ reason: "Die Aufnahme hat nicht geklappt." });

const blocked = new Refused({
  reason:
    "Der Browser lässt Klassenzeit nicht an das Mikrofon. Erlauben Sie es in den Einstellungen des Browsers, oder schreiben Sie uns.",
});

const open = Effect.tryPromise({
  try: async () => {
    const sound = await navigator.mediaDevices.getUserMedia({ audio: true });
    const recorder = new MediaRecorder(sound, { audioBitsPerSecond: 32_000 });
    const parts: Array<Blob> = [];
    recorder.addEventListener("dataavailable", ({ data }) => parts.push(data));
    recorder.start();
    return { recorder, parts };
  },
  catch: () => blocked,
});

type Open = Effect.Success<typeof open>;

const letGo = ({ recorder }: Open) => {
  if (recorder.state !== "inactive") recorder.stop();
  for (const track of recorder.stream.getTracks()) track.stop();
};

const finish = (recording: Open) =>
  Effect.tryPromise({
    try: async () => {
      const { recorder, parts } = recording;
      const stopped = new Promise((resolve) => recorder.addEventListener("stop", resolve));
      const running = recorder.state !== "inactive";
      letGo(recording);
      if (running) await stopped;
      return new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(`${reader.result}`);
        reader.onerror = reject;
        reader.readAsDataURL(new Blob(parts, { type: recorder.mimeType }));
      });
    },
    catch: () => failed,
  });

/** The microphone. One recording at a time. */
export class Recorder extends Context.Service<
  Recorder,
  {
    /** Asks for the microphone if need be, and records until `stop`. */
    readonly start: Effect.Effect<void, Refused>;
    /** Lets go of the microphone and gives the sound as a `data:` URL. */
    readonly stop: Effect.Effect<string, Refused>;
  }
>()("klassenzeit/Recorder") {
  static readonly layerBrowser = Layer.effect(
    Recorder,
    Effect.gen(function* () {
      let current: Open | undefined;
      yield* Effect.addFinalizer(() => Effect.sync(() => current && letGo(current)));
      return Recorder.of({
        start: Effect.gen(function* () {
          current = yield* open;
        }),
        stop: Effect.suspend(() => {
          const recording = current;
          current = undefined;
          return recording === undefined ? Effect.fail(failed) : finish(recording);
        }),
      });
    }),
  );
}
