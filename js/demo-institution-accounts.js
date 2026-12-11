/* Seven-day demo sign-in and browser-local institution workspace bootstrap.
 * This is intentionally a client-side demo only; it is not an identity/security boundary.
 */
(() => {
  "use strict";
  const ACCOUNT_FILE = "./data/demo-institution-accounts.json";
  const SESSION_KEY = "udbhava_demo_account_session_v1";
  const META_KEY = "udbhava_demo_institution_v1";
  const LEGACY_META_KEY = "udbhava_gaya_college_demo_v1";
  const DEFAULT_ITERATIONS = 600000;
  const text = value => String(value == null ? "" : value).trim();
  const normalize = value => text(value).toLowerCase();
  const nativeStorage = (() => { try { return window.localStorage || localStorage; } catch (_) { return null; } })();
  const browserStorage = window.ExamGuruBrowserMemory || {
    getItem(key) { try { return nativeStorage ? nativeStorage.getItem(key) : null; } catch (_) { return null; } },
    setItem(key,value) { try { if (!nativeStorage) return false; nativeStorage.setItem(key,value); return true; } catch (_) { return false; } },
    removeItem(key) { try { nativeStorage && nativeStorage.removeItem(key); } catch (_) {} }
  };
  const safeRead = key => { try { return JSON.parse(browserStorage.getItem(key) || "null"); } catch (_) { return null; } };
  const safeWrite = (key, value) => { try { return browserStorage.setItem(key, JSON.stringify(value)) === true; } catch (_) { return false; } };
  const decode = value => Uint8Array.from(atob(String(value || "")), c => c.charCodeAt(0));
  const encode = bytes => { let s = ""; bytes.forEach(b => s += String.fromCharCode(b)); return btoa(s); };
  function equal(a, b) {
    if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
    let mismatch = 0; for (let i = 0; i < a.length; i++) mismatch |= a.charCodeAt(i) ^ b.charCodeAt(i);
    return mismatch === 0;
  }
  async function derive(password, salt, iterations) {
    if (!window.crypto || !window.crypto.subtle) throw new Error("This browser cannot verify demo passwords. Please use an up-to-date browser.");
    const key = await window.crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
    const bits = await window.crypto.subtle.deriveBits({name:"PBKDF2", salt:decode(salt), iterations, hash:"SHA-256"}, key, 256);
    return encode(new Uint8Array(bits));
  }
  async function loadAccounts() {
    const response = await fetch(ACCOUNT_FILE, {cache:"no-store"});
    if (!response.ok) throw new Error("Demo account details could not be loaded. Refresh the page and try again.");
    const db = await response.json();
    if (!db || db.schemaVersion !== 1 || db.kind !== "udbhava-demo-institution-accounts" || db.demoOnly !== true || !Array.isArray(db.accounts)) {
      throw new Error("Demo account configuration is invalid.");
    }
    return db;
  }
  function meta() { return safeRead(META_KEY) || safeRead(LEGACY_META_KEY); }
  function writeMeta(value) {
    if (!safeWrite(META_KEY, value)) throw new Error("Browser storage is unavailable. Enable website data for this site and sign in again.");
  }
  function findOrCreate(list, key, value, create) {
    return list.find(row => normalize(row[key]) === normalize(value)) || create();
  }
  function getServices() {
    const iam = window.ExamGuruLocalIAM, data = window.ExamGuruInstitutionData;
    if (!iam || !data) throw new Error("Local institution services have not loaded. Refresh the sign-in page.");
    return {iam, data};
  }
  function ensureUser(iam, spec) {
    let user = iam.findUser(spec.username);
    if (!user) {
      user = iam.createUser({
        username: spec.username, displayName: spec.displayName,
        roles: [{role:spec.role, institutionId:spec.institutionId, branchId:spec.branchId || null}],
        classId: spec.role === "student" ? spec.classId : null,
        branchId: spec.branchId || null,
        category: spec.role === "student" ? "school" : null
      });
    } else if (!(user.roles || []).some(r => r.role === spec.role && r.institutionId === spec.institutionId)) {
      iam.assignRole(user.userId, spec.role, spec.institutionId, {
        branchId: spec.branchId || null,
        classId: spec.role === "student" ? spec.classId : null,
        category: spec.role === "student" ? "school" : null
      });
      user = iam.findUser(spec.username);
    }
    return user;
  }
  function membership(user, role, institutionId) {
    const found = (user && user.roles || []).find(row => row.role === role && row.institutionId === institutionId);
    if (!found || !found.membershipId) throw new Error("The demo account's institution membership could not be prepared.");
    return found;
  }
  function ensureEntitlement(iam, institutionId) {
    const current = iam.getEntitlements(institutionId) || {};
    if (!current.curriculum || current.curriculum.enabled !== true || !(current.curriculum.classIds || []).includes("10")) {
      const previous = sessionStorage.getItem("examguru_rbac_test_role_v1");
      sessionStorage.setItem("examguru_rbac_test_role_v1", "platform_admin");
      try {
        iam.setInstitutionEntitlements(institutionId, {curriculum:{enabled:true,classIds:["10"]}, competitiveExams:{enabled:false,examIds:[]}});
      } finally {
        if (previous) sessionStorage.setItem("examguru_rbac_test_role_v1", previous);
        else sessionStorage.removeItem("examguru_rbac_test_role_v1");
      }
    }
  }
  function ensureTenant() {
    const {iam, data} = getServices();
    let saved = meta();
    let institution = saved && saved.institutionId ? iam.findInstitution(saved.institutionId) : null;
    if (!institution) institution = iam.institutions().find(row => row.name === "Udbhava Demo Institution") || null;
    if (!institution) institution = iam.createInstitution({name:"Udbhava Demo Institution", institutionType:"college"});
    const institutionId = institution.institutionId;
    data.setInstitution(institutionId);

    let state = data.getStateFor(institutionId);
    const main = findOrCreate(state.branches || [], "code", "MAIN", () => data.createBranch("Main Campus", "MAIN"));
    state = data.getStateFor(institutionId);
    const grade = findOrCreate(state.grades || [], "code", "G10", () => data.createGrade("Class 10", "G10"));
    state = data.getStateFor(institutionId);
    const subjectSpecs = [["Science","SCI"],["Mathematics","MAT"],["English","ENG"],["Social Science","SST"],["Hindi","HIN"]];
    const subjects = subjectSpecs.map(([name, code]) => findOrCreate(state.subjects || [], "code", code, () => data.createSubject(name, code)));
    state = data.getStateFor(institutionId);
    let class10 = (state.classes || []).find(row => row.branchId === main.branchId && row.contentClassId === "10" && row.status !== "inactive");
    if (!class10) class10 = data.createClass({
      name:"Class 10 · A", branchId:main.branchId, gradeId:grade.gradeId,
      subjectIds:subjects.map(row => row.subjectId), academicYear:"2026–27",
      contentClassId:"10", classType:"grade"
    });

    ensureEntitlement(iam, institutionId);
    const admin = ensureUser(iam, {username:"Bhanu",displayName:"Demo Institution Admin",role:"school_admin",institutionId,branchId:main.branchId});
    const teacher = ensureUser(iam, {username:"BhanuProf",displayName:"Demo Faculty",role:"teacher",institutionId,branchId:main.branchId});
    const student = ensureUser(iam, {username:"BhanuStudent",displayName:"Demo Student",role:"student",institutionId,branchId:main.branchId,classId:class10.classId});
    const satishAdmin = ensureUser(iam, {username:"satish.admin",displayName:"Satish Subramani",role:"school_admin",institutionId,branchId:main.branchId});
    const satishHod = ensureUser(iam, {username:"satish.hod",displayName:"Satish Subramani",role:"teacher",institutionId,branchId:main.branchId});
    const satishTeacher = ensureUser(iam, {username:"satish.teacher",displayName:"Satish Subramani",role:"teacher",institutionId,branchId:main.branchId});
    const satishStudent = ensureUser(iam, {username:"satish.student",displayName:"Satish Subramani",role:"student",institutionId,branchId:main.branchId,classId:class10.classId});
    const adminMembership = membership(admin, "school_admin", institutionId);
    const teacherMembership = membership(teacher, "teacher", institutionId);
    const studentMembership = membership(student, "student", institutionId);
    const satishAdminMembership = membership(satishAdmin, "school_admin", institutionId);
    const satishHodMembership = membership(satishHod, "teacher", institutionId);
    const satishTeacherMembership = membership(satishTeacher, "teacher", institutionId);
    const satishStudentMembership = membership(satishStudent, "student", institutionId);

    state = data.getStateFor(institutionId);
    let department = (state.departments || []).find(row => row.code === "SCI" && row.status !== "inactive");
    if (!department) department = data.createDepartment("Science", "SCI");
    state = data.getStateFor(institutionId);
    department = (state.departments || []).find(row => row.departmentId === department.departmentId);
    if (!(department.memberIds || []).includes(teacherMembership.membershipId)) data.addDepartmentMember(department.departmentId, teacherMembership.membershipId);
    state = data.getStateFor(institutionId);
    department = (state.departments || []).find(row => row.departmentId === department.departmentId);
    if (!(department.classIds || []).includes(class10.classId)) data.setDepartmentClasses(department.departmentId, [...(department.classIds || []), class10.classId]);
    state = data.getStateFor(institutionId);
    department = (state.departments || []).find(row => row.departmentId === department.departmentId);
    if (!(department.memberIds || []).includes(teacherMembership.membershipId)) data.addDepartmentMember(department.departmentId, teacherMembership.membershipId);
    state = data.getStateFor(institutionId);
    department = (state.departments || []).find(row => row.departmentId === department.departmentId);
    if (department.hodMembershipId !== teacherMembership.membershipId) data.appointHod(department.departmentId, teacherMembership.membershipId);
    state = data.getStateFor(institutionId);
    let satishDepartment = (state.departments || []).find(row => row.code === "SCI-SATISH" && row.status !== "inactive");
    if (!satishDepartment) satishDepartment = data.createDepartment("Science · Satish", "SCI-SATISH");
    state = data.getStateFor(institutionId);
    satishDepartment = (state.departments || []).find(row => row.departmentId === satishDepartment.departmentId);
    if (!(satishDepartment.memberIds || []).includes(satishHodMembership.membershipId)) data.addDepartmentMember(satishDepartment.departmentId, satishHodMembership.membershipId);
    state = data.getStateFor(institutionId);
    satishDepartment = (state.departments || []).find(row => row.departmentId === satishDepartment.departmentId);
    if (!(satishDepartment.classIds || []).includes(class10.classId)) data.setDepartmentClasses(satishDepartment.departmentId, [...(satishDepartment.classIds || []), class10.classId]);
    state = data.getStateFor(institutionId);
    satishDepartment = (state.departments || []).find(row => row.departmentId === satishDepartment.departmentId);
    if (satishDepartment.hodMembershipId !== satishHodMembership.membershipId) data.appointHod(satishDepartment.departmentId, satishHodMembership.membershipId);
    state = data.getStateFor(institutionId);
    for (const staffMembership of [teacherMembership, satishHodMembership, satishTeacherMembership]) {
      state = data.getStateFor(institutionId);
      if (!(state.assignments || []).some(row => row.teacherMembershipId === staffMembership.membershipId && row.classId === class10.classId && row.subjectId === subjects[0].subjectId && row.status !== "inactive")) {
        data.assignTeacher({teacherMembershipId:staffMembership.membershipId,classId:class10.classId,subjectId:subjects[0].subjectId});
      }
    }
    state = data.getStateFor(institutionId);
    for (const learnerMembership of [studentMembership, satishStudentMembership]) {
      state = data.getStateFor(institutionId);
      if (!(state.enrolments || []).some(row => row.studentMembershipId === learnerMembership.membershipId && row.classId === class10.classId && row.status !== "inactive")) {
        data.enrolStudent({studentMembershipId:learnerMembership.membershipId,classId:class10.classId,academicYear:"2026–27"});
      }
    }

    saved = {
      schemaVersion:1, kind:"udbhava-demo-institution", institutionId,
      createdAt:saved && saved.createdAt || new Date().toISOString(),
      sampleDataCreated:!!(saved && saved.sampleDataCreated),
      sampleDataCreatedAt:saved && saved.sampleDataCreatedAt || null,
      summary:saved && saved.summary || null,
      ids:{
        mainBranchId:main.branchId, gradeId:grade.gradeId,
        subjectIds:subjects.map(row => row.subjectId), class10Id:class10.classId,
        adminUserId:admin.userId, adminMembershipId:adminMembership.membershipId,
        teacherUserId:teacher.userId, teacherMembershipId:teacherMembership.membershipId,
        studentUserId:student.userId, studentMembershipId:studentMembership.membershipId,
        departmentId:department.departmentId
      }
    };
    writeMeta(saved);
    return {iam,data,institution,meta:saved,main,class10,subjects,admin,teacher,student,adminMembership,teacherMembership,studentMembership,department,satishDepartment,satishAdmin,satishHod,satishTeacher,satishStudent,satishAdminMembership,satishHodMembership,satishTeacherMembership,satishStudentMembership};
  }
  function ensureAccountMembership(account, tenant, db) {
    const persona = account.persona;
    const roleByPersona = {
      school_admin:"school_admin", teacher_hod:"teacher", teacher:"teacher",
      student:"student", parent:"parent", principal:"principal",
      institution_viewer:"institution_viewer"
    };
    const isStudent = persona === "student", isHod = persona === "teacher_hod";
    const isTeacher = persona === "teacher", isParent = persona === "parent";
    const role = roleByPersona[persona] || null;
    if (!role) throw new Error("This demo account role is not supported by the current sign-in flow.");
    const branchId = tenant.main.branchId, classId = tenant.class10.classId;
    const user = ensureUser(tenant.iam, {
      username:account.username, displayName:account.displayName || account.username,
      role, institutionId:tenant.institution.institutionId, branchId,
      classId:isStudent ? classId : null
    });
    const member = membership(user, role, tenant.institution.institutionId);
    let departmentId = null, linkedChildren = [];
    if (isHod || isTeacher) {
      let state = tenant.data.getStateFor(tenant.institution.institutionId);
      if (isHod) {
        let department = (state.departments || []).find(row => row.hodMembershipId === member.membershipId && row.status !== "inactive");
        if (!department) {
          const stem = "DEMO-" + normalize(account.username).replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"").toUpperCase().slice(0,18);
          let code = stem || "DEMO-HOD";
          let suffix = 1;
          while ((state.departments || []).some(row => row.code === code && row.status !== "inactive")) code = stem + "-" + (++suffix);
          department = tenant.data.createDepartment((account.displayName || account.username) + " Department", code);
        }
        state = tenant.data.getStateFor(tenant.institution.institutionId);
        department = (state.departments || []).find(row => row.departmentId === department.departmentId);
        if (!(department.memberIds || []).includes(member.membershipId)) tenant.data.addDepartmentMember(department.departmentId, member.membershipId);
        state = tenant.data.getStateFor(tenant.institution.institutionId);
        department = (state.departments || []).find(row => row.departmentId === department.departmentId);
        if (!(department.classIds || []).includes(classId)) tenant.data.setDepartmentClasses(department.departmentId, [...(department.classIds || []), classId]);
        state = tenant.data.getStateFor(tenant.institution.institutionId);
        department = (state.departments || []).find(row => row.departmentId === department.departmentId);
        if (department.hodMembershipId !== member.membershipId) tenant.data.appointHod(department.departmentId, member.membershipId);
        departmentId = department.departmentId;
      }
      state = tenant.data.getStateFor(tenant.institution.institutionId);
      if (!(state.assignments || []).some(row => row.teacherMembershipId === member.membershipId && row.classId === classId && row.subjectId === tenant.subjects[0].subjectId && row.status !== "inactive")) {
        tenant.data.assignTeacher({teacherMembershipId:member.membershipId,classId,subjectId:tenant.subjects[0].subjectId});
      }
    } else if (isStudent) {
      const state = tenant.data.getStateFor(tenant.institution.institutionId);
      if (!(state.enrolments || []).some(row => row.studentMembershipId === member.membershipId && row.classId === classId && row.status !== "inactive")) {
        tenant.data.enrolStudent({studentMembershipId:member.membershipId,classId,academicYear:"2026–27"});
      }
    } else if (isParent) {
      const requestedChild = normalize(account.linkedStudentUsername);
      const childUser = requestedChild ? tenant.iam.findUser(requestedChild) : tenant.student;
      if (!childUser) throw new Error("The linked demo student account could not be found. Use an existing student username or leave the link blank for the sample student.");
      const childMembership = (childUser.roles || []).find(row => row.role === "student" &&
        row.institutionId === tenant.institution.institutionId && row.status !== "inactive");
      if (!childMembership || !childMembership.membershipId) {
        throw new Error("The Parent account must be linked to an active Student account in this institution.");
      }
      const state = tenant.data.getStateFor(tenant.institution.institutionId);
      const existingLink = (state.guardianLinks || []).some(row =>
        row.parentMembershipId === member.membershipId &&
        row.studentMembershipId === childMembership.membershipId && row.status !== "inactive");
      if (!existingLink) tenant.data.linkGuardian({
        parentMembershipId:member.membershipId,
        studentMembershipId:childMembership.membershipId,
        relationship:"Parent/guardian",
        status:"active"
      });
      const childAccount = (db && db.accounts || []).find(row => normalize(row.username) === normalize(childUser.username));
      linkedChildren = [{
        membershipId:childMembership.membershipId,
        studentId:childAccount && childAccount.studentId || "DEMO-STUDENT-001",
        username:childUser.username,
        displayName:childUser.displayName || childUser.username,
        classId:String(childMembership.contentClassId || "10")
      }];
    }
    return {membership:member,departmentId,linkedChildren};
  }
  function sessionFor(account, tenant, db, resolved) {
    const issuedAt = account.issuedAt || db.issuedAt;
    const noExpiry = account.noExpiry === true;
    const expiresAt = noExpiry ? null : (account.expiresAt || db.expiresAt);
    const expiry = noExpiry ? null : Date.parse(expiresAt);
    const persona = account.persona, isStudent = persona === "student", isParent = persona === "parent";
    const isHod = persona === "teacher_hod", isTeacher = persona === "teacher";
    const role = isStudent ? "student" : isParent ? "parent" : "institution";
    const institutionRole = ({
      school_admin:"school_admin", teacher_hod:"hod", teacher:"teacher",
      principal:"principal", institution_viewer:"institution_viewer"
    })[persona] || null;
    const member = resolved.membership;
    return {
      demoAccount:true, demoAccountSession:true, username:account.username, displayName:account.displayName,
      role, institutionRole, institutionId:tenant.institution.institutionId,
      membershipId:member.membershipId, parentId:isParent?member.membershipId:null,
      departmentIds:isHod && resolved.departmentId ? [resolved.departmentId] : [],
      teacherMembershipId:(isHod||isTeacher)?member.membershipId:null,
      linkedChildren:isParent?(resolved.linkedChildren||[]):[],
      studentId:isStudent?(account.studentId || "DEMO-STUDENT-001"):null,
      classId:isStudent?"10":null, contentClassId:isStudent?"10":null,
      issuedAt, expiresAt, expiresAtMs:expiry, noExpiry
    };
  }
  async function login(usernameInput, password) {
    const username = normalize(usernameInput);
    const db = await loadAccounts();
    const account = db.accounts.find(row => normalize(row.username) === username && row.active !== false);
    if (!account) return null;
    const noExpiry = account.noExpiry === true;
    const accountExpiry = noExpiry ? null : (account.expiresAt || db.expiresAt);
    const expiresAt = noExpiry ? null : Date.parse(accountExpiry);
    if (!noExpiry && (!Number.isFinite(expiresAt) || Date.now() >= expiresAt)) {
      throw new Error("This demo account expired on " + new Date(accountExpiry).toLocaleString() + ". Please request fresh demo access.");
    }
    if (typeof password !== "string" || !password) throw new Error("Enter a valid username and password.");
    const iterations = Number(account.iterations || db.defaultIterations || DEFAULT_ITERATIONS);
    if (!Number.isInteger(iterations) || iterations < 10000 || iterations > 2000000) throw new Error("Invalid demo password configuration.");
    if (!equal(await derive(password, account.salt, iterations), account.passwordHash)) throw new Error("Invalid username or password.");

    const tenant = ensureTenant(), resolvedMembership = ensureAccountMembership(account, tenant, db), accountSession = sessionFor(account, tenant, db, resolvedMembership);
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(accountSession));
    sessionStorage.setItem("examguru_active_institution_v1", tenant.institution.institutionId);
    sessionStorage.setItem("examguru_active_role_v1", accountSession.role === "student" ? "student" : accountSession.institutionRole);
    sessionStorage.setItem("examguru_rbac_test_role_v1", accountSession.role === "student" ? "student" : accountSession.institutionRole);
    sessionStorage.removeItem("examguru_active_demo_workspace_v1");
    sessionStorage.removeItem("examguru_demo_preview_user_id");
    sessionStorage.removeItem("examguru_mvp_admin_session_v1");
    sessionStorage.removeItem("c10playground_api_session");
    if (accountSession.role === "student") {
      sessionStorage.setItem("c10playground_static_student_v1", JSON.stringify({
        username:accountSession.username.toLowerCase(), role:"student", studentId:accountSession.studentId,
        classId:"10", displayName:accountSession.displayName, demoAccount:true,
        expiresAt:accountSession.expiresAt, noExpiry:accountSession.noExpiry, institutionId:accountSession.institutionId
      }));
    } else if (accountSession.role === "parent") {
      sessionStorage.setItem("c10playground_static_student_v1", JSON.stringify({
        username:accountSession.username.toLowerCase(), role:"parent", parentId:accountSession.parentId,
        displayName:accountSession.displayName, demoAccount:true, institutionId:accountSession.institutionId,
        expiresAt:accountSession.expiresAt, noExpiry:accountSession.noExpiry
      }));
    } else sessionStorage.removeItem("c10playground_static_student_v1");
    return {
      account:accountSession,
      destination:accountSession.role === "student" ? "./dashboard.html" :
        accountSession.role === "parent" ? "./parent.html" : "./institution-operations.html"
    };
  }
  function currentSession() {
    try {
      const value = JSON.parse(sessionStorage.getItem(SESSION_KEY) || "null");
      if (!value || value.demoAccount !== true) return null;
      if (value.noExpiry !== true && (!Number.isFinite(Date.parse(value.expiresAt)) || Date.now() >= Date.parse(value.expiresAt))) {
        sessionStorage.setItem("udbhava_demo_expired_notice_v1","true");
        clearSession();
        return null;
      }
      return value;
    } catch (_) { return null; }
  }
  function clearSession() {
    try {
      sessionStorage.removeItem(SESSION_KEY);
      sessionStorage.removeItem("c10playground_static_student_v1");
      sessionStorage.removeItem("examguru_active_institution_v1");
      sessionStorage.removeItem("examguru_active_role_v1");
      sessionStorage.removeItem("examguru_rbac_test_role_v1");
    } catch (_) {}
  }
  function seedPhase2DemoData(tenant) {
    const seeder = window.UdbhavaInstitutionDemoSeeder;
    if (!seeder || typeof seeder.seedAcademicDemoData !== "function") {
      throw new Error("The shared academic demo engine has not loaded. Refresh the page and try again.");
    }
    return seeder.seedAcademicDemoData({
      iam: tenant.iam,
      data: tenant.data,
      institution: tenant.institution,
      authState: window.ExamGuruAuthState || null
    });
  }

  function seedSampleData() {
    const session = currentSession();
    if (!session || session.role !== "institution" || session.institutionRole !== "school_admin") throw new Error("Sign in as the Demo Institution Admin to create its demo data.");
    const tenant = ensureTenant(), {iam,data} = tenant, metaValue = tenant.meta;
    if (metaValue.sampleDataCreated) {
      // Always run the shared idempotent engine. A stale v2 marker must not
      // hide missing or browser-cleared academic demo records.
      const phase2=seedPhase2DemoData(tenant);
      const summary={...(metaValue.summary||{}),...phase2};
      writeMeta({...metaValue,phase2DemoDataSeeded:true,phase2DemoDataSeedVersion:2,phase2DemoDataSeededAt:new Date().toISOString(),summary,ids:{...metaValue.ids,principalUserId:phase2.principalUserId||metaValue.ids?.principalUserId,principalMembershipId:phase2.principalMembershipId||metaValue.ids?.principalMembershipId}});
      return summary;
    }

    const branchSpecs = [["Main Campus","MAIN"],["North Campus","NORTH"],["South Campus","SOUTH"],["East Campus","EAST"],["West Campus","WEST"]];
    const branches = branchSpecs.map(([name,code]) => findOrCreate(data.branches(), "code", code, () => data.createBranch(name,code)));
    let state = data.getStateFor(tenant.institution.institutionId);
    const subjects = [["Science","SCI"],["Mathematics","MAT"],["English","ENG"],["Social Science","SST"],["Hindi","HIN"]]
      .map(([name,code]) => findOrCreate(state.subjects || [], "code", code, () => data.createSubject(name,code)));
    state = data.getStateFor(tenant.institution.institutionId);
    const grade = (state.grades || []).find(row => row.code === "G10") || data.createGrade("Class 10","G10");
    const classes = branches.map((branch,index) => {
      const name = "Class 10 · " + String.fromCharCode(65 + index);
      const found = (data.getStateFor(tenant.institution.institutionId).classes || []).find(row => row.branchId === branch.branchId && row.name === name && row.status !== "inactive");
      return found || data.createClass({name,branchId:branch.branchId,gradeId:grade.gradeId,subjectIds:subjects.map(row=>row.subjectId),classType:"grade",academicYear:"2026–27",contentClassId:"10"});
    });

    const teacher = iam.findUser("BhanuProf"), teacherMembership = membership(teacher,"teacher",tenant.institution.institutionId);
    const teacherByBranch = branches.map((branch,index) => index===0
      ? {user:teacher,membership:teacherMembership}
      : (() => {
          const user=ensureUser(iam,{username:"demo.faculty."+String(branch.code).toLowerCase(),displayName:"Demo Faculty · "+branch.name,role:"teacher",institutionId:tenant.institution.institutionId,branchId:branch.branchId});
          return {user,membership:membership(user,"teacher",tenant.institution.institutionId)};
        })()
    );
    branches.forEach((branch,index)=>{
      state=data.getStateFor(tenant.institution.institutionId);
      const code="SCI-"+branch.code;
      let department=(state.departments||[]).find(row=>row.code===code||index===0&&row.code==="SCI");
      if(!department)department=data.createDepartment("Science · "+branch.name,code);
      state=data.getStateFor(tenant.institution.institutionId);
      department=state.departments.find(row=>row.departmentId===department.departmentId);
      const staffMembership=teacherByBranch[index].membership.membershipId;
      if(!(department.memberIds||[]).includes(staffMembership))data.addDepartmentMember(department.departmentId,staffMembership);
      data.setDepartmentClasses(department.departmentId,[classes[index].classId]);
      state=data.getStateFor(tenant.institution.institutionId);
      department=state.departments.find(row=>row.departmentId===department.departmentId);
      if(!department.hodMembershipId)data.appointHod(department.departmentId,staffMembership);
      state=data.getStateFor(tenant.institution.institutionId);
      if(!(state.assignments||[]).some(row=>row.teacherMembershipId===staffMembership&&row.classId===classes[index].classId&&row.subjectId===subjects[0].subjectId&&row.status!=="inactive")){
        data.assignTeacher({teacherMembershipId:staffMembership,classId:classes[index].classId,subjectId:subjects[0].subjectId});
      }
    });

    for (let number = 1; number <= 200; number++) {
      const branchIndex = Math.floor((number - 1) / 40);
      const username = number === 1 ? "BhanuStudent" : "demo.student." + String(number).padStart(3,"0");
      const displayName = "Demo Student " + String(number).padStart(3,"0");
      const branch = branches[branchIndex], cls = classes[branchIndex];
      let student = iam.findUser(username);
      if (!student) student = iam.createUser({
        username,displayName,
        roles:[{role:"student",institutionId:tenant.institution.institutionId,branchId:branch.branchId}],
        classId:cls.classId,branchId:branch.branchId,category:"school"
      });
      const studentRole = (student.roles || []).find(row => row.role === "student" && row.institutionId === tenant.institution.institutionId);
      if (!studentRole) throw new Error("Student membership could not be prepared for " + username + ".");
      state = data.getStateFor(tenant.institution.institutionId);
      if (!(state.enrolments || []).some(row => row.studentMembershipId === studentRole.membershipId && row.status !== "inactive")) {
        data.enrolStudent({studentMembershipId:studentRole.membershipId,classId:cls.classId,academicYear:"2026–27"});
        state = data.getStateFor(tenant.institution.institutionId);
      }
    }
    state = data.getStateFor(tenant.institution.institutionId);
    const phase2=seedPhase2DemoData(tenant);
    const activeStudents = iam.allUsers().filter(user => user.status !== "inactive" && (user.roles || []).some(row => row.role === "student" && row.institutionId === tenant.institution.institutionId));
    const summary = {branches:branches.length,students:activeStudents.length,classes:classes.length,subjects:subjects.length,departments:(state.departments||[]).filter(x=>x.status!=="inactive").length,...phase2};
    if (summary.branches !== 5 || summary.students !== 200) throw new Error("Demo setup verification failed. Expected 5 branches and 200 students; found " + summary.branches + " branches and " + summary.students + " students.");
    state = data.getStateFor(tenant.institution.institutionId);
    writeMeta({...metaValue,sampleDataCreated:true,sampleDataCreatedAt:new Date().toISOString(),phase2DemoDataSeeded:true,phase2DemoDataSeedVersion:2,phase2DemoDataSeededAt:new Date().toISOString(),summary,ids:{...metaValue.ids,branchIds:branches.map(row=>row.branchId),classIds:classes.map(row=>row.classId),principalUserId:phase2.principalUserId,principalMembershipId:phase2.principalMembershipId}});
    return summary;
  }
  window.C10DemoAccountAuth = Object.freeze({login,currentSession,clearSession,ensureTenant,seedSampleData,meta});
})();