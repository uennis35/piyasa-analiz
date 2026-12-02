// tests/test_js_parity.py tarafından çağrılır: model özelliklerini ve olasılığını JS ile hesaplar.
const A = require("../site/analiz.js");
const cases = JSON.parse(require("fs").readFileSync(0, "utf8"));
const clean = (a) => a.map((v) => (Number.isNaN(v) ? null : v));
console.log(JSON.stringify(cases.map((c) => {
  const cols = A.modelFeatures(c.bars, c.interval);
  const out = { cols: cols.map(clean) };
  if (c.weights) {
    A.setModel(c.weights);
    out.apply = A.modelApply(c.horizon, c.symbol, c.bars);
  }
  return out;
})));
