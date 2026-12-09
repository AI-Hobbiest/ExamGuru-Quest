"use strict";
const assert=require("node:assert/strict");
const access=require("../js/route-access.js");
const auth=role=>role==="platform_admin"?{role:"admin"}:role==="school_admin"||role==="teacher"||role==="hod"||role==="institution_viewer"?{role:"institution",institutionRole:role}:{role};
const can=(page,role,search="")=>access.evaluate(page,auth(role),search).allowed;
const pages=Object.keys(access.routeRules);
assert.equal(pages.length,36,"every integrated Udbhava route is explicitly classified");
assert.deepEqual(access.routeRules["institution-people.html"],["platform_admin","school_admin"],"Student & Staff Directory is limited to Platform Admin and Institution Admin");
for(const [page,roles] of Object.entries(access.routeRules)){
  for(const role of ["guest","platform_admin","school_admin","hod","teacher","parent","student","institution_viewer"])
    assert.equal(can(page,role,page==="study.html"?"?childId=CHILD-1":""),roles.includes(role),page+" access for "+role);
}
assert.equal(access.evaluate("not-a-real-page.html",auth("teacher")).allowed,false,"unknown routes fail closed");
assert.equal(access.evaluate("study.html",auth("parent"),"").reason,"parent-child-required","Parent Study Library requires a linked-child context");
assert.equal(access.evaluate("study.html",auth("parent"),"?childId=CHILD-1").allowed,true,"Parent Study Library requires an explicit child context");
assert.equal(access.evaluate("assigned-paper.html",{role:"student",localTestMode:true}).allowed,false,"local Student Preview cannot enter an assigned-paper page that requires a real StudentAuth session");
assert.equal(access.evaluate("assigned-test.html",{role:"student",localTestMode:true}).allowed,false,"local Student Preview cannot enter an assigned-test page that requires a real StudentAuth session");
assert.equal(access.landingFor(auth("teacher")),"./teacher-workspace.html","Teacher denied routes return to Teacher Workspace");
assert.equal(access.landingFor(auth("hod")),"./institution-operations.html","HOD denied routes return to scoped Institution Operations");
assert.equal(access.landingFor(auth("parent")),"./parent.html","Parent denied routes return to Family Dashboard");
assert.equal(access.landingFor(auth("student")),"./dashboard.html","Student denied routes return to Learning Dashboard");
const shell=require("node:fs").readFileSync("js/app-shell.js","utf8");
const parentPage=require("node:fs").readFileSync("parent.html","utf8");
const previewGuard=require("node:fs").readFileSync("js/page-access.js","utf8");
assert.ok(shell.includes("UdbhavaRouteAccess")&&shell.includes("routeAccess.evaluate"),"shared shell applies the central route policy");
assert.ok(shell.includes('auth.role==="admin"||(auth.role==="institution"&&auth.institutionRole==="school_admin")')&&shell.includes('(current.file==="institution-learning.html"&&auth.role==="student")'),"legacy route checks preserve Platform Admin and Student exceptions while the HOD competitive-exam exception remains route-specific");
assert.ok(shell.includes('document.body.style.visibility="hidden"'),"route content stays hidden while identity and access are resolved");
assert.ok(parentPage.includes("js/page-access.js")&&parentPage.indexOf("js/page-access.js")<parentPage.indexOf("js/parent-dashboard.js"),"Parent preview guard runs before Parent dashboard scripts");
assert.ok(previewGuard.includes('if(page==="parent.html")')&&previewGuard.includes('if(session&&session.role==="parent")return;'),"real Parent sessions are allowed through the early guard without self-redirecting");
assert.ok(previewGuard.includes("C10ParentPreviewMode")&&previewGuard.includes("teacher-workspace.html")&&previewGuard.includes("examguru_active_demo_workspace_v1"),"local preview role is authoritative before Parent/Student page scripts render");
const roleMatrix=require("node:fs").readFileSync("js/rbac-role-experience.js","utf8");
assert.ok(roleMatrix.includes("hod:{label:\"Head of Department\"")&&roleMatrix.includes("./teacher-workspace.html"),"role matrix includes HOD and the actual Teacher workspace route");
const nav= shell;
assert.ok(!nav.includes('label:"Assigned exam papers",group:"Teaching"'),"Teacher navigation does not link to the student-only assigned-paper page");
console.log("Role access matrix and navigation regression tests passed ("+pages.length+" routes).");
