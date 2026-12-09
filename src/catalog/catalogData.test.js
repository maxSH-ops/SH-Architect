import data from "../data/combinations.json";
import {
  EMPTY_FILTERS, SLEEVES, SORTED_CONFIGS, STYLE_OPTIONS,
  equityPctOf, filterConfigs, fmtWeight, modelNumber, styleLabel,
} from "./catalogData";

const all = data.configs;
const run = (over) => filterConfigs(SORTED_CONFIGS, { ...EMPTY_FILTERS, ...over });
const names = (rows) => rows.map((c) => c.name);

test("no filters returns every config, sorted by equity % then model number", () => {
  const rows = run({});
  expect(rows).toHaveLength(all.length);
  expect(new Set(names(rows))).toEqual(new Set(names(all)));
  for (let i = 1; i < rows.length; i++) {
    const a = rows[i - 1], b = rows[i];
    const ea = equityPctOf(a.style), eb = equityPctOf(b.style);
    expect(ea < eb || (ea === eb && modelNumber(a.name) < modelNumber(b.name))).toBe(true);
  }
});

test("style options cover every style, ordered by equity", () => {
  expect(new Set(STYLE_OPTIONS)).toEqual(new Set(all.map((c) => c.style)));
  expect(STYLE_OPTIONS[0]).toBe("10/90");
  expect(STYLE_OPTIONS[STYLE_OPTIONS.length - 1]).toBe("Equity Only");
  expect(styleLabel("Moderate")).toBe("Moderate (60/40)");
  expect(styleLabel("15/85")).toBe("15/85");
});

test("each single filter matches an independent count over the raw data", () => {
  for (const style of STYLE_OPTIONS)
    expect(run({ style })).toHaveLength(all.filter((c) => c.style === style).length);
  for (const [k, field] of [["prop", "prop"], ["out", "out"], ["pas", "pas"], ["intl", "intl"]]) {
    expect(run({ [k]: "on" })).toHaveLength(all.filter((c) => c[field] === 1).length);
    expect(run({ [k]: "off" })).toHaveLength(all.filter((c) => c[field] === 0).length);
  }
  for (const eq of ["CEA", "LCY", "CEA/LCY"])
    expect(run({ eq })).toHaveLength(all.filter((c) => c.eq === eq).length);
  for (const fi of ["Sandhill Corporate Bond", "AGG/IGSB", "NYF"])
    expect(run({ fi })).toHaveLength(all.filter((c) => c.fi === fi).length);
});

test("combined filters intersect", () => {
  const rows = run({ style: "Moderate", eq: "LCY", out: "on", pas: "off", fi: "NYF" });
  const want = all.filter((c) => c.style === "Moderate" && c.eq === "LCY" && c.out === 1 && c.pas === 0 && c.fi === "NYF");
  expect(new Set(names(rows))).toEqual(new Set(names(want)));
  expect(rows.length).toBeGreaterThan(0);
});

test("equity strategy is ignored while Proprietary Active is off (mirrors the builder)", () => {
  expect(run({ prop: "off", eq: "CEA" })).toHaveLength(all.filter((c) => c.prop === 0).length);
});

test("fixed income is ignored for Equity Only (mirrors the builder)", () => {
  expect(run({ style: "Equity Only", fi: "NYF" })).toHaveLength(all.filter((c) => c.style === "Equity Only").length);
});

test("International is never on at 10/90, and is 5% at 15–50% equity", () => {
  const intl = run({ intl: "on" });
  expect(intl.some((c) => c.style === "10/90")).toBe(false);
  const idx = SLEEVES.find((s) => s.key === "international").idx;
  for (const c of intl) if (equityPctOf(c.style) <= 50) expect(c.w[idx]).toBe(5);
  // 15–30% equity: 45 International models per style (IVV or no Passive), numbered 91–135.
  for (const style of ["15/85", "20/80", "25/75", "Conservative"]) {
    const nums = intl.filter((c) => c.style === style && (c.lcc === "IVV" || c.lcc === "—")).map((c) => modelNumber(c.name)).sort((a, b) => a - b);
    expect(nums).toEqual(Array.from({ length: 45 }, (_, i) => 91 + i));
  }
});

test("search: exact model number, split label, case, twins", () => {
  expect(names(run({ q: "Moderate 42" }))).toEqual(["CorePlus Moderate 42"]);
  expect(names(run({ q: "moderate 4" }))).toEqual(["CorePlus Moderate 4"]);
  expect(run({ q: "15/85" })).toHaveLength(all.filter((c) => c.style === "15/85").length);
  expect(run({ q: "  EQUITY   only " })).toHaveLength(all.filter((c) => c.style === "Equity Only").length);
  // A bare number is the model number, in every style (split labels don't count).
  const n85 = run({ q: "85" });
  expect(n85.length).toBeGreaterThan(0);
  expect(n85.every((c) => [c.name, ...(c.alt || [])].some((n) => modelNumber(n) === 85))).toBe(true);
  expect(names(run({ q: "15/85 15" }))).toEqual(names(all.filter((c) => [c.name, ...(c.alt || [])].includes("CorePlus 15/85 15"))));
  expect(run({ q: "no such model" })).toHaveLength(0);
});

test("search: a twin's alternate number finds exactly its canonical row", () => {
  for (const twin of all.filter((c) => c.alt)) {
    // Twin numbers are never canonical names, so the alt name finds only this row.
    expect(names(run({ q: twin.alt[0] }))).toEqual([twin.name]);
  }
});

test("search combines with filters", () => {
  expect(run({ q: "Moderate 42", style: "Aggressive" })).toHaveLength(0);
});

test("sleeve metadata lines up with the data's weight order", () => {
  expect(SLEEVES.map((s) => s.key)).toEqual(data.meta.weightOrder);
  expect(SLEEVES.every((s, i) => s.idx === i)).toBe(true);
});

test("weight formatting", () => {
  expect(fmtWeight(30)).toBe("30%");
  expect(fmtWeight(12.5)).toBe("12.5%");
  expect(fmtWeight(1.875)).toBe("1.875%");
  expect(fmtWeight(0.65625)).toBe("0.65625%");
  expect(fmtWeight(99.99999999999999)).toBe("100%");
});

test("Large Cap Core filter matches the raw data and is ignored while Passive is off", () => {
  for (const lcc of ["IVV", "AVUS", "IVV/AVUS"])
    expect(run({ lcc })).toHaveLength(all.filter((c) => c.lcc === lcc).length);
  expect(run({ pas: "off", lcc: "AVUS" })).toHaveLength(all.filter((c) => c.pas === 0).length);
  expect(all.filter((c) => c.pas === 0).every((c) => c.lcc === "—")).toBe(true);
});

test("AVUS models: every style, same weights as their IVV model, numbered in blocks", () => {
  const key = (c, lcc) => [c.style, c.eq, c.prop, c.out, c.pas, lcc, c.intl, c.fi].join("|");
  const byKey = new Map(all.map((c) => [key(c, c.lcc), c]));
  for (const style of STYLE_OPTIONS) {
    const ivv = all.filter((c) => c.style === style && c.lcc === "IVV").sort((a, b) => modelNumber(a.name) - modelNumber(b.name));
    const start = Math.max(...all.filter((c) => c.style === style && c.lcc !== "AVUS" && c.lcc !== "IVV/AVUS")
      .flatMap((c) => [c.name, ...(c.alt || [])]).map(modelNumber)) + 1;
    ["AVUS", "IVV/AVUS"].forEach((lcc, blk) => {
      ivv.forEach((b, i) => {
        const v = byKey.get(key(b, lcc));
        expect(v.w).toEqual(b.w);
        expect(modelNumber(v.name)).toBe(start + blk * ivv.length + i);
      });
    });
  }
});
