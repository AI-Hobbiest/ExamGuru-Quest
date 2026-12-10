"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const source = fs.readFileSync("js/iam-local-store.js", "utf8");
const adminUsername = "Jayaprakashganathe@gmail.com";
const localKey = "examguru_iam_local_v1";

function runStore(initialState) {
  let stored = JSON.stringify(initialState);
  const storage = {
    getItem(key) { return key === localKey ? stored : null; },
    setItem(key, value) { if (key === localKey) stored = String(value); return true; },
    removeItem(key) { if (key === localKey) stored = null; }
  };
  const browserMemory = {
    getItem: storage.getItem,
    setItem: storage.setItem,
    removeItem: storage.removeItem
  };
  const window = {
    localStorage: storage,
    ExamGuruBrowserMemory: browserMemory
  };
  vm.runInNewContext(source, {
    window,
    localStorage: storage,
    sessionStorage: { getItem() { return null; } },
    JSON, Date, Math, String, Number, Array, Object, Set
  });
  return { iam: window.ExamGuruLocalIAM, readStored: () => JSON.parse(stored) };
}

function legacyState(users) {
  return {
    schemaVersion: 3,
    users,
    institutions: [{
      institutionId: "INST-LEGACY",
      name: "Legacy Learning Centre",
      institutionType: "school",
      status: "active",
      entitlements: {
        curriculum: { enabled: false, classIds: [] },
        competitiveExams: { enabled: false, examIds: [] }
      }
    }]
  };
}

{
  const context = runStore(legacyState([{
    userId: "USR-LEGACY-01",
    username: "legacy.staff",
    displayName: "Legacy Staff",
    status: "active",
    roles: []
  }]));
  const user = context.iam.findUser(adminUsername);
  assert.ok(user, "legacy browser IAM data restores the configured Platform Admin login");
  assert.equal(user.status, "active");
  assert.ok(user.roles.some(role =>
    role.role === "platform_admin" && !role.institutionId && role.membershipId === null
  ), "restored Platform Admin role is platform-scoped");
  assert.equal(context.iam.platformAdminUsername, adminUsername, "IAM exposes the configured Platform Admin username to generic seeders");
  assert.ok(context.iam.findUser("legacy.staff"), "existing local IAM users are preserved");
  assert.equal(context.readStored().users.filter(row =>
    String(row.username).toLowerCase() === adminUsername.toLowerCase()
  ).length, 1, "the restored Platform Admin identity is persisted once");

  // Reload the same browser store: migration must be idempotent.
  const reloaded = runStore(context.readStored());
  assert.equal(reloaded.iam.allUsers().filter(row =>
    String(row.username).toLowerCase() === adminUsername.toLowerCase()
  ).length, 1, "reloading does not duplicate the configured Platform Admin identity");
}

{
  const context = runStore(legacyState([{
    userId: "USR-ADMIN-LEGACY",
    username: adminUsername,
    displayName: "Existing Admin Profile",
    status: "active",
    roles: [{
      role: "institution_viewer",
      institutionId: "INST-LEGACY",
      membershipId: "MEM-ADMIN-LEGACY"
    }]
  }]));
  const user = context.iam.findUser(adminUsername);
  assert.equal(user.userId, "USR-ADMIN-LEGACY", "migration enriches the existing admin profile rather than creating a duplicate");
  assert.ok(user.roles.some(role => role.role === "institution_viewer" && role.institutionId === "INST-LEGACY"), "existing institution membership remains intact");
  assert.ok(user.roles.some(role => role.role === "platform_admin" && !role.institutionId), "existing admin login gains its platform role");
}

{
  const state=legacyState([]);
  state.institutions.push({
    institutionId:"INST-SECOND",name:"Second Campus",institutionType:"school",status:"active",
    entitlements:{curriculum:{enabled:false,classIds:[]},competitiveExams:{enabled:false,examIds:[]}}
  });
  const context=runStore(state);
  assert.throws(()=>context.iam.createUser({
    username:"multi.campus.teacher",displayName:"Multi Campus Teacher",
    roles:[
      {role:"teacher",institutionId:"INST-LEGACY",branchId:"BR-ONE"},
      {role:"teacher",institutionId:"INST-SECOND",branchId:"BR-TWO"}
    ]
  }),/only one campus/i,"a new Teacher account cannot be registered to two campuses");
  const teacher=context.iam.createUser({
    username:"single.campus.teacher",displayName:"Single Campus Teacher",
    roles:[{role:"teacher",institutionId:"INST-LEGACY",branchId:"BR-ONE"}]
  });
  assert.throws(()=>context.iam.assignRole(teacher.userId,"teacher","INST-SECOND",{branchId:"BR-TWO"}),/only one campus/i,
    "an existing Teacher cannot receive a second campus membership");
}

console.log("Local IAM migration tests passed: legacy snapshots restore the configured Platform Admin identity without duplication.");
