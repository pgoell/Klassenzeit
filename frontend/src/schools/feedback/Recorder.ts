import { Context, Effect, Layer } from "effect";
import { Refused } from "../../accounts/Api.ts";

const failed = new Refused({
  reason: "Die Aufnahme hat nicht geklappt. Bitte schreiben Sie uns stattdessen.",
});

const blocked = new Refused({
  reason:
    "Der Browser lässt Klassenzeit nicht an das Mikrofon. Erlauben Sie es in den Einstellungen des Browsers, oder schreiben Sie uns.",
});

/** Stopping the tracks of the sound lets go of the microphone. */
const letGo = (sound: MediaStream) => {
  for (const track of sound.getTracks()) track.stop();
};

const open = async () => {
  const sound = await navigator.mediaDevices.getUserMedia({ audio: true });
  try {
    const recorder = new MediaRecorder(sound, { audioBitsPerSecond: 32_000 });
    const parts: Array<Blob> = [];
    recorder.addEventListener("dataavailable", ({ data }) => parts.push(data));
    const stopped = new Promise<void>((resolve) =>
      recorder.addEventListener("stop", () => {
        letGo(sound);
        resolve();
      }),
    );
    recorder.start();
    return { recorder, parts, stopped };
  } catch (error) {
    letGo(sound);
    throw error;
  }
};

type Open = Awaited<ReturnType<typeof open>>;

const end = ({ recorder }: Open) => {
  if (recorder.state !== "inactive") recorder.stop();
};

const finish = async (recording: Open) => {
  end(recording);
  await recording.stopped;
  const { recorder, parts } = recording;
  const type = recorder.mimeType || parts[0]?.type || "audio/webm";
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(`${reader.result}`);
    reader.onerror = reject;
    reader.readAsDataURL(new Blob(parts, { type }));
  });
};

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
      let gone = false;
      yield* Effect.addFinalizer(() =>
        Effect.sync(() => {
          gone = true;
          if (current !== undefined) end(current);
        }),
      );
      return Recorder.of({
        start: Effect.tryPromise({
          try: async () => {
            const recording = await open();
            if (gone) end(recording);
            current = recording;
          },
          catch: (error) =>
            error instanceof DOMException && error.name === "NotAllowedError" ? blocked : failed,
        }),
        stop: Effect.suspend(() => {
          const recording = current;
          current = undefined;
          return recording === undefined
            ? Effect.fail(failed)
            : Effect.tryPromise({ try: () => finish(recording), catch: () => failed });
        }),
      });
    }),
  );
}
