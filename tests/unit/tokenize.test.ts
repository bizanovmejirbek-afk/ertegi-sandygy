import { describe, it, expect } from "vitest";
import { tokenize } from "@/content/tokenize";

const words = (s: string) => tokenize(s).filter((t) => t.w).map((t) => t.t);

describe("tokenize", () => {
  it("keeps dialogue dashes and commas as plain text", () => {
    expect(words("— Чол, мен лайлакларнинг бошлиғиман, — дебди.")).toEqual([
      "Чол", "мен", "лайлакларнинг", "бошлиғиман", "дебди",
    ]);
  });
  it("handles guillemets", () => {
    expect(words("«Ұр, тоқпағым, ұр!»")).toEqual(["Ұр", "тоқпағым", "ұр"]);
  });
  it("keeps hyphenated words and apostrophes together", () => {
    expect(words("кедей-кепшік")).toEqual(["кедей-кепшік"]);
    expect(words("ма'лум")).toEqual(["ма'лум"]);
    expect(words("маʼлум")).toEqual(["маʼлум"]);
  });
  it("treats Tatar/Kazakh letters as word letters", () => {
    expect(words("җиләк һәм ңәәөүұқғі")).toHaveLength(3);
  });
  it("round-trips the input exactly", () => {
    for (const s of [
      "— Чол, мен лайлакларнинг бошлиғиман, — дебди.",
      "«Ұр, тоқпағым, ұр!»",
      "кедей-кепшік ма'лум",
      "җиләк һәм ңәәөүұқғі",
    ]) {
      expect(tokenize(s).map((t) => t.t).join("")).toBe(s);
    }
  });
  it("marks non-words w:false", () => {
    expect(tokenize("а, б")).toEqual([
      { t: "а", w: true },
      { t: ", ", w: false },
      { t: "б", w: true },
    ]);
  });
});
