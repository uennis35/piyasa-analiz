// tests/test_js_parity.py tarafından çağrılır: stdin'den mum verisi alır, JS analizini yazar.
const A = require("../site/analiz.js");
const cases = JSON.parse(require("fs").readFileSync(0, "utf8"));
console.log(JSON.stringify(cases.map((b) => A.analyze(b))));
