/* Udbhava institution expansion service — Phases 3–5.
 * Additive, tenant-scoped, browser-local records. No cloud sync or server security claim.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root) root.UdbhavaInstitutionExpansion = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";
  const VERSION = 1;
  const KIND = "institution-expansion";
  const COLLECTIONS = [
    "attendance", "assessments", "results", "placementOpportunities",
    "placementApplications", "mentoringRelationships", "mentoringCheckins",
    "accreditationCriteria", "accreditationEvidence", "alumni",
    "libraryItems", "libraryLoans", "communications", "communicationReads", "audit"
  ];
  const clone = value => value == null ? value : JSON.parse(JSON.stringify(value));
  const text = value => String(value == null ? "" : value).trim();
  const makeId = (prefix, now) => prefix + "-" + now().replace(/[^0-9A-Z]/gi, "").slice(0, 14) + "-" + Math.random().toString(36).slice(2, 7).toUpperCase();
  const validDate = value => {
    const v = text(value);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
    const d = new Date(v + "T00:00:00Z");
    return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === v;
  };
  function emptyState(institutionId) {
    const state = { schemaVersion: VERSION, kind: KIND, institutionId };
    COLLECTIONS.forEach(key => { state[key] = []; });
    return state;
  }
  function createInstitutionExpansionService(options) {
    const opts = options || {};
    const storage = opts.storage || (typeof window !== "undefined" ? window.C10Storage : null);
    const institutionId = text(opts.institutionId);
    const actor = clone(opts.actor || {});
    const tenant = clone(opts.tenantData || {});
    const iam = opts.iam || (typeof window !== "undefined" ? window.ExamGuruLocalIAM : null);
    const now = typeof opts.now === "function" ? opts.now : () => new Date().toISOString();
    const idFactory = typeof opts.idFactory === "function" ? opts.idFactory : prefix => makeId(prefix, now);
    if (!institutionId) throw new TypeError("An active institution context is required.");
    if (!storage || typeof storage.createLocalStore !== "function") throw new TypeError("The existing C10Storage adapter is required.");
    const store = storage.createLocalStore({
      kind: KIND, recordId: institutionId, studentId: "",
      defaults: () => emptyState(institutionId),
      validate: value => !!value && value.schemaVersion === VERSION && value.kind === KIND &&
        value.institutionId === institutionId && COLLECTIONS.every(key => Array.isArray(value[key]))
    });
    const role = actor.role === "admin" ? "platform_admin" :
      actor.institutionRole || (actor.role === "institution" ? "" : actor.role || "");
    const isPlatform = role === "platform_admin";
    const isInstitutionMember = actor.role === "institution" && text(actor.institutionId) === institutionId;
    const isScopedStudent = (actor.role === "student" || role === "student") && text(actor.institutionId) === institutionId;
    const read = () => {
      const value = store.load();
      if (!value || value.institutionId !== institutionId) throw new Error("Institution records could not be loaded for the active institution.");
      return value;
    };
    const requireRole = allowed => {
      if (!(isPlatform || (isInstitutionMember && allowed.includes(role)) || (isScopedStudent && allowed.includes("student") && role === "student"))) {
        throw new Error("This action is not available to the current role in this institution.");
      }
    };
    const currentTenant = () => {
      if (opts.tenantData) return tenant;
      try { return clone(opts.institutionData?.getStateFor(institutionId) || {}); }
      catch (_) { return {}; }
    };
    const memberships = () => {
      try { return iam?.allUsers?.().flatMap(user => (user.roles || [])
        .filter(item => item.institutionId === institutionId && item.membershipId)
        .map(item => ({ user, membership: item }))) || []; }
      catch (_) { return []; }
    };
    const membership = (membershipId, expectedRole) => memberships().find(row =>
      row.membership.membershipId === text(membershipId) &&
      (!expectedRole || row.membership.role === expectedRole));
    const activeClass = classId => {
      const row = (currentTenant().classes || []).find(item =>
        item.classId === text(classId) && item.status !== "inactive");
      if (!row) throw new Error("Choose an active class or cohort from this institution.");
      return row;
    };
    const studentEnrolled = (classId, studentMembershipId) => {
      const tenantState = currentTenant();
      const enrolment = (tenantState.enrolments || []).find(row =>
        row.classId === text(classId) &&
        row.studentMembershipId === text(studentMembershipId) &&
        row.status !== "inactive");
      const member = membership(studentMembershipId, "student");
      if (!enrolment || (memberships().length && !member)) {
        throw new Error("Choose a student enrolled in this institution class.");
      }
      return member;
    };
    const teacherCanClass = classId => {
      if (isPlatform || ["school_admin", "principal"].includes(role)) return true;
      const tenantState = currentTenant();
      const memberId = text(actor.teacherMembershipId || actor.membershipId);
      if (role === "hod") {
        const departments = (tenantState.departments || []).filter(dept =>
          dept.status !== "inactive" && dept.hodMembershipId === memberId);
        return departments.some(dept =>
          (dept.classIds || []).includes(text(classId)) ||
          (tenantState.classes || []).some(row => row.classId === text(classId) && row.departmentId === dept.departmentId));
      }
      return role === "teacher" && (tenantState.assignments || []).some(row =>
        row.status !== "inactive" && row.teacherMembershipId === memberId &&
        row.classId === text(classId));
    };
    const canManageAcademic = () => requireRole(["school_admin", "principal", "hod"]);
    const canRecordAcademic = classId => {
      requireRole(["school_admin", "principal", "hod", "teacher"]);
      if (!teacherCanClass(classId)) throw new Error("This class is outside your teaching or department scope.");
    };
    const commit = (state, action, collection, recordId) => {
      state.audit.push({
        auditId: idFactory("AUD"), action, collection, recordId: text(recordId),
        institutionId, actorMembershipId: text(actor.membershipId || actor.teacherMembershipId) || null,
        actorRole: role || "unknown", at: now()
      });
      if (state.audit.length > 1000) state.audit.splice(0, state.audit.length - 1000);
      const saved = store.save(state);
      if (!saved || saved.persisted !== true) throw new Error("Browser storage is unavailable; the record was not saved.");
      return clone(state);
    };
    const createRecord = (state, collection, prefix, fields) => {
      const record = { ...clone(fields), [collection === "attendance" ? "attendanceId" : "recordId"]: idFactory(prefix), institutionId, createdAt: now(), updatedAt: now() };
      state[collection].push(record);
      return record;
    };
    function markAttendance(input) {
      const data = input || {};
      requireRole(["school_admin", "principal", "hod", "teacher"]);
      const classId = text(data.classId), date = text(data.date), rows = Array.isArray(data.records) ? data.records : [];
      activeClass(classId);
      if (!teacherCanClass(classId)) throw new Error("This class is outside your teaching or department scope.");
      if (!validDate(date)) throw new Error("Choose a valid attendance date.");
      if (!rows.length) throw new Error("Select at least one student for attendance.");
      const state = read(), allowed = ["present", "absent", "late", "excused"];
      rows.forEach(item => {
        const studentMembershipId = text(item.studentMembershipId), status = text(item.status);
        if (!allowed.includes(status)) throw new Error("Choose Present, Absent, Late or Excused for every student.");
        studentEnrolled(classId, studentMembershipId);
        const existing = state.attendance.find(row => row.classId === classId && row.date === date && row.studentMembershipId === studentMembershipId);
        if (existing) Object.assign(existing, { status, note: text(item.note).slice(0, 240), markedBy: text(actor.membershipId || actor.teacherMembershipId), updatedAt: now() });
        else createRecord(state, "attendance", "ATT", {
          classId, date, studentMembershipId, status, note: text(item.note).slice(0, 240),
          markedBy: text(actor.membershipId || actor.teacherMembershipId)
        });
      });
      commit(state, "mark", "attendance", classId + ":" + date);
      return state.attendance.filter(row => row.classId === classId && row.date === date).map(clone);
    }
    function listAttendance(filters) {
      const f = filters || {};
      return read().attendance.filter(row =>
        (!f.classId || row.classId === text(f.classId)) &&
        (!f.date || row.date === text(f.date)) &&
        (!f.studentMembershipId || row.studentMembershipId === text(f.studentMembershipId))
      ).sort((a, b) => a.date.localeCompare(b.date)).map(clone);
    }
    function createAssessment(input) {
      canManageAcademic();
      const data = input || {}, classId = text(data.classId), paper = clone(data.paperSnapshot);
      const classRow = activeClass(classId);
      if (role === "hod" && !teacherCanClass(classId)) throw new Error("This class is outside your department scope.");
      if (!paper || paper.kind !== "exam-paper-snapshot" || !Array.isArray(paper.questions) || !paper.questions.length) {
        throw new Error("Select a valid frozen question paper from Studio.");
      }
      const subjectId = text(data.subjectId || paper.subjectId);
      if (!subjectId) throw new Error("The paper must have a subject.");
      if (!(currentTenant().subjects || []).some(subject => subject.subjectId === subjectId && subject.status !== "inactive")) throw new Error("Choose a subject configured by this institution.");
      if (!text(paper.paperId)) throw new Error("The Studio paper snapshot must have a paper ID.");
      if (Array.isArray(classRow.subjectIds) && !classRow.subjectIds.includes(subjectId)) throw new Error("The selected subject is not assigned to this class.");
      if (data.examDate && !validDate(data.examDate)) throw new Error("Choose a valid examination date.");
      const maximum = Number(data.maxMarks || paper.totalMarks);
      if (!Number.isFinite(maximum) || maximum <= 0) throw new Error("The maximum marks must be greater than zero.");
      const state = read();
      if (state.assessments.some(row => row.paperId === text(paper.paperId) && row.classId === classId && row.status !== "cancelled")) {
        throw new Error("This Studio paper is already linked to an active assessment for the selected class.");
      }
      const row = createRecord(state, "assessments", "EXAM", {
        assessmentId: idFactory("EXAM"), title: text(data.title || paper.title || "Offline assessment").slice(0, 140),
        classId, subjectId, examDate: text(data.examDate), assessmentType: "offline",
        source: "Udbhava Studio", paperId: text(paper.paperId), paperSnapshot: paper,
        totalMarks: maximum, durationMinutes: Number(paper.durationMinutes) || null,
        status: "draft", createdByMembershipId: text(actor.membershipId) || null,
        publishedAt: null, resultsPublishedAt: null
      });
      commit(state, "create", "assessments", row.assessmentId);
      return clone(row);
    }
    function listAssessments(filters) {
      const f = filters || {};
      return read().assessments.filter(row =>
        (!f.classId || row.classId === text(f.classId)) &&
        (!f.status || row.status === text(f.status)) &&
        (!f.includeDrafts && f.studentView ? row.status === "published" : true)
      ).sort((a, b) => String(a.examDate || "").localeCompare(String(b.examDate || ""))).map(clone);
    }
    function publishAssessment(assessmentId) {
      canManageAcademic();
      const state = read(), row = state.assessments.find(item => item.assessmentId === text(assessmentId));
      if (!row) throw new Error("Assessment not found.");
      if (row.status === "cancelled") throw new Error("A cancelled assessment cannot be published.");
      row.status = "published"; row.publishedAt = now(); row.updatedAt = now();
      commit(state, "publish", "assessments", row.assessmentId);
      return clone(row);
    }
    function recordResult(input) {
      const data = input || {}, state = read(), assessment = state.assessments.find(row => row.assessmentId === text(data.assessmentId));
      if (!assessment || assessment.status === "cancelled") throw new Error("Choose an active assessment.");
      if (assessment.status !== "published") throw new Error("Publish the examination before entering student marks.");
      canRecordAcademic(assessment.classId);
      const studentMembershipId = text(data.studentMembershipId);
      studentEnrolled(assessment.classId, studentMembershipId);
      const marks = Number(data.marks);
      if (!Number.isFinite(marks) || marks < 0 || marks > Number(assessment.totalMarks)) throw new Error("Marks must be between zero and the assessment maximum.");
      const existing = state.results.find(row => row.assessmentId === assessment.assessmentId && row.studentMembershipId === studentMembershipId);
      if (existing && existing.status === "published" && !["school_admin", "principal"].includes(role) && !isPlatform) {
        throw new Error("Published results are locked. Ask the Institution Admin or Principal to correct them.");
      }
      const row = existing || createRecord(state, "results", "RES", {
        resultId: idFactory("RES"), assessmentId: assessment.assessmentId,
        studentMembershipId, classId: assessment.classId, subjectId: assessment.subjectId,
        status: "draft", publishedAt: null
      });
      Object.assign(row, { marks, totalMarks: Number(assessment.totalMarks), percentage: Math.round(marks / Number(assessment.totalMarks) * 10000) / 100,
        grade: text(data.grade).slice(0, 12), feedback: text(data.feedback).slice(0, 500),
        evaluatedByMembershipId: text(actor.membershipId || actor.teacherMembershipId) || null, updatedAt: now() });
      commit(state, existing ? "update" : "create", "results", row.resultId);
      return clone(row);
    }
    function publishResults(assessmentId) {
      requireRole(["school_admin", "principal"]);
      const state = read(), assessment = state.assessments.find(row => row.assessmentId === text(assessmentId));
      if (!assessment) throw new Error("Assessment not found.");
      if (assessment.status !== "published") throw new Error("Publish the examination before publishing student results.");
      const rows = state.results.filter(row => row.assessmentId === assessment.assessmentId);
      if (!rows.length) throw new Error("Record at least one student result before publishing.");
      rows.forEach(row => { row.status = "published"; row.publishedAt = now(); row.updatedAt = now(); });
      assessment.resultsPublishedAt = now(); assessment.updatedAt = now();
      commit(state, "publish", "results", assessment.assessmentId);
      return rows.map(clone);
    }
    function listPublishedResultsForStudent(studentMembershipId) {
      const id = text(studentMembershipId);
      if (!id || ((actor.role === "student" || role === "student") && (!actor.membershipId || actor.membershipId !== id))) return [];
      if (memberships().length && !membership(id, "student")) return [];
      return read().results.filter(row => row.studentMembershipId === id && row.status === "published")
        .map(row => {
          const assessment = read().assessments.find(item => item.assessmentId === row.assessmentId);
          return assessment ? { ...clone(row), assessment: { assessmentId: assessment.assessmentId, title: assessment.title, examDate: assessment.examDate, subjectId: assessment.subjectId, paperId: assessment.paperId } } : null;
        }).filter(Boolean).sort((a, b) => String(b.assessment.examDate || "").localeCompare(String(a.assessment.examDate || "")));
    }
    function createPlacementOpportunity(input) {
      requireRole(["school_admin", "principal", "hod"]);
      const data = input || {}, title = text(data.title), organisation = text(data.organisation), deadline = text(data.deadline);
      if (!title || !organisation) throw new Error("Enter an opportunity title and organisation.");
      if (deadline && !validDate(deadline)) throw new Error("Choose a valid application deadline.");
      const state = read(), row = createRecord(state, "placementOpportunities", "PLC", {
        opportunityId: idFactory("PLC"), title: title.slice(0, 140), organisation: organisation.slice(0, 140),
        roleTitle: text(data.roleTitle).slice(0, 120), description: text(data.description).slice(0, 1000),
        eligibility: text(data.eligibility).slice(0, 500), deadline, status: "open",
        createdByMembershipId: text(actor.membershipId) || null
      });
      commit(state, "create", "placement-opportunities", row.opportunityId);
      return clone(row);
    }
    function listPlacementOpportunities(filters) {
      const f = filters || {};
      return read().placementOpportunities.filter(row =>
        (!f.openOnly || row.status === "open") &&
        (!f.search || (row.title + " " + row.organisation + " " + row.roleTitle).toLowerCase().includes(text(f.search).toLowerCase()))
      ).map(clone);
    }
    function applyForPlacement(input) {
      const data = input || {}, opportunityId = text(data.opportunityId), studentMembershipId = text(data.studentMembershipId);
      const row = read().placementOpportunities.find(item => item.opportunityId === opportunityId && item.status === "open");
      if (!row) throw new Error("This placement opportunity is not open.");
      if (actor.role !== "student" && role !== "student" && !isPlatform) throw new Error("Only a student can apply for a placement opportunity.");
      if ((actor.role === "student" || role === "student") && (!actor.membershipId || actor.membershipId !== studentMembershipId)) throw new Error("Your active student membership could not be resolved; you can apply only for your own student membership.");
      if (isInstitutionMember && actor.membershipId && actor.membershipId !== studentMembershipId) throw new Error("You can apply only for your own student membership.");
      if (memberships().length && !membership(studentMembershipId, "student")) throw new Error("Choose your own active student membership.");
      if (read().placementApplications.some(item => item.opportunityId === opportunityId && item.studentMembershipId === studentMembershipId)) {
        throw new Error("You have already applied for this opportunity.");
      }
      const state = read(), application = createRecord(state, "placementApplications", "APP", {
        applicationId: idFactory("APP"), opportunityId, studentMembershipId,
        status: "submitted", note: text(data.note).slice(0, 600)
      });
      commit(state, "apply", "placement-applications", application.applicationId);
      return clone(application);
    }
    function updatePlacementApplication(applicationId, status, note) {
      requireRole(["school_admin", "principal", "hod"]);
      const allowed = ["submitted", "shortlisted", "interview", "offered", "placed", "rejected", "withdrawn"];
      if (!allowed.includes(text(status))) throw new Error("Choose a valid application stage.");
      const state = read(), row = state.placementApplications.find(item => item.applicationId === text(applicationId));
      if (!row) throw new Error("Placement application not found.");
      Object.assign(row, { status: text(status), reviewNote: text(note).slice(0, 500), updatedAt: now() });
      commit(state, "update", "placement-applications", row.applicationId);
      return clone(row);
    }
    function assignMentor(input) {
      requireRole(["school_admin", "principal", "hod"]);
      const data = input || {}, studentMembershipId = text(data.studentMembershipId), mentorMembershipId = text(data.mentorMembershipId);
      if (memberships().length && !membership(studentMembershipId, "student")) throw new Error("Choose a student in this institution.");
      if (memberships().length && !membership(mentorMembershipId, "teacher")) throw new Error("Choose a Teacher membership in this institution as mentor.");
      const state = read();
      const existing = state.mentoringRelationships.find(row => row.studentMembershipId === studentMembershipId && row.status === "active");
      if (existing) throw new Error("This student already has an active mentor. End that relationship before assigning another.");
      const row = createRecord(state, "mentoringRelationships", "MTR", {
        relationshipId: idFactory("MTR"), studentMembershipId, mentorMembershipId,
        focus: text(data.focus).slice(0, 240), status: "active"
      });
      commit(state, "assign", "mentoring-relationships", row.relationshipId);
      return clone(row);
    }
    function addMentoringCheckin(input) {
      const data = input || {}, state = read(), relationship = state.mentoringRelationships.find(row =>
        row.relationshipId === text(data.relationshipId) && row.status === "active");
      if (!relationship) throw new Error("Active mentoring relationship not found.");
      requireRole(["school_admin", "principal", "hod", "teacher"]);
      const actorMembership = text(actor.membershipId || actor.teacherMembershipId);
      if (!isPlatform && role === "teacher" && actorMembership !== relationship.mentorMembershipId) throw new Error("Only the assigned mentor can add this check-in.");
      const checkinDate = text(data.date);
      if (!validDate(checkinDate)) throw new Error("Choose a valid mentoring check-in date.");
      const row = createRecord(state, "mentoringCheckins", "CHK", {
        checkinId: idFactory("CHK"), relationshipId: relationship.relationshipId,
        date: checkinDate, summary: text(data.summary).slice(0, 1200),
        nextAction: text(data.nextAction).slice(0, 500), visibility: "student-and-mentor"
      });
      commit(state, "create", "mentoring-checkins", row.checkinId);
      return clone(row);
    }
    function addAccreditationCriterion(input) {
      requireRole(["school_admin", "principal"]);
      const data = input || {}, code = text(data.code), title = text(data.title);
      if (!code || !title) throw new Error("Enter a criterion code and title.");
      const state = read();
      if (state.accreditationCriteria.some(row => row.code.toLowerCase() === code.toLowerCase())) throw new Error("That criterion code already exists.");
      const row = createRecord(state, "accreditationCriteria", "CRI", {
        criterionId: idFactory("CRI"), code: code.slice(0, 40), title: title.slice(0, 180),
        framework: text(data.framework).slice(0, 120), description: text(data.description).slice(0, 1000),
        status: "active"
      });
      commit(state, "create", "accreditation-criteria", row.criterionId);
      return clone(row);
    }
    function addAccreditationEvidence(input) {
      requireRole(["school_admin", "principal", "hod", "teacher"]);
      const data = input || {}, state = read(), criterion = state.accreditationCriteria.find(row => row.criterionId === text(data.criterionId));
      if (!criterion) throw new Error("Choose an existing accreditation criterion.");
      const title = text(data.title);
      if (!title) throw new Error("Enter an evidence title.");
      const row = createRecord(state, "accreditationEvidence", "EVD", {
        evidenceId: idFactory("EVD"), criterionId: criterion.criterionId, title: title.slice(0, 180),
        reference: text(data.reference).slice(0, 500), notes: text(data.notes).slice(0, 1000),
        status: "submitted", submittedByMembershipId: text(actor.membershipId) || null
      });
      commit(state, "submit", "accreditation-evidence", row.evidenceId);
      return clone(row);
    }
    function addAlumnus(input) {
      requireRole(["school_admin", "principal"]);
      const data = input || {}, name = text(data.name), passingYear = Number(data.passingYear);
      if (!name) throw new Error("Enter an alumnus name.");
      if (!Number.isInteger(passingYear) || passingYear < 1900 || passingYear > new Date(now()).getUTCFullYear() + 10) throw new Error("Enter a valid passing year.");
      const state = read();
      const row = createRecord(state, "alumni", "ALM", {
        alumnusId: idFactory("ALM"), name: name.slice(0, 140),
        passingYear, programme: text(data.programme).slice(0, 120),
        currentOrganisation: text(data.currentOrganisation).slice(0, 160),
        contactReference: text(data.contactReference).slice(0, 180), notes: text(data.notes).slice(0, 500),
        status: "active"
      });
      commit(state, "create", "alumni", row.alumnusId);
      return clone(row);
    }
    function addLibraryItem(input) {
      requireRole(["school_admin", "principal"]);
      const data = input || {}, title = text(data.title), copies = Number(data.copies);
      if (!title || !Number.isInteger(copies) || copies < 1 || copies > 10000) throw new Error("Enter a title and a copy count from 1 to 10,000.");
      const state = read();
      const row = createRecord(state, "libraryItems", "LIB", {
        itemId: idFactory("LIB"), title: title.slice(0, 180),
        author: text(data.author).slice(0, 140), isbn: text(data.isbn).slice(0, 40),
        category: text(data.category).slice(0, 80), totalCopies: copies, status: "active"
      });
      commit(state, "create", "library-items", row.itemId);
      return clone(row);
    }
    function issueLibraryItem(input) {
      const data = input || {}, itemId = text(data.itemId), borrowerMembershipId = text(data.borrowerMembershipId);
      requireRole(["school_admin", "principal", "hod", "teacher", "student"]);
      if (role === "student" && (!actor.membershipId || actor.membershipId !== borrowerMembershipId)) throw new Error("Your active student membership could not be resolved; students can issue items only against their own membership.");
      const state = read(), item = state.libraryItems.find(row => row.itemId === itemId && row.status === "active");
      if (!item) throw new Error("Choose an active library item.");
      if (memberships().length && !membership(borrowerMembershipId)) throw new Error("Choose a borrower membership in this institution.");
      const open = state.libraryLoans.filter(row => row.itemId === itemId && row.status === "issued").length;
      if (open >= Number(item.totalCopies)) throw new Error("No copies are currently available.");
      const dueDate = text(data.dueDate);
      if (!validDate(dueDate)) throw new Error("Choose a valid due date.");
      const row = createRecord(state, "libraryLoans", "LOAN", {
        loanId: idFactory("LOAN"), itemId, borrowerMembershipId,
        issuedDate: text(data.issuedDate) || now().slice(0, 10), dueDate,
        status: "issued", returnedAt: null
      });
      commit(state, "issue", "library-loans", row.loanId);
      return clone(row);
    }
    function returnLibraryItem(loanId) {
      requireRole(["school_admin", "principal", "hod", "teacher"]);
      const state = read(), row = state.libraryLoans.find(item => item.loanId === text(loanId) && item.status === "issued");
      if (!row) throw new Error("An active library loan was not found.");
      row.status = "returned"; row.returnedAt = now(); row.updatedAt = now();
      commit(state, "return", "library-loans", row.loanId);
      return clone(row);
    }
    function createAnnouncement(input) {
      requireRole(["school_admin", "principal", "hod"]);
      const data = input || {}, title = text(data.title), message = text(data.message);
      if (!title || !message) throw new Error("Enter an announcement title and message.");
      const audience = text(data.audience || "institution");
      if (!["institution","students","staff","parents"].includes(audience)) throw new Error("Choose a valid institution announcement audience.");
      const state = read();
      const row = createRecord(state, "communications", "MSG", {
        communicationId: idFactory("MSG"), title: title.slice(0, 180),
        message: message.slice(0, 3000), audience,
        status: "published", delivery: "in-app-local-only", publishedAt: now()
      });
      commit(state, "publish", "communications", row.communicationId);
      return clone(row);
    }
    function listAnnouncements() {
      const audience = role === "student" ? "students" : ["school_admin","principal","hod","teacher","institution_viewer"].includes(role) ? "staff" : "";
      return read().communications.filter(row => row.status === "published" &&
        (isPlatform || row.audience === "institution" || (!!audience && row.audience === audience)))
        .sort((a, b) => String(b.publishedAt || "").localeCompare(String(a.publishedAt || ""))).map(clone);
    }
    function markAnnouncementRead(communicationId, membershipId) {
      const id = text(communicationId), memberId = text(membershipId);
      if (!id || !memberId) throw new Error("A communication and recipient membership are required.");
      const state = read();
      if (memberships().length && !membership(memberId)) throw new Error("Choose an active recipient membership in this institution.");
      if ((actor.role === "student" || role === "student") && (!actor.membershipId || actor.membershipId !== memberId)) throw new Error("Your active student membership could not be resolved; students can mark notices as read only for their own membership.");
      if (!listAnnouncements().some(row => row.communicationId === id)) throw new Error("This announcement is not available to the current audience.");
      const existing = state.communicationReads.find(row => row.communicationId === id && row.membershipId === memberId);
      if (existing) return clone(existing);
      const row = createRecord(state, "communicationReads", "READ", { readId: idFactory("READ"), communicationId: id, membershipId: memberId, readAt: now() });
      commit(state, "read", "communication-reads", row.readId);
      return clone(row);
    }
    function getState() { return clone(read()); }
    return Object.freeze({
      institutionId, role, localOnly: true, serverAuthoritative: false,
      markAttendance, listAttendance, createAssessment, listAssessments, publishAssessment,
      recordResult, publishResults, listPublishedResultsForStudent,
      createPlacementOpportunity, listPlacementOpportunities, applyForPlacement, updatePlacementApplication,
      assignMentor, addMentoringCheckin, addAccreditationCriterion, addAccreditationEvidence,
      addAlumnus, addLibraryItem, issueLibraryItem, returnLibraryItem,
      createAnnouncement, listAnnouncements, markAnnouncementRead, getState
    });
  }
  return Object.freeze({ VERSION, KIND, COLLECTIONS: COLLECTIONS.slice(), createInstitutionExpansionService });
});
