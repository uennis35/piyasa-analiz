// tests/test_js_parity.py tarafından çağrılır: stdin'den mum verisi (veya ham Yahoo yanıtı) alır, JS analizini yazar.
const A = require("../site/analiz.js");
const cases = JSON.parse(require("fs").readFileSync(0, "utf8"));
const clean = (a) => a.map((v) => (Number.isNaN(v) ? null : v));
console.log(JSON.stringify(cases.map((c) => {
  if (c.yahoo) {
    const b = A.parseYahoo(c.yahoo);
    return { n: b.close.length, dates: b.dates, analysis: A.analyze(b) };
  }
  return { ...A.analyze(c), series: clean(A.scoreSeries(c)), backtest: A.backtest(c, 20) };
})));
