/* Shared Phase 3–5 Campus/Learn workspace controller. */
(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const page = document.body?.dataset.expansionPage || "";
  const status = (message, bad = false) => {
    const node = $("expansionStatus");
    if (node) { node.textContent = message; node.classList.toggle("is-error", !!bad); }
  };
  const text = value => String(value == null ? "" : value).trim();
  const dateToday = () => new Date().toISOString().slice(0, 10);
  const label = (value, fallback = "—") => text(value) || fallback;
  const safe = value => String(value == null ? "" : value);
  const escape = value => safe(value).replace(/[&<>"']/g, ch => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[ch]));
  let auth = null, institutionId = "", actor = null, tenant = {}, service = null;
  let papers = [], assessmentRows = [], roster = [], opportunities = [], relationships = [];
  const iam = () => window.ExamGuruLocalIAM;
  const institutionDb = () => window.ExamGuruInstitutionData;
  const nameForMembership = id => {
    const row = iam()?.allUsers?.().find(user => (user.roles || []).some(role => role.membershipId === id && role.institutionId === institutionId));
    return row?.displayName || row?.username || id;
  };
  const resolveStudentMembership = () => {
    const all = iam()?.allUsers?.() || [];
    const identities = [auth?.username, auth?.userId, auth?.studentId].map(value => String(value || "").trim().toLowerCase()).filter(Boolean);
    const byUser = all.find(user => [user.username, user.userId, user.studentId].some(value => identities.includes(String(value || "").trim().toLowerCase())));
    const membership = (byUser?.roles || []).find(row => row.role === "student" && row.institutionId === institutionId);
    return auth?.membershipId || membership?.membershipId || auth?.studentMembershipId || "";
  };
  function resolveContext() {
    if (auth.role === "admin") {
      const list = iam()?.institutions?.() || [];
      const field = $("expansionInstitution");
      if (!field) {
        institutionId = sessionStorage.getItem("examguru_active_institution_v1") || institutionDb()?.currentInstitutionId?.() || "";
      }
      if (field) {
        field.replaceChildren(new Option("Choose institution", ""));
        list.forEach(item => field.add(new Option(item.name + " · " + item.institutionType, item.institutionId)));
        const preferred = list.some(item => item.institutionId === institutionDb()?.currentInstitutionId())
          ? institutionDb().currentInstitutionId() : (list[0]?.institutionId || "");
        field.value = institutionId || preferred;
        institutionId = field.value;
        field.hidden = false;
        if (field.dataset.expansionBound !== "1") field.addEventListener("change", () => {
          institutionId = field.value;
          try { institutionDb()?.setInstitution(institutionId); } catch (_) {}
          initialiseWorkspace();
        });
        field.dataset.expansionBound = "1";
      }
    } else if (auth.role === "institution") {
      institutionId = text(auth.institutionId);
      try { institutionDb()?.setInstitution(institutionId); } catch (_) {}
    } else if (auth.role === "student") {
      institutionId = text(auth.institutionId);
      if (!institutionId) {
        const all = iam()?.allUsers?.() || [];
        const identities = [auth.username, auth.userId, auth.studentId].map(value => String(value || "").trim().toLowerCase()).filter(Boolean);
        const user = all.find(item => [item.username, item.userId, item.studentId].some(value => identities.includes(String(value || "").trim().toLowerCase())));
        institutionId = (user?.roles || []).find(row => row.role === "student")?.institutionId || "";
      }
      if (institutionId) try { institutionDb()?.setInstitution(institutionId); } catch (_) {}
    }
    if (!institutionId) return false;
    tenant = institutionDb()?.getStateFor(institutionId) || {};
    actor = { ...auth, institutionId, membershipId: auth.membershipId || auth.teacherMembershipId || resolveStudentMembership() };
    service = window.UdbhavaInstitutionExpansion.createInstitutionExpansionService({
      storage: window.C10Storage, institutionId, actor, tenantData: tenant, iam: iam()
    });
    const inst = iam()?.findInstitution?.(institutionId);
    const name = inst?.name || institutionId;
    const scope = $("expansionScope");
    if (scope) scope.textContent = name + " · " + (service.localOnly ? "Browser-local preview data" : "Institution data");
    const notice = $("expansionLocalNotice");
    if (notice) notice.textContent = "Local-first preview: these new Phase 3–5 records stay in this browser and are not synchronised across devices. Role checks here are workflow guidance, not server-enforced security.";
    return true;
  }
  function membershipRows(role) {
    return (iam()?.allUsers?.() || []).flatMap(user => (user.roles || [])
      .filter(item => item.institutionId === institutionId && item.role === role && item.membershipId)
      .map(item => ({ value: item.membershipId, label: (user.displayName || user.username || item.membershipId) + " · " + item.membershipId })));
  }
  function fillSubjectsForClass(classId) {
    const row = (tenant.classes || []).find(item => item.classId === classId);
    const ids = row?.subjectIds || [];
    const subjects = (tenant.subjects || []).filter(subject => ids.includes(subject.subjectId))
      .map(subject => ({ value:subject.subjectId, label:subject.name || subject.subjectId }));
    fillSelect("assessmentSubject", subjects, subjects.length ? "Choose Campus subject" : "No subject mapped to this class");
  }
  function classRows() {
    let rows = (tenant.classes || []).filter(row => row.status !== "inactive");
    const membershipId = text(actor?.teacherMembershipId || actor?.membershipId);
    if (service?.role === "teacher") {
      const assigned = new Set((tenant.assignments || []).filter(row =>
        row.status !== "inactive" && row.teacherMembershipId === membershipId).map(row => row.classId));
      rows = rows.filter(row => assigned.has(row.classId));
    } else if (service?.role === "hod") {
      const departments = (tenant.departments || []).filter(row => row.status !== "inactive" && row.hodMembershipId === membershipId);
      const departmentIds = new Set(departments.map(row => row.departmentId));
      const assigned = new Set(departments.flatMap(row => row.classIds || []));
      rows = rows.filter(row => assigned.has(row.classId) || departmentIds.has(row.departmentId));
    }
    return rows.map(row => ({ value: row.classId, label: row.name || row.label || row.classId }));
  }
  function studentRows(classId) {
    const enrolments = (tenant.enrolments || []).filter(row => row.status !== "inactive" && (!classId || row.classId === classId));
    return enrolments.map(row => ({ value: row.studentMembershipId, label: nameForMembership(row.studentMembershipId) }));
  }
  function fillSelect(id, items, placeholder, selected) {
    const el = $(id); if (!el) return;
    const prior = selected !== undefined ? selected : el.value;
    el.replaceChildren(new Option(placeholder || "Choose", ""));
    items.forEach(item => el.add(new Option(item.label, item.value)));
    if (items.some(item => item.value === prior)) el.value = prior;
  }
  function card(host, title, detail, statusText) {
    const article = document.createElement("article"); article.className = "expansion-record";
    const heading = document.createElement("h3"); heading.textContent = title;
    const body = document.createElement("p"); body.textContent = detail;
    article.append(heading, body);
    if (statusText) { const tag = document.createElement("span"); tag.className = "expansion-tag"; tag.textContent = statusText; article.append(tag); }
    host.append(article);
    return article;
  }
  function empty(host, message) {
    host.replaceChildren();
    const p = document.createElement("p"); p.className = "expansion-empty"; p.textContent = message; host.append(p);
  }
  function addButton(host, caption, action, variant) {
    const button = document.createElement("button"); button.type = "button"; button.className = "expansion-button" + (variant ? " " + variant : "");
    button.textContent = caption; button.addEventListener("click", action); host.append(button); return button;
  }
  function setForm(id, fn) {
    const form = $(id); if (!form) return;
    if (form.dataset.expansionBound === "1") return;
    form.dataset.expansionBound = "1";
    form.addEventListener("submit", event => {
      event.preventDefault();
      try { fn(new FormData(form)); form.reset(); status("Saved successfully."); renderAll(); }
      catch (error) { status(error.message || "Could not save this record.", true); }
    });
  }
  const val = (form, key) => text(form.get(key));
  async function loadStudioPapers() {
    papers = [];
    try {
      const response = await fetch("./data/exam-papers/profile-registry.json", { cache: "no-store" });
      if (response.ok) {
        const registry = await response.json();
        for (const profile of (registry.profiles || []).filter(row => row.enabled !== false)) {
          const storageId = profile.profileId === registry.defaultProfileId ? "class10-science" : profile.profileId;
          const store = window.C10Storage.createLocalStore({
            kind: "exam-paper-drafts", recordId: storageId, studentId: "",
            defaults: () => ({ drafts: [] }), validate: value => !!value && Array.isArray(value.drafts)
          });
          (store.load().drafts || []).filter(row => row?.kind === "exam-paper-snapshot" && Array.isArray(row.questions))
            .forEach(row => papers.push({ paper: row, profileId: profile.profileId, label: profile.title || row.title }));
        }
      }
    } catch (_) {}
    try {
      const own = window.ExamGuruInstitutionContent?.list?.();
      (own?.papers || []).filter(row => row.kind === "exam-paper-snapshot" && Array.isArray(row.questions))
        .forEach(row => papers.push({ paper: row, profileId: "institution-content", label: "Institution Content Studio" }));
    } catch (_) {}
    const options = papers.map((row, index) => ({ value: String(index), label: row.paper.title + " · " + row.label }));
    fillSelect("assessmentPaper", options, papers.length ? "Choose a Studio question paper" : "No local Studio papers found");
    const note = $("studioPaperHint");
    if (note) note.textContent = papers.length
      ? papers.length + " existing Studio / institution paper snapshot(s) found in this browser."
      : "Generate and save a question paper in Studio on this browser first. The paper bank itself is not changed here.";
  }
  function initialiseSelectors() {
    const classes = classRows();
    ["attendanceClass", "assessmentClass", "resultAssessmentClass"].forEach(id => fillSelect(id, classes, "Choose class"));
    const students = studentRows();
    fillSelect("resultStudent", students, "Choose student");
    const initialClass = classRows()[0]?.value || "";
    fillSubjectsForClass(initialClass);
    fillSelect("mentorStudent", students, "Choose student");
    fillSelect("issueBorrower", [...studentRows(), ...membershipRows("teacher")], "Choose borrower");
    fillSelect("mentorTeacher", membershipRows("teacher"), "Choose mentor / teacher");
    const today = dateToday();
    ["attendanceDate", "careerCheckinDate"].forEach(id => { if ($(id) && !$(id).value) $(id).value = today; });
    fillSelect("placementOpportunity", [], "Choose opportunity");
    fillSelect("mentorRelationship", [], "Choose mentoring relationship");
    fillSelect("evidenceCriterion", [], "Choose criterion");
    fillSelect("libraryItem", [], "Choose library item");
    fillSelect("libraryLoan", [], "Choose active loan");
    fillSelect("resultAssessment", [], "Choose assessment");
  }
  function renderAssessmentReports() {
    const level = $("assessmentReportLevel")?.value || "institution";
    const branchField = $("assessmentReportCampusField"), departmentField = $("assessmentReportDepartmentField"), classField = $("assessmentReportClassField");
    if (branchField) branchField.hidden = level !== "campus";
    if (departmentField) departmentField.hidden = level !== "department";
    if (classField) classField.hidden = level !== "class";
    fillSelect("assessmentReportCampus", (tenant.branches || []).filter(row => row.status !== "inactive").map(row => ({value:row.branchId,label:row.name || row.branchId})), "Choose campus");
    fillSelect("assessmentReportDepartment", (tenant.departments || []).filter(row => row.status !== "inactive").map(row => ({value:row.departmentId,label:row.name || row.departmentId})), "Choose department");
    fillSelect("assessmentReportClass", (tenant.classes || []).filter(row => row.status !== "inactive").map(row => ({value:row.classId,label:row.name || row.classId})), "Choose class");
    const state = service.getState(), assessments = state.assessments || [], published = (state.results || []).filter(row => row.status === "published");
    const classesById = new Map((tenant.classes || []).map(row => [row.classId,row]));
    const departments = tenant.departments || [];
    let rows = published.map(result => {
      const assessment = assessments.find(item => item.assessmentId === result.assessmentId);
      const classRow = classesById.get(assessment?.classId);
      const department = departments.find(item => (item.classIds || []).includes(assessment?.classId));
      return {...result,assessment,classRow,department};
    }).filter(row => row.assessment && row.classRow);
    const visibleClassIds = new Set(classRows().map(row => row.value));
    rows = rows.filter(row => visibleClassIds.has(row.assessment.classId));
    if (level === "campus") rows = rows.filter(row => row.classRow.branchId === $("assessmentReportCampus")?.value);
    if (level === "department") rows = rows.filter(row => row.department?.departmentId === $("assessmentReportDepartment")?.value);
    if (level === "class") rows = rows.filter(row => row.assessment.classId === $("assessmentReportClass")?.value);
    const percentages = rows.map(row => Number(row.percentage)).filter(Number.isFinite);
    const average = percentages.length ? percentages.reduce((sum,value)=>sum+value,0)/percentages.length : 0;
    const assessmentsCount = new Set(rows.map(row=>row.assessmentId)).size;
    const summary = $("assessmentReportSummary");
    if (summary) {
      summary.replaceChildren();
      [[String(assessmentsCount),"Published assessments"],[String(rows.length),"Student results"],[percentages.length?average.toFixed(1)+"%":"—","Average score"]].forEach(([value,title])=>{
        const tile=document.createElement("article");tile.className="expansion-metric";
        const strong=document.createElement("strong");strong.textContent=value;
        const caption=document.createElement("span");caption.textContent=title;tile.append(strong,caption);summary.append(tile);
      });
    }
    const host = $("assessmentReportBreakdown");
    if (!host) return;
    const grouped = new Map();
    rows.forEach(row=>{
      const key = row.studentMembershipId;
      if(!grouped.has(key))grouped.set(key,[]);
      grouped.get(key).push(row);
    });
    const userByMembership = new Map();
    (iam()?.allUsers?.() || []).forEach(user=>(user.roles||[]).forEach(role=>{
      if(role.membershipId)userByMembership.set(role.membershipId,user);
    }));
    host.replaceChildren();
    if(!rows.length){empty(host,"No published student results match this reporting level yet.");return;}
    [...grouped.entries()].sort((a,b)=>{
      const nameA=userByMembership.get(a[0])?.displayName||a[0],nameB=userByMembership.get(b[0])?.displayName||b[0];
      return nameA.localeCompare(nameB);
    }).forEach(([membershipId,items])=>{
      const values=items.map(item=>Number(item.percentage)).filter(Number.isFinite);
      const avg=values.length?values.reduce((sum,value)=>sum+value,0)/values.length:0;
      const student=userByMembership.get(membershipId);
      const classNames=[...new Set(items.map(item=>item.classRow?.name).filter(Boolean))].join(", ");
      card(host,student?.displayName||"Student",items.length+" published assessment(s) · "+(values.length?avg.toFixed(1)+"% average":"No percentage data")+" · "+classNames,"Student performance");
    });
  }
  function renderAttendanceRoster() {
    const host = $("attendanceRoster"); if (!host) return;
    const classId = $("attendanceClass")?.value || classRows()[0]?.value || "";
    const date = $("attendanceDate")?.value || dateToday();
    const students = studentRows(classId);
    if (!students.length) return empty(host, "No enrolled students are available for this class yet.");
    const existing = new Map(service.listAttendance({ classId, date }).map(row => [row.studentMembershipId, row]));
    host.replaceChildren();
    students.forEach(student => {
      const row = document.createElement("div"); row.className = "attendance-row";
      const name = document.createElement("strong"); name.textContent = student.label;
      const statusSelect = document.createElement("select"); statusSelect.dataset.studentMembershipId = student.value;
      [["present","Present"],["absent","Absent"],["late","Late"],["excused","Excused"]].forEach(([value, title]) => statusSelect.add(new Option(title, value)));
      statusSelect.value = existing.get(student.value)?.status || "present";
      row.append(name, statusSelect); host.append(row);
    });
  }
  function renderAssessments() {
    const host = $("assessmentList"); if (!host) return;
    const visibleClassIds = new Set(classRows().map(row => row.value));
    assessmentRows = service.listAssessments().filter(row => visibleClassIds.has(row.classId));
    if (!assessmentRows.length) empty(host, "No offline assessments have been created yet.");
    else {
      host.replaceChildren();
      assessmentRows.forEach(row => {
        const item = card(host, row.title, (row.examDate || "Date not set") + " · " + row.classId + " · " + row.subjectId + " · " + row.totalMarks + " marks", row.status);
        addButton(item, "Select for results", () => { fillSelect("resultAssessment", assessmentRows.map(x => ({ value:x.assessmentId, label:x.title+" · "+x.classId })), "Choose assessment", row.assessmentId); updateResultStudents(); });
        if (row.status !== "published" && ["platform_admin","school_admin","principal","hod"].includes(service.role))
          addButton(item, "Publish exam", () => { try { service.publishAssessment(row.assessmentId); status("Assessment published."); renderAll(); } catch (e) { status(e.message, true); } }, "secondary");
      });
    }
    fillSelect("resultAssessment", assessmentRows.map(row => ({ value:row.assessmentId, label:row.title+" · "+row.classId })), "Choose assessment");
    updateResultStudents();
  }
  function updateResultStudents() {
    const assessment = assessmentRows.find(row => row.assessmentId === $("resultAssessment")?.value);
    fillSelect("resultStudent", studentRows(assessment?.classId), "Choose student");
  }
  function renderResults() {
    const host = $("resultList"); if (!host) return;
    const visibleClassIds = new Set(classRows().map(row => row.value));
    const rows = service.getState().results.filter(row => visibleClassIds.has(row.classId));
    if (!rows.length) return empty(host, "No marks have been entered yet.");
    host.replaceChildren();
    rows.slice().reverse().forEach(row => {
      const assessment = assessmentRows.find(item => item.assessmentId === row.assessmentId);
      card(host, nameForMembership(row.studentMembershipId) + " · " + (assessment?.title || "Assessment"),
        row.marks + " / " + row.totalMarks + " (" + row.percentage + "%)" + (row.feedback ? " · " + row.feedback : ""), row.status);
    });
  }
  function renderCareer() {
    const state = service.getState(), studentId = actor.membershipId;
    opportunities = service.listPlacementOpportunities();
    const host = $("placementList");
    if (host) {
      if (!opportunities.length) empty(host, "No placement opportunities have been posted yet.");
      else {
        host.replaceChildren();
        opportunities.forEach(row => {
          const item = card(host, row.title + " · " + row.organisation, [row.roleTitle, row.eligibility, row.deadline ? "Apply by " + row.deadline : ""].filter(Boolean).join(" · "), row.status);
          if (actor.role === "student" && row.status === "open")
            addButton(item, "Apply", () => { try { service.applyForPlacement({ opportunityId: row.opportunityId, studentMembershipId: studentId }); status("Application submitted."); renderAll(); } catch (e) { status(e.message, true); } });
        });
      }
    }
    fillSelect("placementOpportunity", opportunities.filter(row => row.status === "open").map(row => ({ value:row.opportunityId, label:row.title+" · "+row.organisation })), "Choose opportunity");
    const appHost = $("placementApplicationList");
    if (appHost) {
      const apps = state.placementApplications.filter(row => actor.role !== "student" || row.studentMembershipId === studentId);
      if (!apps.length) empty(appHost, "No placement applications have been submitted.");
      else {
        appHost.replaceChildren();
        apps.forEach(row => {
          const opp = opportunities.find(item => item.opportunityId === row.opportunityId);
          const item = card(appHost, nameForMembership(row.studentMembershipId) + " · " + (opp?.title || "Opportunity"),
            (opp?.organisation || "") + (row.reviewNote ? " · " + row.reviewNote : ""), row.status);
          if (["platform_admin","school_admin","principal","hod"].includes(service.role)) {
            const select = document.createElement("select");
            ["submitted","shortlisted","interview","offered","placed","rejected","withdrawn"].forEach(value => select.add(new Option(value, value)));
            select.value = row.status; item.append(select);
            addButton(item, "Update stage", () => { try { service.updatePlacementApplication(row.applicationId, select.value, ""); status("Application stage updated."); renderAll(); } catch (e) { status(e.message, true); } });
          }
        });
      }
    }
    relationships = state.mentoringRelationships.filter(row => actor.role === "student" ? row.studentMembershipId === studentId : service.role === "teacher" ? row.mentorMembershipId === text(actor.teacherMembershipId || actor.membershipId) : true);
    fillSelect("mentorRelationship", relationships.filter(row => row.status === "active").map(row => ({ value:row.relationshipId, label:nameForMembership(row.studentMembershipId)+" · "+nameForMembership(row.mentorMembershipId) })), "Choose relationship");
    const mentorHost = actor.role === "student" ? $("mentoringListStudent") : $("mentoringList");
    if (mentorHost) {
      if (!relationships.length) empty(mentorHost, "No mentoring relationships have been assigned.");
      else {
        mentorHost.replaceChildren();
        relationships.forEach(row => {
          const item = card(mentorHost, nameForMembership(row.studentMembershipId), "Mentor: "+nameForMembership(row.mentorMembershipId)+" · "+label(row.focus), row.status);
          state.mentoringCheckins.filter(checkin => checkin.relationshipId === row.relationshipId).forEach(checkin =>
            card(item, checkin.date, checkin.summary + (checkin.nextAction ? " · Next: "+checkin.nextAction : ""), "Check-in"));
        });
      }
    }
  }
  function renderExcellence() {
    const state = service.getState();
    const host = $("criteriaList");
    if (host) {
      if (!state.accreditationCriteria.length) empty(host, "No accreditation criteria have been added.");
      else { host.replaceChildren(); state.accreditationCriteria.forEach(row => card(host, row.code+" · "+row.title, row.framework+" · "+row.description, row.status)); }
    }
    fillSelect("evidenceCriterion", state.accreditationCriteria.map(row => ({ value:row.criterionId, label:row.code+" · "+row.title })), "Choose criterion");
    const evidenceHost = $("evidenceList");
    if (evidenceHost) {
      if (!state.accreditationEvidence.length) empty(evidenceHost, "No evidence records have been submitted.");
      else { evidenceHost.replaceChildren(); state.accreditationEvidence.forEach(row => card(evidenceHost, row.title, row.reference+" · "+row.notes, row.status)); }
    }
    const alumniHost = $("alumniList");
    if (alumniHost) {
      if (!state.alumni.length) empty(alumniHost, "No alumni records have been added.");
      else { alumniHost.replaceChildren(); state.alumni.forEach(row => card(alumniHost, row.name, row.passingYear+" · "+row.programme+" · "+row.currentOrganisation, row.status)); }
    }
    const libraryHost = $("libraryList");
    if (libraryHost) {
      if (!state.libraryItems.length) empty(libraryHost, "No library inventory has been recorded.");
      else {
        libraryHost.replaceChildren();
        state.libraryItems.forEach(row => {
          const issued = state.libraryLoans.filter(loan => loan.itemId === row.itemId && loan.status === "issued").length;
          card(libraryHost, row.title, [row.author, row.category, "Available "+Math.max(0,row.totalCopies-issued)+" / "+row.totalCopies].filter(Boolean).join(" · "), row.status);
        });
      }
    }
    fillSelect("libraryItem", state.libraryItems.filter(row => row.status === "active").map(row => ({ value:row.itemId, label:row.title })), "Choose library item");
    const activeLoans = state.libraryLoans.filter(row => row.status === "issued");
    fillSelect("libraryLoan", activeLoans.map(row => ({ value:row.loanId, label:nameForMembership(row.borrowerMembershipId)+" · "+(state.libraryItems.find(item=>item.itemId===row.itemId)?.title||row.itemId) })), "Choose active loan");
    const communicationsHost = $("communicationList");
    if (communicationsHost) {
      const messages = service.listAnnouncements();
      if (!messages.length) empty(communicationsHost, "No announcements have been published.");
      else {
        communicationsHost.replaceChildren();
        messages.forEach(row => {
          const item = card(communicationsHost, row.title, row.message, row.audience);
          if (actor.membershipId) addButton(item, "Mark as read", () => { try { service.markAnnouncementRead(row.communicationId, actor.membershipId); status("Announcement marked as read."); } catch(e) { status(e.message, true); } }, "secondary");
        });
      }
    }
  }
  function renderStudentCampus() {
    const state = service.getState(), memberId = actor.membershipId || resolveStudentMembership();
    const messagesHost = $("studentAnnouncements");
    if (messagesHost) {
      const messages = service.listAnnouncements();
      if (!messages.length) empty(messagesHost, "No institution announcements have been published for students.");
      else {
        messagesHost.replaceChildren();
        messages.forEach(row => {
          const item = card(messagesHost, row.title, row.message, row.publishedAt?.slice(0,10) || "Notice");
          addButton(item, "Mark as read", () => {
            try { service.markAnnouncementRead(row.communicationId, memberId); status("Announcement marked as read."); }
            catch (error) { status(error.message, true); }
          }, "secondary");
        });
      }
    }
    const itemsHost = $("studentLibraryList");
    const activeItems = state.libraryItems.filter(row => row.status === "active");
    if (itemsHost) {
      if (!activeItems.length) empty(itemsHost, "The institution library catalogue is empty.");
      else {
        itemsHost.replaceChildren();
        activeItems.forEach(row => {
          const issued = state.libraryLoans.filter(loan => loan.itemId === row.itemId && loan.status === "issued").length;
          card(itemsHost, row.title, [row.author, row.category, Math.max(0,row.totalCopies-issued)+" of "+row.totalCopies+" copies available"].filter(Boolean).join(" · "), "Library");
        });
      }
    }
    fillSelect("studentLibraryItem", activeItems.filter(row => state.libraryLoans.filter(loan => loan.itemId === row.itemId && loan.status === "issued").length < Number(row.totalCopies))
      .map(row => ({value:row.itemId,label:row.title})), "Choose available library item");
    const loansHost = $("studentLibraryLoans");
    const loans = state.libraryLoans.filter(row => row.borrowerMembershipId === memberId).sort((a,b) => String(b.issuedDate||"").localeCompare(String(a.issuedDate||"")));
    if (loansHost) {
      if (!loans.length) empty(loansHost, "You have no library loans recorded.");
      else {
        loansHost.replaceChildren();
        loans.forEach(row => {
          const item = state.libraryItems.find(entry => entry.itemId === row.itemId);
          card(loansHost, item?.title || "Library item", "Issued "+row.issuedDate+" · Due "+row.dueDate, row.status);
        });
      }
    }
  }
  function renderStudentResults() {
    const host = $("studentResultList"); if (!host) return;
    const rows = service.listPublishedResultsForStudent(actor.membershipId || resolveStudentMembership());
    if (!rows.length) return empty(host, "No published examination results are available for this student yet.");
    host.replaceChildren();
    rows.forEach(row => card(host, row.assessment.title, row.assessment.examDate+" · "+row.assessment.subjectId+" · "+row.marks+" / "+row.totalMarks+" ("+row.percentage+"%)"+(row.feedback?" · "+row.feedback:""), "Published"));
  }
  function bindOnce(id, eventName, handler) {
    const element = $(id);
    if (!element || element.dataset.expansionBound === "1") return;
    element.dataset.expansionBound = "1";
    element.addEventListener(eventName, handler);
  }
  function bindForms() {
    setForm("attendanceForm", form => {
      const records = Array.from($("attendanceRoster")?.querySelectorAll("select[data-student-membership-id]") || []).map(select => ({
        studentMembershipId: select.dataset.studentMembershipId, status: select.value
      }));
      service.markAttendance({ classId:val(form,"classId"), date:val(form,"date"), records });
    });
    setForm("assessmentForm", form => {
      const source = papers[Number(val(form,"paperIndex"))];
      if (!source) throw new Error("Select a question paper generated in Studio.");
      const created = service.createAssessment({ title:val(form,"title"), classId:val(form,"classId"), subjectId:val(form,"subjectId"), examDate:val(form,"examDate"), paperSnapshot:source.paper });
      status("Offline assessment created from Studio paper "+created.paperId+".");
    });
    setForm("resultForm", form => service.recordResult({
      assessmentId:val(form,"assessmentId"), studentMembershipId:val(form,"studentMembershipId"),
      marks:val(form,"marks"), grade:val(form,"grade"), feedback:val(form,"feedback")
    }));
    setForm("placementForm", form => service.createPlacementOpportunity({
      title:val(form,"title"), organisation:val(form,"organisation"), roleTitle:val(form,"roleTitle"),
      description:val(form,"description"), eligibility:val(form,"eligibility"), deadline:val(form,"deadline")
    }));
    setForm("mentorForm", form => service.assignMentor({
      studentMembershipId:val(form,"studentMembershipId"), mentorMembershipId:val(form,"mentorMembershipId"), focus:val(form,"focus")
    }));
    setForm("mentorCheckinForm", form => service.addMentoringCheckin({
      relationshipId:val(form,"relationshipId"), date:val(form,"date"), summary:val(form,"summary"), nextAction:val(form,"nextAction")
    }));
    setForm("criterionForm", form => service.addAccreditationCriterion({
      code:val(form,"code"), title:val(form,"title"), framework:val(form,"framework"), description:val(form,"description")
    }));
    setForm("evidenceForm", form => service.addAccreditationEvidence({
      criterionId:val(form,"criterionId"), title:val(form,"title"), reference:val(form,"reference"), notes:val(form,"notes")
    }));
    setForm("alumniForm", form => service.addAlumnus({
      name:val(form,"name"), passingYear:val(form,"passingYear"), programme:val(form,"programme"),
      currentOrganisation:val(form,"currentOrganisation"), contactReference:val(form,"contactReference"), notes:val(form,"notes")
    }));
    setForm("libraryForm", form => service.addLibraryItem({
      title:val(form,"title"), author:val(form,"author"), isbn:val(form,"isbn"), category:val(form,"category"), copies:val(form,"copies")
    }));
    setForm("studentLibraryIssueForm", form => service.issueLibraryItem({
      itemId:val(form,"itemId"), borrowerMembershipId:actor.membershipId,
      issuedDate:dateToday(), dueDate:val(form,"dueDate")
    }));
    setForm("libraryIssueForm", form => service.issueLibraryItem({
      itemId:val(form,"itemId"), borrowerMembershipId:val(form,"borrowerMembershipId"),
      issuedDate:val(form,"issuedDate"), dueDate:val(form,"dueDate")
    }));
    setForm("announcementForm", form => service.createAnnouncement({
      title:val(form,"title"), message:val(form,"message"), audience:val(form,"audience")
    }));
    bindOnce("publishResults", "click", () => {
      try { service.publishResults($("resultAssessment").value); status("Results published to Learn."); renderAll(); }
      catch (error) { status(error.message, true); }
    });
    bindOnce("returnLibraryLoan", "click", () => {
      try { service.returnLibraryItem($("libraryLoan").value); status("Library item returned."); renderAll(); }
      catch (error) { status(error.message, true); }
    });
    bindOnce("attendanceClass", "change", renderAttendanceRoster);
    bindOnce("attendanceDate", "change", renderAttendanceRoster);
    bindOnce("resultAssessment", "change", updateResultStudents);
    bindOnce("assessmentClass", "change", () => fillSubjectsForClass($("assessmentClass").value));
    ["assessmentReportLevel","assessmentReportCampus","assessmentReportDepartment","assessmentReportClass"].forEach(id => bindOnce(id,"change",renderAssessmentReports));
  }
  function renderAll() {
    if (!service) return;
    renderAttendanceRoster(); renderAssessments(); renderResults(); renderCareer(); renderExcellence(); renderStudentResults(); renderStudentCampus();
    if (page === "assessment") renderAssessmentReports();
  }
  async function initialiseWorkspace() {
    if (!window.UdbhavaInstitutionExpansion || !window.C10Storage || !institutionDb()) {
      status("Institution workspace services could not load. Reload this page.", true); return;
    }
    if (!resolveContext()) {
      status("Choose an institution to continue. Institution membership is required for this workspace.", true); return;
    }
    initialiseSelectors();
    await loadStudioPapers();
    if ($("attendanceClass") && !$("attendanceClass").value && classRows().length) $("attendanceClass").value = classRows()[0].value;
    if ($("assessmentClass") && !$("assessmentClass").value && classRows().length) $("assessmentClass").value = classRows()[0].value;
    if (page === "career" && actor.role !== "student") {
      // Keep staff management controls role-scoped; student application controls remain separate.
      document.querySelectorAll("[data-staff-only]").forEach(node => { node.hidden = false; });
      document.querySelectorAll("[data-student-only]").forEach(node => { node.hidden = true; });
    } else if (page === "career") {
      document.querySelectorAll("[data-staff-only]").forEach(node => { node.hidden = true; });
      document.querySelectorAll("[data-student-only]").forEach(node => { node.hidden = false; });
    }
    const canGovern = ["platform_admin","school_admin","principal"].includes(service.role);
    const canAcademicManage = ["platform_admin","school_admin","principal","hod"].includes(service.role);
    const canPublishResults = ["platform_admin","school_admin","principal"].includes(service.role);
    const canManagePlacements = ["platform_admin","school_admin","principal","hod"].includes(service.role);
    const canAssignMentors = ["platform_admin","school_admin","principal","hod"].includes(service.role);
    const canContributeEvidence = ["platform_admin","school_admin","principal","hod","teacher"].includes(service.role);
    const canCirculateLibrary = ["platform_admin","school_admin","principal","hod","teacher"].includes(service.role);
    const canPublishCommunications = ["platform_admin","school_admin","principal","hod"].includes(service.role);
    document.querySelectorAll("[data-assessment-manager]").forEach(node => { node.hidden = !canAcademicManage; });
    document.querySelectorAll("[data-results-publisher]").forEach(node => { node.hidden = !canPublishResults; });
    document.querySelectorAll("[data-placement-manager]").forEach(node => { node.hidden = !canManagePlacements; });
    document.querySelectorAll("[data-mentor-manager]").forEach(node => { node.hidden = !canAssignMentors; });
    document.querySelectorAll("[data-evidence-contributor]").forEach(node => { node.hidden = !canContributeEvidence; });
    document.querySelectorAll("[data-library-circulator]").forEach(node => { node.hidden = !canCirculateLibrary; });
    document.querySelectorAll("[data-communication-manager]").forEach(node => { node.hidden = !canPublishCommunications; });
    if (page === "excellence") {
      document.querySelectorAll("[data-governance-only]").forEach(node => { node.hidden = !canGovern; });
    }
    if (page === "evaluation" || page === "attendance" || page === "assessment") bindForms();
    if (page === "career") bindForms();
    if (page === "excellence") bindForms();
    if (page === "student-campus") bindForms();
    if (page === "student-results") renderStudentResults();
    if (page === "career") {
      fillSelect("mentorStudent", studentRows(), "Choose student");
      fillSelect("mentorTeacher", membershipRows("teacher"), "Choose mentor");
    }
    renderAll();
    if (page === "evaluation" || page === "attendance") status("Attendance ready · daily class registers are available to authorised staff.");
    else if (page === "assessment") status("Assessments ready · create examinations, record results and review published performance.");
    else if (page === "career") status(actor.role === "student" ? "Career workspace ready · browse opportunities and your mentoring activity." : "Career Development ready · manage opportunities, applications and mentoring.");
    else if (page === "excellence") status("Institutional Excellence ready · accreditation, alumni, library and in-app communication.");
    else if (page === "student-campus") status("Institution hub ready · institution announcements and library circulation.");
    else status("Published student results loaded from the active institution.");
  }
  function start(initialAuth) {
    auth = initialAuth;
    if (!auth) { status("Sign in to access this workspace.", true); return; }
    initialiseWorkspace().catch(error => status(error.message || "Workspace could not be loaded.", true));
  }
  if (window.ExamGuruAuthState) start(window.ExamGuruAuthState);
  else window.addEventListener("examguru-auth-state-ready", event => start(event.detail), { once: true });
})();
