const MIN_WORD_CONFIDENCE = 80;

export function cleanImageText(lines) {
  if (!Array.isArray(lines)) {
    throw new Error("Text recognition did not return word confidence data.");
  }

  return lines
    .map((line) => line.words
      .filter((word) => word.confidence >= MIN_WORD_CONFIDENCE)
      .map((word) => word.text.trim())
      .filter(Boolean)
      .join(" "))
    .filter(Boolean)
    .join("\n");
}
