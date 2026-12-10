const assert = require("node:assert/strict");
const fs = require("node:fs");
const service = require("../js/institution-expansion-service.js");
const files = {
  evaluation:"institution-evaluation.html",
  assessment:"institution-assessments.html",
  career:"institution-career.html",
  excellence:"institution-excellence.html",
  results:"student-results.html",
  studentCampus:"student-campus.html"
};
assert.equal(typeof service.createInstitutionExpansionService, "function");
for (const [page, file] of Object.entries(files)) {
  const html = fs.readFileSync(file, "utf8");
  assert.match(html, new RegExp('data-expansion-page="' + (page === "studentCampus" ? "student-campus" : page === "results" ? "student-results" : page) + '"'));
  assert.match(html, /js\/institution-expansion-service\.js/);
  assert.match(html, /js\/institution-expansion-workspace\.js/);
  assert.match(html, /css\/institution-expansion\.css/);
}
const routes = fs.readFileSync("js/route-access.js", "utf8");
["institution-evaluation.html","institution-assessments.html","institution-career.html","institution-excellence.html","student-results.html","student-campus.html"]
  .forEach(file => assert.ok(routes.includes('"' + file + '"'), file + " must have an explicit route policy"));
const shell = fs.readFileSync("js/app-shell.js", "utf8");
["institution-evaluation.html","institution-assessments.html","institution-career.html","institution-excellence.html","student-results.html","student-campus.html"]
  .forEach(file => assert.ok(shell.includes("./" + file), file + " must be reachable from role-aware navigation"));
const pages = fs.readFileSync(".github/workflows/pages.yml", "utf8");
[...Object.values(files), "institution-expansion-service.js", "institution-expansion-workspace.js", "institution-expansion.css"]
  .forEach(file => assert.ok(pages.includes(file), file + " must be included in Pages build"));
assert.match(pages, /tests\/institution-expansion-service\.test\.js/);
assert.match(fs.readFileSync("institution-operations.html", "utf8"), /institution-excellence\.html/);
assert.match(fs.readFileSync("institution-assessments.html", "utf8"), /Academic performance reports/);
assert.match(fs.readFileSync("institution-evaluation.html", "utf8"), /data-expansion-page="attendance"/);
assert.doesNotMatch(fs.readFileSync("institution-evaluation.html", "utf8"), /id="assessmentForm"/);
assert.match(fs.readFileSync("docs/institution-phases-3-5.md", "utf8"), /local-first/);
console.log("Institution expansion route and Pages integration tests passed.");
