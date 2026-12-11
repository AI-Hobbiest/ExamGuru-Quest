"use strict";
const assert=require("node:assert/strict");
const fs=require("node:fs");
const vm=require("node:vm");
const adapterSource=fs.readFileSync("js/browser-memory.js","utf8");
const storageSource=fs.readFileSync("js/storage.js","utf8");
const iamSource=fs.readFileSync("js/iam-local-store.js","utf8");
const dataSource=fs.readFileSync("js/institution-data-store.js","utf8");
const demoSource=fs.readFileSync("js/demo-environment.js","utf8");
const shellSource=fs.readFileSync("js/app-shell.js","utf8");
const pageSource=fs.readFileSync("platform-demo-management.html","utf8");
const workflow=fs.readFileSync(".github/workflows/pages.yml","utf8");
const theme=fs.readFileSync("css/udbhava-signature.css","utf8");

function mapStore(){const values=new Map();return {
 getItem:key=>values.has(key)?values.get(key):null,
 setItem:(key,value)=>values.set(key,String(value)),
 removeItem:key=>values.delete(key),
 values
};}
function contextWith(local,session){
 const context={console,Map,Set,String,JSON,Object,Array,Number,Date,Math,Error,URL,Promise};
 context.window=context;
 context.localStorage=local;
 context.sessionStorage=session;
 context.globalThis=context;
 return context;
}
const blocked={getItem(){throw Error("blocked");},setItem(){throw Error("blocked");},removeItem(){throw Error("blocked");}};
const session=mapStore(),ctx=contextWith(blocked,session);
vm.runInNewContext(adapterSource,ctx);
const memory=ctx.ExamGuruBrowserMemory;
assert.ok(memory,"browser memory helper is exposed");
assert.equal(memory.persistentBackend(),"sessionStorage","sessionStorage is detected when localStorage is blocked");
assert.equal(memory.setItem("demo-pack","ready"),true,"demo data can be persisted through sessionStorage");
assert.equal(memory.getItem("demo-pack"),"ready","fallback data can be read on first load");
assert.equal(session.values.get("demo-pack"),"ready","fallback is retained across same-tab navigation");

// C10Storage must use the same fallback, not report a storage failure for every demo record.
vm.runInNewContext(storageSource,ctx);
const store=ctx.C10Storage.createLocalStore({kind:"demo-pack-test",recordId:"first-load",studentId:"",defaults:()=>({ready:false})});
assert.equal(store.save({ready:true}).persisted,true,"C10Storage persists demo records through sessionStorage");
assert.deepEqual(JSON.parse(store.exportJSON()).data,{ready:true});
const reopened=ctx.C10Storage.createLocalStore({kind:"demo-pack-test",recordId:"first-load",studentId:"",defaults:()=>({ready:false})});
assert.equal(reopened.load().ready,true,"demo records remain available to the first workspace load");

// If both browser stores are blocked, writes remain same-document only and the adapter reports the limitation.
const noStore={getItem(){throw Error("blocked");},setItem(){throw Error("blocked");},removeItem(){throw Error("blocked");}};
const memoryOnly=contextWith(noStore,noStore);
vm.runInNewContext(adapterSource,memoryOnly);
assert.equal(memoryOnly.ExamGuruBrowserMemory.persistentBackend(),"","unavailable storage is detected before demo creation");
assert.equal(memoryOnly.ExamGuruBrowserMemory.setItem("temporary","value"),false,"memory-only mode is not reported as durable persistence");
assert.equal(memoryOnly.ExamGuruBrowserMemory.getItem("temporary"),"value","same-document fallback remains readable");
assert.equal(memoryOnly.ExamGuruBrowserMemory.getMode(),"memory");

assert.ok(iamSource.includes("window.ExamGuruBrowserMemory")&&iamSource.includes("browserStorage.setItem"),"IAM uses the resilient storage adapter");
assert.ok(dataSource.includes("window.ExamGuruBrowserMemory")&&dataSource.includes("browserStorage.setItem"),"institution data uses the resilient storage adapter");
assert.ok(demoSource.includes("persistentBackend()")&&demoSource.includes("BROWSER MEMORY UNAVAILABLE"),"demo setup detects and explains fully blocked storage before creating partial data");
assert.ok(shellSource.includes("window.ExamGuruBrowserMemory")&&shellSource.includes("browserStorage.getItem(\"examguru_demo_environments_v2\""),"workspace switcher reads demo records using the same fallback store");
assert.ok(pageSource.includes("window.ExamGuruBrowserMemory")&&pageSource.includes("browserStorage.getItem(key)"),"Demo Management uses the same fallback for its manifest and audit records");
assert.ok(workflow.includes("cp js/browser-memory.js _site/js/browser-memory.js")&&workflow.includes("js/browser-memory.js?v=20261206-storage-resilience-v1"),"Pages publishes the adapter before application scripts");
assert.ok(theme.includes("-webkit-text-fill-color:#fffefa!important")&&theme.includes(".login-story h1 span")&&theme.includes("var(--ud-sage)"),"Signature theme enforces button contrast and the agreed sign-in palette");
// Exercise the real demo services with localStorage blocked, then re-open them
// in a fresh document that shares only the same-tab sessionStorage.
const integratedSession=mapStore();
const integrated=contextWith(blocked,integratedSession);
integrated.document={readyState:"loading",addEventListener(){}};
integrated.location={pathname:"/admin.html"};
integratedSession.setItem("examguru_mvp_admin_session_v1",JSON.stringify({
  role:"admin",username:"demo.admin",demoAccount:true,rbacTestMode:"local-platform-admin"
}));
vm.runInNewContext(adapterSource,integrated);
for(const file of [
  "js/storage.js",
  "js/iam-local-store.js",
  "js/institution-data-store.js",
  "js/institution-content-store.js",
  "js/institution-academic-demo-seeder.js",
  "js/demo-environment.js"
]){
  vm.runInNewContext(fs.readFileSync(file,"utf8"),integrated,{filename:file});
}
const created=integrated.ExamGuruDemoEnvironment.create({
  source:"platform-admin",institutionName:"First Load Session Demo",includeStudentActivity:true
});
assert.equal(created.counts.students,200,"real demo creation succeeds when localStorage is blocked");
assert.equal(created.counts.studentAttempts,2200,"student activity is persisted through the fallback");
assert.equal(integrated.C10Storage.getSyncStatus().pending,0,"local-only demo writes do not fill an unused sync outbox");
assert.ok(integrated.ExamGuruDemoEnvironment.readManifest().length===1,"demo manifest is saved in sessionStorage");

// A fresh page context simulates the first role-workspace navigation.
const reopenedPage=contextWith(blocked,integratedSession);
reopenedPage.document={readyState:"loading",addEventListener(){}};
reopenedPage.location={pathname:"/admin.html"};
vm.runInNewContext(adapterSource,reopenedPage);
for(const file of [
  "js/storage.js",
  "js/iam-local-store.js",
  "js/institution-data-store.js",
  "js/institution-content-store.js",
  "js/demo-environment.js"
]){
  vm.runInNewContext(fs.readFileSync(file,"utf8"),reopenedPage,{filename:file});
}
assert.equal(reopenedPage.ExamGuruDemoEnvironment.readManifest().length,1,"demo manifest survives a same-tab page reload");
assert.equal(reopenedPage.ExamGuruDemoEnvironment.previewOptions().length,56,"all campus-scoped sample role workspaces, including Principal, load on the first destination page");
console.log("Browser-memory tests passed: localStorage fallback, same-tab persistence, C10Storage integration, graceful no-storage detection and Udbhava contrast.");
