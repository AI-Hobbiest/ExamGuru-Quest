"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const seederSource = fs.readFileSync("js/institution-academic-demo-seeder.js", "utf8");
assert.doesNotMatch(seederSource, /Gaya|Bhanu|Jayaprakashganathe/i, "the shared seeder must not contain institution-specific identities or names");

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function createIam(teacherUsername, institutionId, includeDefaultPlatformAdmin = true) {
  const users = includeDefaultPlatformAdmin ? [{
    userId: "USR-PLATFORM-001",
    username: "platform.owner@example.com",
    displayName: "Platform Administrator",
    status: "active",
    roles: [{ role: "platform_admin", institutionId: null }]
  }] : [];
  let nextId = 1;

  function addUser(spec) {
    const userId = "USR-" + String(nextId++).padStart(3, "0");
    const roles = (spec.roles || []).map(item => ({
      ...item,
      membershipId: item.institutionId
        ? "MEM-" + userId + "-" + item.role + "-" + item.institutionId
        : null
    }));
    const user = {
      userId,
      username: String(spec.username).toLowerCase(),
      displayName: spec.displayName || spec.username,
      status: "active",
      roles
    };
    users.push(user);
    return user;
  }

  const teacher = addUser({
    username: teacherUsername,
    displayName: "Existing Faculty",
    roles: [{ role: "teacher", institutionId, branchId: "BR-MAIN" }]
  });

  return {
    allUsers: () => users,
    findUser: value => users.find(user =>
      user.userId === value || user.username.toLowerCase() === String(value || "").toLowerCase()
    ) || null,
    createUser: addUser,
    assignRole(userId, role, instId, options = {}) {
      const user = users.find(item => item.userId === userId);
      assert.ok(user, "role assignment must target an existing user");
      assert.equal((user.roles || []).some(item => item.role === role && item.institutionId === instId), false);
      const membership = {
        role,
        institutionId: instId,
        membershipId: "MEM-" + userId + "-" + role + "-" + instId,
        branchId: options.branchId || null
      };
      user.roles.push(membership);
      return membership;
    },
    teacher
  };
}

function createFixture(institution) {
  const iam = createIam(institution.teacherUsername, institution.institutionId, institution.includeDefaultPlatformAdmin !== false);
  const state = {
    branches: [{ branchId: "BR-MAIN", name: "Main Campus", code: "MAIN", status: "active" }],
    subjects: institution.subjects.map(item => ({ ...item, status: "active" })),
    classes: institution.classes.map(item => ({ ...item, branchId: "BR-MAIN", status: "active" })),
    assignments: [],
    departments: [],
    timetable: [],
    subjectNorms: [],
    workloadLimits: [],
    leaveRequests: [],
    academicStructure: {
      workingDays: [1, 2, 3, 4, 5],
      startTime: "08:00",
      periodMinutes: 45,
      periodCount: 6,
      breakAfterPeriod: 3,
      breakMinutes: 30,
      labBlockSizes: [2],
      blocks: []
    },
    workloadPolicy: { minWeeklyHours: null, maxWeeklyHours: null },
    leaveWorkflow: [
      { code: "casual", label: "Casual Leave", firstApprover: "hod", secondApprover: "", secondApproverFromDays: 0, annualEntitlementDays: null, active: true },
      { code: "sick", label: "Sick Leave", firstApprover: "hod", secondApprover: "principal", secondApproverFromDays: 2, annualEntitlementDays: null, active: true },
      { code: "annual", label: "Annual Leave", firstApprover: "hod", secondApprover: "principal", secondApproverFromDays: 1, annualEntitlementDays: null, active: true }
    ]
  };

  const data = {
    setInstitution(id) { assert.equal(id, institution.institutionId); },
    canManageAcademicOperations: () => true,
    getStateFor: () => clone(state),
    getAcademicStructure: () => clone(state.academicStructure),
    getWorkloadPolicy: () => clone(state.workloadPolicy),
    getLeaveWorkflow: () => clone(state.leaveWorkflow),
    createDepartment(name, code) {
      const row = { departmentId: "DEPT-" + code, name, code, memberIds: [], classIds: [], hodMembershipId: null, status: "active" };
      state.departments.push(row);
      return clone(row);
    },
    addDepartmentMember(departmentId, membershipId) {
      const row = state.departments.find(item => item.departmentId === departmentId);
      if (!row.memberIds.includes(membershipId)) row.memberIds.push(membershipId);
      return clone(row);
    },
    setDepartmentClasses(departmentId, classIds) {
      const row = state.departments.find(item => item.departmentId === departmentId);
      row.classIds = clone(classIds);
      return clone(row);
    },
    appointHod(departmentId, membershipId) {
      const row = state.departments.find(item => item.departmentId === departmentId);
      assert.ok(row.memberIds.includes(membershipId));
      row.hodMembershipId = membershipId;
      return clone(row);
    },
    assignTeacher(input) {
      state.assignments.push({ ...input, assignmentId: "ASN-" + state.assignments.length, status: "active" });
      return clone(state.assignments[state.assignments.length - 1]);
    },
    saveMatrixTimetableSlot(input) {
      const start = Number(input.startPeriod);
      const end = start + Number(input.periodCount || 1) - 1;
      const collision = state.timetable.some(row => {
        if (row.status !== "active" || Number(row.dayOfWeek) !== Number(input.dayOfWeek)) return false;
        const otherStart = Number(row.startPeriod);
        const otherEnd = otherStart + Number(row.periodCount || 1) - 1;
        const overlaps = start <= otherEnd && otherStart <= end;
        return overlaps && (row.teacherMembershipId === input.teacherMembershipId || row.classId === input.classId);
      });
      if (collision) throw new Error("Timetable clash");
      const blocked = state.academicStructure.blocks.some(block =>
        Number(block.dayOfWeek) === Number(input.dayOfWeek) &&
        start <= Number(block.startPeriod) + Number(block.periodCount) - 1 &&
        Number(block.startPeriod) <= end
      );
      if (blocked) throw new Error("Blocked");
      const row = { ...input, slotId: "SLOT-" + state.timetable.length, status: "active" };
      state.timetable.push(row);
      return clone(row);
    },
    saveSubjectNorm(input) {
      state.subjectNorms.push({ ...input, normId: "NORM-" + state.subjectNorms.length });
      return clone(state.subjectNorms[state.subjectNorms.length - 1]);
    },
    saveWorkloadPolicy(input) {
      state.workloadPolicy = { ...input };
      return clone(state.workloadPolicy);
    },
    saveFacultyWorkloadLimit(input) {
      state.workloadLimits.push({ ...input, limitId: "WKL-" + state.workloadLimits.length });
      return clone(state.workloadLimits[state.workloadLimits.length - 1]);
    },
    saveLeaveWorkflow(rows) {
      state.leaveWorkflow = clone(rows);
      return clone(state.leaveWorkflow);
    },
    listFacultyLeave: () => clone(state.leaveRequests),
    submitFacultyLeave(input) {
      const workflow = state.leaveWorkflow.find(row => row.code === input.leaveType);
      const from = new Date(input.fromDate + "T00:00:00Z");
      const to = new Date(input.toDate + "T00:00:00Z");
      let workingDays = 0;
      for (let date = new Date(from); date <= to; date.setUTCDate(date.getUTCDate() + 1)) {
        const day = ((date.getUTCDay() + 6) % 7) + 1;
        if (state.academicStructure.workingDays.includes(day)) workingDays++;
      }
      const steps = [{ step: 1, role: workflow.firstApprover, status: "pending" }];
      if (workflow.secondApprover && workingDays >= workflow.secondApproverFromDays) {
        steps.push({ step: 2, role: workflow.secondApprover, status: "waiting" });
      }
      const request = {
        requestId: "LEAVE-" + state.leaveRequests.length,
        teacherMembershipId: contextWindow.ExamGuruAuthState.membershipId,
        leaveType: input.leaveType,
        fromDate: input.fromDate,
        toDate: input.toDate,
        reason: input.reason,
        currentApprovalStep: 1,
        approvalSteps: steps,
        status: "pending"
      };
      state.leaveRequests.push(request);
      return clone(request);
    },
    reviewFacultyLeave(input) {
      const request = state.leaveRequests.find(row => row.requestId === input.requestId);
      assert.ok(request);
      assert.equal(contextWindow.ExamGuruAuthState.institutionRole, "hod");
      request.approvalSteps[0].status = "approved";
      if (request.approvalSteps[1]) {
        request.approvalSteps[1].status = "pending";
        request.currentApprovalStep = 2;
      } else {
        request.status = "approved";
      }
      return clone(request);
    }
  };

  if (institution.existingAssignmentSubjectId) {
    state.assignments.push({
      assignmentId: "ASN-EXISTING",
      teacherMembershipId: iam.teacher.roles[0].membershipId,
      classId: state.classes[0].classId,
      subjectId: institution.existingAssignmentSubjectId,
      status: "active"
    });
  }
  return { iam, data, institution: { institutionId: institution.institutionId, name: institution.name } };
}

let activeAdminSession = null;
const contextWindow = {
  ExamGuruAuthState: null,
  sessionStorage: {
    getItem(key) {
      return key === "examguru_mvp_admin_session_v1" && activeAdminSession
        ? JSON.stringify(activeAdminSession) : null;
    }
  }
};
vm.runInNewContext(seederSource, { window: contextWindow, Date, Math, Set, Map, Object, Array, String, Number, Error });
const seed = contextWindow.UdbhavaInstitutionDemoSeeder.seedAcademicDemoData;

const fixtures = [
  {
    institutionId: "INST-OAKRIDGE-01",
    name: "Oakridge Learning Centre",
    activeAdminUsername: "active.owner@example.com",
    teacherUsername: "oakridge.teacher",
    existingAssignmentSubjectId: "SUB-ALG",
    subjects: [
      { subjectId: "SUB-ALG", name: "Algebra", code: "ALG" },
      { subjectId: "SUB-BIO", name: "Environmental Biology", code: "ENVBIO" }
    ],
    classes: [
      { classId: "CLS-G7-CEDAR", name: "Grade 7 - Cedar", subjectIds: ["SUB-ALG", "SUB-BIO"] },
      { classId: "CLS-G8-MAPLE", name: "Grade 8 - Maple", subjectIds: ["SUB-ALG"] }
    ]
  },
  {
    institutionId: "INST-HARBOUR-02",
    name: "Harbour Technical Institute",
    includeDefaultPlatformAdmin: false,
    activeAdminUsername: "bootstrap.owner@example.com",
    teacherUsername: "harbour.lecturer",
    existingAssignmentSubjectId: "SUB-DESIGN",
    subjects: [
      { subjectId: "SUB-DESIGN", name: "Product Design", code: "DES" }
    ],
    classes: [
      { classId: "COHORT-Y1", name: "Year One - Studio", subjectIds: ["SUB-DESIGN"], classType: "cohort" }
    ]
  }
];

for (const fixture of fixtures) {
  const tenant = createFixture(fixture);
  if (fixture.institutionId === "INST-OAKRIDGE-01") {
    tenant.iam.createUser({
      username: fixture.activeAdminUsername,
      displayName: "Active Platform Owner",
      roles: [{ role: "platform_admin", institutionId: null }]
    });
  }
  activeAdminSession = {
    username: fixture.activeAdminUsername,
    role: "admin",
    rbacTestMode: "local-platform-admin"
  };
  contextWindow.ExamGuruAuthState = {
    role: "institution",
    institutionRole: "school_admin",
    institutionId: fixture.institutionId,
    username: "institution.admin"
  };
  const first = seed({ ...tenant, authState: contextWindow.ExamGuruAuthState });
  const initial = tenant.data.getStateFor(fixture.institutionId);

  assert.ok(first.timetableSessions > 0, fixture.name + " receives timetable records");
  assert.ok(first.facultyWithWorkload > 0, fixture.name + " receives workload targets");
  assert.equal(initial.departments.length, fixture.subjects.length, fixture.name + " receives subject departments");
  assert.ok(initial.classes.every(classRow =>
    initial.timetable.some(slot => slot.classId === classRow.classId)
  ), fixture.name + " class views receive timetable sessions");
  assert.ok(initial.classes.every(classRow =>
    (classRow.subjectIds || []).every(subjectId =>
      initial.timetable.some(slot => slot.classId === classRow.classId && slot.subjectId === subjectId)
    )
  ), fixture.name + " receives a timetable entry for every class-subject pair");
  assert.ok(initial.leaveRequests.some(request =>
    request.approvalSteps.some(step => step.status === "pending" && step.role === "hod")
  ), fixture.name + " has an HOD-stage leave sample");
  assert.ok(initial.leaveRequests.some(request =>
    request.approvalSteps.some(step => step.status === "pending" && step.role === "principal")
  ), fixture.name + " has a Principal-stage leave sample");

  const principal = tenant.iam.findUser(fixture.activeAdminUsername);
  assert.ok(principal && principal.roles.some(row =>
    row.role === "platform_admin" && !row.institutionId
  ), fixture.name + " resolves the currently authenticated Platform Admin identity");
  assert.ok(principal.roles.some(row =>
    row.role === "principal" && row.institutionId === fixture.institutionId && row.membershipId
  ), fixture.name + " assigns institution-scoped Principal to the active Platform Admin login");
  if (fixture.institutionId === "INST-OAKRIDGE-01") {
    assert.equal(tenant.iam.findUser("platform.owner@example.com").roles.some(row =>
      row.role === "principal" && row.institutionId === fixture.institutionId
    ), false, "the generic seeder must not assign Principal to an unrelated first admin when the active login is known");
  }

  const before = {
    assignments: initial.assignments.length,
    timetable: initial.timetable.length,
    norms: initial.subjectNorms.length,
    workload: initial.workloadLimits.length,
    departments: initial.departments.length,
    leave: initial.leaveRequests.length
  };
  seed({ ...tenant, authState: contextWindow.ExamGuruAuthState });
  const after = tenant.data.getStateFor(fixture.institutionId);
  assert.deepEqual({
    assignments: after.assignments.length,
    timetable: after.timetable.length,
    norms: after.subjectNorms.length,
    workload: after.workloadLimits.length,
    departments: after.departments.length,
    leave: after.leaveRequests.length
  }, before, fixture.name + " seed is idempotent");

  assert.equal(tenant.iam.allUsers().some(user => /gaya|bhanu/i.test(user.username)), false);
}

console.log("Generic academic demo seeder tests passed for two different institution structures and repeat seeding.");
