import { assert, describe, it } from "@effect/vitest";
import { stillThere } from "./Picks.ts";

describe("stillThere", () => {
  it("leaves out what someone else has deleted", () => {
    assert.deepStrictEqual(stillThere([2, 3], [{ id: 1 }, { id: 2 }]), [2]);
  });
});
