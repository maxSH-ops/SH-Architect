import { allConfigs, securities, holdingsOf, lookupModel } from "./lookup";
import data from "../data/combinations.json";

const SLEEVES = data.meta.weightOrder;
const FI_FUNDS = { "Sandhill Corporate Bond": ["CB"], "AGG/IGSB": ["AGG", "IGSB"], NYF: ["NYF"], "N/A": [] };
const nonZero = (cfg) => holdingsOf(cfg).filter((h) => h.w > 0).map((h) => h.ticker);

test("Securities tab: every security has a name, category and known sleeve", () => {
  expect(securities.length).toBeGreaterThan(0);
  for (const s of securities) {
    expect(s.ticker && s.name && s.category).toBeTruthy();
    expect(SLEEVES).toContain(s.sleeve);
  }
  for (const c of allConfigs) expect(c.s).toHaveLength(securities.length);
});

test("every model's holdings add up to each sleeve weight", () => {
  for (const c of allConfigs) {
    const h = holdingsOf(c);
    SLEEVES.forEach((sleeve, i) => {
      const sum = h.filter((x) => x.sleeve === sleeve).reduce((a, x) => a + x.w, 0);
      expect([c.name, sleeve, sum]).toEqual([c.name, sleeve, expect.closeTo(c.w[i], 9)]);
    });
    expect(h.every((x) => x.w >= 0)).toBe(true);
  }
});

test("fixed income holdings match the model's Fixed Income choice", () => {
  const fiTickers = securities.filter((s) => s.sleeve === "fixedIncome").map((s) => s.ticker);
  for (const c of allConfigs) {
    const held = nonZero(c).filter((t) => fiTickers.includes(t));
    expect([c.name, held]).toEqual([c.name, FI_FUNDS[c.fi]]);
  }
});

test("IVV / AVUS holdings match the Large Cap Core Strategy", () => {
  for (const c of allConfigs) {
    const h = Object.fromEntries(holdingsOf(c).map((x) => [x.ticker, x.w]));
    const expected = { IVV: c.lcc === "IVV" || c.lcc === "IVV/AVUS", AVUS: c.lcc === "AVUS" || c.lcc === "IVV/AVUS" };
    expect([c.name, h.IVV > 0, h.AVUS > 0]).toEqual([c.name, expected.IVV, expected.AVUS]);
    if (c.lcc === "IVV/AVUS") expect(h.IVV).toBeCloseTo(h.AVUS, 9);
  }
});

test("lookupModel returns the sheet's holdings", () => {
  const m = lookupModel({ effStyle: "__CUSTOM__", splitLabel: "10/90", eqStrat: "LCY", propActive: true, outsourced: false,
    passive: true, lccEffective: "AVUS", intlEffective: false, fi: "Sandhill Corporate Bond" });
  expect(m.name).toBe("CorePlus 10/90 100");
  expect(m.holdings.filter((h) => h.w > 0).map((h) => [h.ticker, h.w])).toEqual([
    ["LCY", 5], ["AVUS", 2.5], ["IUSV", 2.5], ["CB", 88], ["SGOV", 2],
  ]);
  expect(m.holdings.find((h) => h.ticker === "SGOV").name).toBe("iShares 0-3 Month Treasury Bond");
});
