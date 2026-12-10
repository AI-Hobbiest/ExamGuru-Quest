/* Shared, institution-agnostic academic demo seeder.
 * It consumes only the active institution's own structure, subjects, classes and memberships.
 * Demo records remain in the existing browser-local institution store.
 */
(() => {
  "use strict";

  const active = row => !!row && row.status !== "inactive";
  const clean = value => String(value == null ? "" : value).trim();
  const normalized = value => clean(value).toLowerCase();

  function membershipFor(user, role, institutionId) {
    return (user && user.roles || []).find(item =>
      item.role === role && item.institutionId === institutionId
    ) || null;
  }

  function ensureRole(iam, user, role, institutionId, options) {
    let current = iam.findUser(user.userId) || user;
    let member = membershipFor(current, role, institutionId);
    if (!member) {
      iam.assignRole(current.userId, role, institutionId, options || {});
      current = iam.findUser(current.userId) || current;
      member = membershipFor(current, role, institutionId);
    }
    if (!member || !member.membershipId) {
      throw new Error("A demo institution membership could not be prepared for " + role + ".");
    }
    return { user: current, membership: member };
  }

  function institutionTeachers(iam, institutionId) {
    const output = [];
    for (const user of iam.allUsers()) {
      if (!active(user)) continue;
      for (const member of user.roles || []) {
        if (member.role === "teacher" && member.institutionId === institutionId &&
            member.membershipId && member.status !== "inactive") {
          output.push({ user, membership: member });
        }
      }
    }
    return output;
  }

  function findTeacherByMembership(iam, institutionId, membershipId) {
    if (!membershipId) return null;
    return institutionTeachers(iam, institutionId)
      .find(item => item.membership.membershipId === membershipId) || null;
  }

  function institutionSuffix(institutionId) {
    return clean(institutionId).replace(/[^a-z0-9]/gi, "").toLowerCase().slice(-6) || "shared";
  }

  function ensureGenericTeacher(iam, institutionId, branchId, suffix, code, displayName) {
    const safeCode = clean(code).replace(/[^a-z0-9]/gi, "").toLowerCase().slice(0, 8) || "staff";
    const campusCode = clean(branchId).replace(/[^a-z0-9]/gi, "").toLowerCase().slice(-4) || "camp";
    const username = ("demo.fac." + suffix + "." + safeCode + "." + campusCode).slice(0, 32);
    let user = iam.findUser(username);
    if (!user) {
      user = iam.createUser({
        username,
        displayName: displayName || "Demo Faculty",
        roles: [{ role: "teacher", institutionId, branchId: branchId || null }],
        branchId: branchId || null
      });
    }
    return ensureRole(iam, user, "teacher", institutionId, { branchId: branchId || null });
  }

  function ensureSupportTeacher(iam, institutionId, branchId, suffix) {
    const username = ("demo.support." + suffix).slice(0, 32);
    let user = iam.findUser(username);
    if (!user) {
      user = iam.createUser({
        username,
        displayName: "Demo Support Faculty",
        roles: [{ role: "teacher", institutionId, branchId: branchId || null }],
        branchId: branchId || null
      });
    }
    return ensureRole(iam, user, "teacher", institutionId, { branchId: branchId || null });
  }

  function activePlatformAdminSession() {
    try {
      const raw = window.sessionStorage && window.sessionStorage.getItem("examguru_mvp_admin_session_v1");
      const session = raw ? JSON.parse(raw) : null;
      return session && session.role === "admin" &&
        session.rbacTestMode === "local-platform-admin" && clean(session.username)
        ? session : null;
    } catch (_) { return null; }
  }

  function ensurePrincipal(iam, institutionId, authState, suffix) {
    const admins = iam.allUsers().filter(user =>
      active(user) && (user.roles || []).some(item => item.role === "platform_admin" && !item.institutionId)
    );
    const session = activePlatformAdminSession();
    let selected = session && admins.find(user =>
      normalized(user.username) === normalized(session.username)
    );
    if (!selected && authState && authState.role === "admin") {
      selected = admins.find(user =>
        (authState.userId && user.userId === authState.userId) ||
        (authState.username && normalized(user.username) === normalized(authState.username))
      );
    }
    // A valid active admin session is authoritative even when this browser's
    // older local IAM snapshot does not yet contain that login identity.
    if (!selected && session) {
      let user = iam.findUser(session.username);
      if (!user) {
        user = iam.createUser({
          username: session.username,
          displayName: session.displayName || session.username,
          roles: [{ role: "platform_admin", institutionId: null }]
        });
      } else if (!(user.roles || []).some(item =>
        item.role === "platform_admin" && !item.institutionId
      )) {
        iam.assignRole(user.userId, "platform_admin", null, {});
        user = iam.findUser(user.userId) || user;
      }
      selected = user;
    }

    // Demo-account sign-in deliberately clears the admin auth session. In that
    // flow use the configured Platform Admin identity owned by the IAM store.
    const configuredAdminUsername = clean(iam.platformAdminUsername);
    if (!selected && configuredAdminUsername) {
      selected = admins.find(user =>
        normalized(user.username) === normalized(configuredAdminUsername)
      );
      if (!selected) {
        let user = iam.findUser(configuredAdminUsername);
        if (!user) {
          user = iam.createUser({
            username: configuredAdminUsername,
            displayName: "Platform Administrator",
            roles: [{ role: "platform_admin", institutionId: null }]
          });
        } else if (!(user.roles || []).some(item =>
          item.role === "platform_admin" && !item.institutionId
        )) {
          iam.assignRole(user.userId, "platform_admin", null, {});
          user = iam.findUser(user.userId) || user;
        }
        selected = user;
      }
    }
    // Only use a sole stored admin when neither an active nor configured identity exists.
    if (!selected && !session && !configuredAdminUsername && admins.length === 1) selected = admins[0];

    if (selected) {
      const assigned = ensureRole(iam, selected, "principal", institutionId, {});
      return { user: assigned.user, membership: assigned.membership, platformAdmin: true };
    }

    const username = ("demo.principal." + suffix).slice(0, 32);
    let fallback = iam.findUser(username);
    if (!fallback) {
      fallback = iam.createUser({
        username,
        displayName: "Demo Principal",
        roles: [{ role: "principal", institutionId }]
      });
    }
    const assigned = ensureRole(iam, fallback, "principal", institutionId, {});
    return { user: assigned.user, membership: assigned.membership, platformAdmin: false };
  }

  function classSubjects(classRow, subjects) {
    const selectedIds = Array.isArray(classRow.subjectIds) ? classRow.subjectIds.map(String) : [];
    return selectedIds.length
      ? subjects.filter(subject => selectedIds.includes(String(subject.subjectId)))
      : subjects.slice();
  }

  function workingDateRange(startOffset, requiredWorkingDays, workingDays) {
    const days = new Set((workingDays || [1, 2, 3, 4, 5, 6]).map(Number));
    const from = new Date();
    from.setDate(from.getDate() + startOffset);
    let cursor = new Date(from);
    let counted = 0;
    let safety = 0;
    while (counted < requiredWorkingDays && safety < 45) {
      const weekday = ((cursor.getUTCDay() + 6) % 7) + 1;
      if (days.has(weekday)) counted++;
      if (counted < requiredWorkingDays) cursor.setUTCDate(cursor.getUTCDate() + 1);
      safety++;
    }
    return { fromDate: from.toISOString().slice(0, 10), toDate: cursor.toISOString().slice(0, 10) };
  }

  function seedAcademicDemoData(tenant) {
    if (!tenant || !tenant.iam || !tenant.data || !tenant.institution) {
      throw new Error("The active institution services are not available for academic demo setup.");
    }
    const iam = tenant.iam;
    const data = tenant.data;
    const institutionId = tenant.institution.institutionId;
    const authState = tenant.authState || window.ExamGuruAuthState || {};
    data.setInstitution(institutionId);
    if (!data.canManageAcademicOperations()) {
      throw new Error("Institution Admin access is required to seed academic demo records.");
    }

    let state = data.getStateFor(institutionId);
    const subjects = (state.subjects || []).filter(active).sort((a, b) =>
      clean(a.name).localeCompare(clean(b.name))
    );
    const classes = (state.classes || []).filter(active).sort((a, b) =>
      clean(a.name).localeCompare(clean(b.name))
    );
    if (!subjects.length || !classes.length) {
      throw new Error("Add at least one active institution class and one active subject before creating academic demo records.");
    }

    const pairs = [];
    const usedSubjectIds = new Set();
    classes.forEach(classRow => {
      classSubjects(classRow, subjects).forEach(subject => {
        pairs.push({ classRow, subject });
        usedSubjectIds.add(subject.subjectId);
      });
    });
    if (!pairs.length) {
      throw new Error("The active institution classes do not have any active subjects assigned.");
    }
    const relevantSubjects = subjects.filter(subject => usedSubjectIds.has(subject.subjectId));
    const suffix = institutionSuffix(institutionId);
    const initialTeachers = institutionTeachers(iam, institutionId);
    const teacherByCampusSubject = {};
    const usedTeacherMemberships = new Set();

    pairs.forEach((pair, index) => {
      const campusId = String(pair.classRow.branchId || "");
      const key = campusId + "::" + pair.subject.subjectId;
      if (teacherByCampusSubject[key]) return;
      const assignedRow = (state.assignments || []).find(row =>
        active(row) && row.subjectId === pair.subject.subjectId &&
        (state.classes || []).some(cls => cls.classId === row.classId && String(cls.branchId || "") === campusId) &&
        findTeacherByMembership(iam, institutionId, row.teacherMembershipId)
      );
      let teacher = assignedRow
        ? findTeacherByMembership(iam, institutionId, assignedRow.teacherMembershipId)
        : null;
      if (teacher && teacher.membership.branchId && String(teacher.membership.branchId) !== campusId) teacher = null;
      if (!teacher) {
        teacher = initialTeachers.map(item => findTeacherByMembership(iam, institutionId, item.membership.membershipId))
          .find(item => item && !usedTeacherMemberships.has(item.membership.membershipId) &&
            (!item.membership.branchId || String(item.membership.branchId) === campusId)) || null;
      }
      if (!teacher) {
        const code = pair.subject.code || pair.subject.subjectId || ("subject" + (index + 1));
        teacher = ensureGenericTeacher(
          iam, institutionId, pair.classRow.branchId, suffix, code,
          clean(pair.subject.name) + " Faculty"
        );
      }
      teacherByCampusSubject[key] = teacher;
      usedTeacherMemberships.add(teacher.membership.membershipId);
    });

    const departmentsByCampusSubject = {};
    pairs.forEach((pair, index) => {
      const campusId = String(pair.classRow.branchId || "");
      const key = campusId + "::" + pair.subject.subjectId;
      if (departmentsByCampusSubject[key]) return;
      const branch = (state.branches || []).find(row => row.branchId === pair.classRow.branchId);
      const branchCode = clean(branch?.code || campusId).toUpperCase().replace(/[^A-Z0-9_-]/g,"").slice(0,8) || ("CAMP" + (index+1));
      const subjectCode = clean(pair.subject.code || pair.subject.subjectId || ("SUB" + (index+1)))
        .toUpperCase().replace(/[^A-Z0-9_-]/g,"").slice(0,12) || ("SUB" + (index+1));
      const code = (subjectCode + "-" + branchCode).slice(0,24);
      state = data.getStateFor(institutionId);
      let department = (state.departments || []).find(row => active(row) && row.code === code);
      if (!department) department = (state.departments || []).find(row => active(row) && row.code === subjectCode && (row.classIds || []).includes(pair.classRow.classId));
      if (!department) department = data.createDepartment(clean(pair.subject.name) + " · " + (branch?.name || "Campus"), code);
      state = data.getStateFor(institutionId);
      department = state.departments.find(row => row.departmentId === department.departmentId);
      const teacher = teacherByCampusSubject[key];
      if (!(department.memberIds || []).includes(teacher.membership.membershipId)) {
        data.addDepartmentMember(department.departmentId, teacher.membership.membershipId);
      }
      const departmentClassIds = pairs.filter(item =>
        String(item.classRow.branchId || "") === campusId && item.subject.subjectId === pair.subject.subjectId
      ).map(item => item.classRow.classId);
      state = data.getStateFor(institutionId);
      department = state.departments.find(row => row.departmentId === department.departmentId);
      const mergedClassIds = [...new Set([...(department.classIds || []), ...departmentClassIds])];
      if (mergedClassIds.length !== (department.classIds || []).length) data.setDepartmentClasses(department.departmentId, mergedClassIds);
      state = data.getStateFor(institutionId);
      department = state.departments.find(row => row.departmentId === department.departmentId);
      const existingHod = findTeacherByMembership(iam, institutionId, department.hodMembershipId);
      if (!existingHod || !(department.memberIds || []).includes(department.hodMembershipId)) {
        data.appointHod(department.departmentId, teacher.membership.membershipId);
      }
      departmentsByCampusSubject[key] = department.departmentId;
    });

    const primaryDepartmentId = departmentsByCampusSubject[String(classes[0].branchId || "") + "::" + relevantSubjects[0].subjectId];
    state = data.getStateFor(institutionId);
    let primaryDepartment = state.departments.find(row => row.departmentId === primaryDepartmentId);
    const existingSupportTeacher = institutionTeachers(iam, institutionId).find(item =>
      item.membership.membershipId !== primaryDepartment.hodMembershipId &&
      (primaryDepartment.memberIds || []).includes(item.membership.membershipId) &&
      !(state.departments || []).some(department =>
        department.departmentId !== primaryDepartmentId &&
        (department.memberIds || []).includes(item.membership.membershipId)
      )
    );
    const supportTeacher = existingSupportTeacher ||
      ensureSupportTeacher(iam, institutionId, classes[0].branchId, suffix);
    if (!(primaryDepartment.memberIds || []).includes(supportTeacher.membership.membershipId)) {
      data.addDepartmentMember(primaryDepartmentId, supportTeacher.membership.membershipId);
    }
    state = data.getStateFor(institutionId);
    primaryDepartment = state.departments.find(row => row.departmentId === primaryDepartmentId);

    const principal = ensurePrincipal(iam, institutionId, authState, suffix);
    const structure = data.getAcademicStructure();
    const workingDays = (structure.workingDays || [1, 2, 3, 4, 5, 6]).map(Number);
    const periodCount = Math.max(1, Number(structure.periodCount || 8));
    const periodMinutes = Math.max(25, Number(structure.periodMinutes || 45));
    const capacity = workingDays.length * periodCount;
    let scheduleCursor = 0;

    pairs.forEach(pair => {
      state = data.getStateFor(institutionId);
      const classRow = pair.classRow;
      const subject = pair.subject;
      const teacher = teacherByCampusSubject[String(classRow.branchId || "") + "::" + subject.subjectId];
      const assigned = (state.assignments || []).some(row =>
        active(row) && row.classId === classRow.classId &&
        row.subjectId === subject.subjectId &&
        row.teacherMembershipId === teacher.membership.membershipId
      );
      if (!assigned) {
        data.assignTeacher({
          teacherMembershipId: teacher.membership.membershipId,
          classId: classRow.classId,
          subjectId: subject.subjectId
        });
      }

      state = data.getStateFor(institutionId);
      const alreadyScheduled = (state.timetable || []).some(row =>
        active(row) && row.classId === classRow.classId && row.subjectId === subject.subjectId
      );
      if (!alreadyScheduled && capacity > 0) {
        let scheduled = false;
        for (let attempt = 0; attempt < capacity; attempt++) {
          const slotIndex = (scheduleCursor + attempt) % capacity;
          const dayOfWeek = workingDays[Math.floor(slotIndex / periodCount)];
          const startPeriod = (slotIndex % periodCount) + 1;
          try {
            data.saveMatrixTimetableSlot({
              classId: classRow.classId,
              teacherMembershipId: teacher.membership.membershipId,
              subjectId: subject.subjectId,
              dayOfWeek,
              startPeriod,
              periodCount: 1,
              sessionType: "theory",
              room: ""
            });
            scheduleCursor = (slotIndex + 1) % capacity;
            scheduled = true;
            break;
          } catch (_) {
            // Try the next available institution day/period without overriding existing records.
          }
        }
        if (!scheduled) scheduleCursor = (scheduleCursor + 1) % capacity;
      }

      state = data.getStateFor(institutionId);
      const existingNorm = (state.subjectNorms || []).some(row =>
        row.classId === classRow.classId && row.subjectId === subject.subjectId
      );
      if (!existingNorm) {
        data.saveSubjectNorm({
          classId: classRow.classId,
          subjectId: subject.subjectId,
          theoryHours: Math.max(0.5, Math.round((periodMinutes / 60) * 100) / 100),
          labHours: 0
        });
      }
    });

    const labSizes = (structure.labBlockSizes || []).map(Number).filter(size =>
      size >= 2 && size <= periodCount
    ).sort((a, b) => a - b);
    const labClasses = [...new Map([classes[0], classes[classes.length - 1]].filter(Boolean)
      .map(row => [row.classId, row])).values()];
    if (labSizes.length) {
      labClasses.forEach(classRow => {
        const subject = classSubjects(classRow, relevantSubjects)[0];
        if (!subject) return;
        state = data.getStateFor(institutionId);
        const existingLab = (state.timetable || []).some(row =>
          active(row) && row.classId === classRow.classId &&
          row.subjectId === subject.subjectId && row.sessionType === "lab"
        );
        if (existingLab) return;
        const teacher = teacherByCampusSubject[String(classRow.branchId || "") + "::" + subject.subjectId];
        let saved = false;
        for (const size of labSizes) {
          for (const dayOfWeek of workingDays) {
            for (let startPeriod = 1; startPeriod + size - 1 <= periodCount; startPeriod++) {
              try {
                data.saveMatrixTimetableSlot({
                  classId: classRow.classId,
                  teacherMembershipId: teacher.membership.membershipId,
                  subjectId: subject.subjectId,
                  dayOfWeek,
                  startPeriod,
                  periodCount: size,
                  sessionType: "lab",
                  room: ""
                });
                saved = true;
                break;
              } catch (_) {
                // A clash or an institution block makes this candidate unsuitable.
              }
            }
            if (saved) break;
          }
          if (saved) break;
        }
      });
    }

    const policy = data.getWorkloadPolicy();
    if (policy.minWeeklyHours == null && policy.maxWeeklyHours == null) {
      data.saveWorkloadPolicy({ minWeeklyHours: 2, maxWeeklyHours: 12 });
    }
    const allStaff = [...institutionTeachers(iam, institutionId), ...Object.values(teacherByCampusSubject), supportTeacher];
    const staffMemberships = [...new Map(allStaff.map(item =>
      [item.membership.membershipId, item]
    )).values()];
    staffMemberships.forEach(item => {
      state = data.getStateFor(institutionId);
      const hasLimit = (state.workloadLimits || []).some(row =>
        row.teacherMembershipId === item.membership.membershipId
      );
      if (!hasLimit) {
        data.saveFacultyWorkloadLimit({
          teacherMembershipId: item.membership.membershipId,
          minWeeklyHours: 2,
          maxWeeklyHours: 12
        });
      }
    });

    let workflow = data.getLeaveWorkflow();
    const defaultEntitlements = { casual: 12, sick: 10, annual: 15, personal: 3 };
    const entitledWorkflow = workflow.map(row => {
      const fallback = defaultEntitlements[normalized(row.code)];
      return row.annualEntitlementDays == null && fallback != null
        ? { ...row, annualEntitlementDays: fallback }
        : row;
    });
    if (entitledWorkflow.some((row, index) =>
      row.annualEntitlementDays !== workflow[index].annualEntitlementDays
    )) {
      workflow = data.saveLeaveWorkflow(entitledWorkflow);
    }

    const workingDateDays = workingDays.length ? workingDays : [1, 2, 3, 4, 5, 6];
    const originalAuth = window.ExamGuruAuthState;
    const setTeacherAuth = () => {
      window.ExamGuruAuthState = {
        role: "institution",
        institutionRole: "teacher",
        institutionId,
        membershipId: supportTeacher.membership.membershipId,
        teacherMembershipId: supportTeacher.membership.membershipId,
        username: supportTeacher.user.username,
        displayName: supportTeacher.user.displayName,
        userId: supportTeacher.user.userId
      };
    };

    try {
      const hodCategory = workflow.find(row =>
        row.active !== false && row.firstApprover === "hod" &&
        (!row.secondApprover || Number(row.secondApproverFromDays || 0) > 1)
      ) || workflow.find(row => row.active !== false && row.firstApprover === "hod");
      const principalCategory = workflow.find(row =>
        row.active !== false && row.secondApprover === "principal"
      );

      if (hodCategory) {
        const existingHod = data.listFacultyLeave().find(request =>
          request.teacherMembershipId === supportTeacher.membership.membershipId &&
          request.status === "pending" &&
          (request.approvalSteps || []).some(step => step.status === "pending" && step.role === "hod")
        );
        if (!existingHod) {
          setTeacherAuth();
          const range = workingDateRange(7, 1, workingDateDays);
          data.submitFacultyLeave({
            fromDate: range.fromDate,
            toDate: range.toDate,
            leaveType: hodCategory.code,
            reason: "DEMO-SEED: Sample leave request awaiting HOD review"
          });
        }
      }

      if (principalCategory) {
        const existingPrincipal = data.listFacultyLeave().find(request =>
          request.teacherMembershipId === supportTeacher.membership.membershipId &&
          request.status === "pending" &&
          (request.approvalSteps || []).some(step => step.status === "pending" && step.role === "principal")
        );
        if (!existingPrincipal) {
          setTeacherAuth();
          const duration = Math.max(2, Number(principalCategory.secondApproverFromDays || 2));
          const range = workingDateRange(14, duration, workingDateDays);
          const request = data.submitFacultyLeave({
            fromDate: range.fromDate,
            toDate: range.toDate,
            leaveType: principalCategory.code,
            reason: "DEMO-SEED: Sample leave request awaiting Principal review"
          });
          const refreshed = data.listFacultyLeave().find(row =>
            row.requestId === request.requestId
          ) || request;
          const pendingStep = (refreshed.approvalSteps || []).find(step =>
            step.step === refreshed.currentApprovalStep && step.status === "pending"
          );
          if (refreshed.status === "pending" && pendingStep && pendingStep.role === "hod") {
            const currentDepartment = data.getStateFor(institutionId).departments
              .find(row => row.departmentId === primaryDepartmentId);
            const hodMembershipId = currentDepartment && currentDepartment.hodMembershipId;
            const hod = findTeacherByMembership(iam, institutionId, hodMembershipId);
            if (hod) {
              window.ExamGuruAuthState = {
                role: "institution",
                institutionRole: "hod",
                institutionId,
                membershipId: hod.membership.membershipId,
                teacherMembershipId: hod.membership.membershipId,
                departmentIds: [primaryDepartmentId],
                username: hod.user.username,
                displayName: hod.user.displayName,
                userId: hod.user.userId
              };
              data.reviewFacultyLeave({
                requestId: refreshed.requestId,
                decision: "approved",
                reviewNote: "Demo HOD review completed; awaiting Principal review."
              });
            }
          }
        }
      }
    } finally {
      window.ExamGuruAuthState = originalAuth;
    }

    state = data.getStateFor(institutionId);
    const activeTimetable = (state.timetable || []).filter(active);
    const missingTimetablePairs = pairs.filter(pair => !activeTimetable.some(row =>
      row.classId === pair.classRow.classId && row.subjectId === pair.subject.subjectId
    ));
    if (!activeTimetable.length || missingTimetablePairs.length) {
      throw new Error("The sample timetable could not cover every active class and assigned subject. Check the institution's working days, available periods, teacher assignments and blocked hours, then retry demo setup.");
    }
    const leaveRequests = data.listFacultyLeave();
    return {
      timetableSessions: activeTimetable.length,
      facultyWithWorkload: staffMemberships.length,
      leaveRequests: leaveRequests.length,
      classes: classes.length,
      subjects: relevantSubjects.length,
      principalUserId: principal.user.userId,
      principalMembershipId: principal.membership.membershipId,
      principalIsPlatformAdmin: principal.platformAdmin
    };
  }

  window.UdbhavaInstitutionDemoSeeder = Object.freeze({
    seedAcademicDemoData
  });
})();
