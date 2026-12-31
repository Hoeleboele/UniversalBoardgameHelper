import { test } from "node:test";
import { strict as assert } from "node:assert";
import { cleanImageText } from "./ocrText.js";

test("removes uncertain words and empty lines while preserving confident text", () => {
  const lines = [
    { words: [{ text: "Ethan", confidence: 96 }, { text: "€)", confidence: 24 }] },
    { words: [{ text: "¥", confidence: 10 }] },
    { words: [{ text: "Expected", confidence: 97 }, { text: "2027", confidence: 80 }] },
  ];

  assert.equal(cleanImageText(lines), "Ethan\nExpected 2027");
});

test("reports missing confidence data rather than returning an empty result", () => {
  assert.throws(() => cleanImageText(undefined), /confidence data/);
});
