/* Seven-day demo sign-in and browser-local Gaya College workspace bootstrap.
 * This is intentionally a client-side demo only; it is not an identity/security boundary.
 */
(() => {
  "use strict";
  const ACCOUNT_FILE = "./data/demo-institution-accounts.json";
  const SESSION_KEY = "udbhava_demo_account_session_v1";
  const META_KEY = "udbhava_gaya_college_demo_v1";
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
  function meta() { return safeRead(META_KEY); }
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
    if (!institution) institution = iam.institutions().find(row => row.name === "Gaya College") || null;
    if (!institution) institution = iam.createInstitution({name:"Gaya College", institutionType:"college"});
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
    const admin = ensureUser(iam, {username:"Bhanu",displayName:"Bhanu",role:"school_admin",institutionId,branchId:main.branchId});
    const teacher = ensureUser(iam, {username:"BhanuProf",displayName:"BhanuProf",role:"teacher",institutionId,branchId:main.branchId});
    const student = ensureUser(iam, {username:"BhanuStudent",displayName:"Bhanu Student",role:"student",institutionId,branchId:main.branchId,classId:class10.classId});
    const adminMembership = membership(admin, "school_admin", institutionId);
    const teacherMembership = membership(teacher, "teacher", institutionId);
    const studentMembership = membership(student, "student", institutionId);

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
    if (department.hodMembershipId !== teacherMembership.membershipId) data.appointHod(department.departmentId, teacherMembership.membershipId);
    state = data.getStateFor(institutionId);
    if (!(state.assignments || []).some(row => row.teacherMembershipId === teacherMembership.membershipId && row.classId === class10.classId && row.subjectId === subjects[0].subjectId && row.status !== "inactive")) {
      data.assignTeacher({teacherMembershipId:teacherMembership.membershipId,classId:class10.classId,subjectId:subjects[0].subjectId});
    }
    state = data.getStateFor(institutionId);
    if (!(state.enrolments || []).some(row => row.studentMembershipId === studentMembership.membershipId && row.classId === class10.classId && row.status !== "inactive")) {
      data.enrolStudent({studentMembershipId:studentMembership.membershipId,classId:class10.classId,academicYear:"2026–27"});
    }

    saved = {
      schemaVersion:1, kind:"gaya-college-demo", institutionId,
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
    return {iam,data,institution,meta:saved,admin,teacher,student,adminMembership,teacherMembership,studentMembership,department};
  }
  function sessionFor(account, tenant, db) {
    const expiry = Date.parse(db.expiresAt), isStudent = account.persona === "student", isHod = account.persona === "teacher_hod";
    const role = isStudent ? "student" : "institution";
    const institutionRole = isHod ? "hod" : "school_admin";
    const member = isStudent ? tenant.studentMembership : isHod ? tenant.teacherMembership : tenant.adminMembership;
    return {
      demoAccount:true, demoAccountSession:true, username:account.username, displayName:account.displayName,
      role, institutionRole:isStudent?null:institutionRole, institutionId:tenant.institution.institutionId,
      membershipId:member.membershipId, departmentIds:isHod?[tenant.department.departmentId]:[],
      teacherMembershipId:isHod?tenant.teacherMembership.membershipId:null,
      studentId:isStudent?(account.studentId || "GAYA-DEMO-STUDENT-001"):null,
      classId:isStudent?"10":null, contentClassId:isStudent?"10":null,
      issuedAt:db.issuedAt, expiresAt:db.expiresAt, expiresAtMs:expiry
    };
  }
  async function login(usernameInput, password) {
    const username = normalize(usernameInput);
    if (!["bhanu","bhanuprof","bhanustudent"].includes(username)) return null;
    const db = await loadAccounts();
    const account = db.accounts.find(row => normalize(row.username) === username && row.active !== false);
    if (!account) return null;
    const expiresAt = Date.parse(db.expiresAt);
    if (!Number.isFinite(expiresAt) || Date.now() >= expiresAt) {
      throw new Error("These demo accounts expired on " + new Date(db.expiresAt).toLocaleString() + ". Please request fresh demo access.");
    }
    if (typeof password !== "string" || !password) throw new Error("Enter a valid username and password.");
    const iterations = Number(account.iterations || db.defaultIterations || DEFAULT_ITERATIONS);
    if (!Number.isInteger(iterations) || iterations < 10000 || iterations > 2000000) throw new Error("Invalid demo password configuration.");
    if (!equal(await derive(password, account.salt, iterations), account.passwordHash)) throw new Error("Invalid username or password.");

    const tenant = ensureTenant(), accountSession = sessionFor(account, tenant, db);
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
        expiresAt:accountSession.expiresAt, institutionId:accountSession.institutionId
      }));
    } else sessionStorage.removeItem("c10playground_static_student_v1");
    return {
      account:accountSession,
      destination:accountSession.role === "student" ? "./dashboard.html" : "./institution-operations.html"
    };
  }
  function currentSession() {
    try {
      const value = JSON.parse(sessionStorage.getItem(SESSION_KEY) || "null");
      if (!value || value.demoAccount !== true) return null;
      if (!Number.isFinite(Date.parse(value.expiresAt)) || Date.now() >= Date.parse(value.expiresAt)) {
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
    const {iam,data,institution}=tenant,institutionId=institution.institutionId;
    data.setInstitution(institutionId);
    const state0=data.getStateFor(institutionId);
    const subjects=[["Science","SCI"],["Mathematics","MAT"],["English","ENG"],["Social Science","SST"],["Hindi","HIN"]].map(([name,code])=>(state0.subjects||[]).find(x=>x.code===code&&x.status!=="inactive"));
    if(subjects.some(x=>!x))throw new Error("Demo academic subjects are incomplete. Create the institution sample data first.");
    const demoClassNames=new Set(["Class 10 · A","Class 10 · B","Class 10 · C","Class 10 · D","Class 10 · E"]);\n    const classes=(state0.classes||[]).filter(x=>x.contentClassId==="10"&&demoClassNames.has(x.name)&&x.status!=="inactive").sort((a,b)=>a.name.localeCompare(b.name));\n    if(classes.length!==5)throw new Error("The five Gaya College demo Class 10 sections are not ready for academic sample data.");
    if(!classes.length)throw new Error("Demo Class 10 groups are not available for academic sample data.");
    const scienceTeacher=iam.findUser("BhanuProf"),scienceMembership=membership(scienceTeacher,"teacher",institutionId);
    const teacherSpecs=[
      {name:"BhanuProf",display:"BhanuProf",code:"SCI",subjectIndex:0,existing:scienceTeacher},
      {name:"GayaMathFaculty",display:"Gaya Maths Faculty",code:"MAT",subjectIndex:1},
      {name:"GayaEnglishFaculty",display:"Gaya English Faculty",code:"ENG",subjectIndex:2},
      {name:"GayaSocialFaculty",display:"Gaya Social Science Faculty",code:"SST",subjectIndex:3},
      {name:"GayaHindiFaculty",display:"Gaya Hindi Faculty",code:"HIN",subjectIndex:4}
    ];
    const staff=teacherSpecs.map(spec=>{
      const user=spec.existing||ensureUser(iam,{username:spec.name,displayName:spec.display,role:"teacher",institutionId,branchId:classes[0].branchId});
      return {...spec,user,membership:membership(user,"teacher",institutionId)};
    });
    const extraScienceUser=ensureUser(iam,{username:"DemoScienceStaff",displayName:"Demo Science Staff",role:"teacher",institutionId,branchId:classes[0].branchId});
    const extraScienceMembership=membership(extraScienceUser,"teacher",institutionId);
    const departmentByCode={};
    for(const spec of teacherSpecs){
      let state=data.getStateFor(institutionId),department=(state.departments||[]).find(x=>x.code===spec.code&&x.status!=="inactive");
      if(!department)department=data.createDepartment(spec.display.replace(" Faculty",""),spec.code);
      state=data.getStateFor(institutionId);department=state.departments.find(x=>x.departmentId===department.departmentId);
      if(!(department.memberIds||[]).includes(spec.membership.membershipId))data.addDepartmentMember(department.departmentId,spec.membership.membershipId);
      state=data.getStateFor(institutionId);department=state.departments.find(x=>x.departmentId===department.departmentId);
      if(!(department.classIds||[]).length||classes.some(cls=>!(department.classIds||[]).includes(cls.classId)))data.setDepartmentClasses(department.departmentId,classes.map(x=>x.classId));
      if(spec.code!=="SCI"&&department.hodMembershipId!==spec.membership.membershipId)data.appointHod(department.departmentId,spec.membership.membershipId);
      departmentByCode[spec.code]=department;
    }
    let scienceDepartment=departmentByCode.SCI,state=data.getStateFor(institutionId);
    scienceDepartment=state.departments.find(x=>x.departmentId===scienceDepartment.departmentId);
    if(!(scienceDepartment.memberIds||[]).includes(extraScienceMembership.membershipId))data.addDepartmentMember(scienceDepartment.departmentId,extraScienceMembership.membershipId);
    if(scienceDepartment.hodMembershipId!==scienceMembership.membershipId)data.appointHod(scienceDepartment.departmentId,scienceMembership.membershipId);
    const adminPrincipal=ensureUser(iam,{username:"Jayaprakashganathe@gmail.com",displayName:"Platform Admin",role:"principal",institutionId});
    const principalMembership=membership(adminPrincipal,"principal",institutionId);
    const currentAuth=window.ExamGuruAuthState;
    if(!data.canManageAcademicOperations())throw new Error("Institution Admin access is required to seed the academic demo records.");
    data.saveWorkloadPolicy({minWeeklyHours:2,maxWeeklyHours:12});
    for(let classIndex=0;classIndex<classes.length;classIndex++){
      const cls=classes[classIndex];
      for(let subjectIndex=0;subjectIndex<subjects.length;subjectIndex++){
        const spec=teacherSpecs[subjectIndex],teacher=staff[subjectIndex];
        const assigned=spec.code==="SCI"?scienceMembership:teacher.membership;
        let stateNow=data.getStateFor(institutionId);
        if(!(stateNow.assignments||[]).some(x=>x.status!=="inactive"&&x.teacherMembershipId===assigned.membershipId&&x.classId===cls.classId&&x.subjectId===subjects[subjectIndex].subjectId)){
          data.assignTeacher({teacherMembershipId:assigned.membershipId,classId:cls.classId,subjectId:subjects[subjectIndex].subjectId});
        }
        const dayOfWeek=classIndex+1,startPeriod=subjectIndex+1;
        stateNow=data.getStateFor(institutionId);
        const exists=(stateNow.timetable||[]).some(x=>x.status==="active"&&x.classId===cls.classId&&x.subjectId===subjects[subjectIndex].subjectId&&Number(x.dayOfWeek)===dayOfWeek&&Number(x.startPeriod)===startPeriod);
        if(!exists)data.saveMatrixTimetableSlot({classId:cls.classId,teacherMembershipId:assigned.membershipId,subjectId:subjects[subjectIndex].subjectId,dayOfWeek,startPeriod,periodCount:1,sessionType:"theory",room:"Demo Classroom"});
        const labHours=subjectIndex===0&&(classIndex===0||classIndex===classes.length-1)?1.5:0;
        data.saveSubjectNorm({classId:cls.classId,subjectId:subjects[subjectIndex].subjectId,theoryHours:.75,labHours});
      }
    }
    const labClasses=[classes[0],classes[classes.length-1]].filter(Boolean);
    for(let i=0;i<labClasses.length;i++){
      const cls=labClasses[i],startPeriod=1+(i*2),teacher=staff[0].membership;
      const stateNow=data.getStateFor(institutionId);
      const exists=(stateNow.timetable||[]).some(x=>x.status==="active"&&x.classId===cls.classId&&x.subjectId===subjects[0].subjectId&&Number(x.dayOfWeek)===6&&Number(x.startPeriod)===startPeriod&&x.sessionType==="lab");
      if(!exists)data.saveMatrixTimetableSlot({classId:cls.classId,teacherMembershipId:teacher.membershipId,subjectId:subjects[0].subjectId,dayOfWeek:6,startPeriod,periodCount:2,sessionType:"lab",room:"Science Lab"});
    }
    for(const row of staff)data.saveFacultyWorkloadLimit({teacherMembershipId:row.membership.membershipId,minWeeklyHours:2,maxWeeklyHours:12});
    const workflow=data.getLeaveWorkflow().map(x=>({...x,annualEntitlementDays:({casual:12,sick:10,annual:15,personal:3})[x.code]??x.annualEntitlementDays??null}));
    data.saveLeaveWorkflow(workflow);
    const originalAuth=window.ExamGuruAuthState;
    const startDate=offset=>{const d=new Date();d.setDate(d.getDate()+offset);return d.toISOString().slice(0,10);};
    const ensureLeave=(type,fromDate,toDate,reason)=>{
      const existing=data.listFacultyLeave().find(x=>x.teacherMembershipId===extraScienceMembership.membershipId&&x.reason===reason);
      if(existing)return existing;
      window.ExamGuruAuthState={role:"institution",institutionRole:"teacher",institutionId,membershipId:extraScienceMembership.membershipId,teacherMembershipId:extraScienceMembership.membershipId,username:extraScienceUser.username,displayName:extraScienceUser.displayName,userId:extraScienceUser.userId};
      return data.submitFacultyLeave({fromDate,toDate,leaveType:type,reason});
    };
    try{
      ensureLeave("casual",startDate(7),startDate(7),"DEMO-SEED: Casual leave sample for HOD inbox");
      const sick=ensureLeave("sick",startDate(14),startDate(15),"DEMO-SEED: Sick leave sample for Principal inbox");
      const refreshed=data.listFacultyLeave().find(x=>x.requestId===sick.requestId)||sick;
      const pendingStep=(refreshed.approvalSteps||[]).find(x=>x.step===refreshed.currentApprovalStep&&x.status==="pending");
      if(refreshed.status==="pending"&&pendingStep?.role==="hod"){
        window.ExamGuruAuthState={role:"institution",institutionRole:"hod",institutionId,membershipId:scienceMembership.membershipId,teacherMembershipId:scienceMembership.membershipId,departmentIds:[scienceDepartment.departmentId],username:scienceTeacher.username,displayName:scienceTeacher.displayName,userId:scienceTeacher.userId};
        data.reviewFacultyLeave({requestId:refreshed.requestId,decision:"approved",reviewNote:"Demo HOD approval completed; awaiting Principal review."});
      }
    } finally {window.ExamGuruAuthState=originalAuth;}
    const seededState=data.getStateFor(institutionId),timetableCount=(seededState.timetable||[]).filter(x=>x.status==="active").length,leaveCount=(seededState.leaveRequests||[]).length;
    return {timetableSessions:timetableCount,facultyWithWorkload:staff.length,leaveRequests:leaveCount,principalUserId:adminPrincipal.userId,principalMembershipId};
  }

  function seedSampleData() {
    const session = currentSession();
    if (!session || session.role !== "institution" || session.institutionRole !== "school_admin") throw new Error("Sign in as the Gaya College Institution Admin to create its demo data.");
    const tenant = ensureTenant(), {iam,data} = tenant, metaValue = tenant.meta;
    if (metaValue.sampleDataCreated) {
      const phase2=metaValue.phase2DemoDataSeeded?{timetableSessions:(data.getStateFor(tenant.institution.institutionId).timetable||[]).filter(x=>x.status==="active").length,facultyWithWorkload:data.workloadSnapshot().length,leaveRequests:data.listFacultyLeave().length,principalUserId:metaValue.ids?.principalUserId||"",principalMembershipId:metaValue.ids?.principalMembershipId||""}:seedPhase2DemoData(tenant);
      const summary={...(metaValue.summary||{}),...phase2};
      writeMeta({...metaValue,phase2DemoDataSeeded:true,phase2DemoDataSeededAt:new Date().toISOString(),summary,ids:{...metaValue.ids,principalUserId:phase2.principalUserId||metaValue.ids?.principalUserId,principalMembershipId:phase2.principalMembershipId||metaValue.ids?.principalMembershipId}});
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
    state = data.getStateFor(tenant.institution.institutionId);
    const department = (state.departments || []).find(row => row.code === "SCI");
    if (!department) throw new Error("The Science department could not be found.");
    data.setDepartmentClasses(department.departmentId, classes.map(row => row.classId));
    state = data.getStateFor(tenant.institution.institutionId);
    for (const cls of classes) {
      if (!(state.assignments || []).some(row => row.teacherMembershipId === teacherMembership.membershipId && row.classId === cls.classId && row.subjectId === subjects[0].subjectId && row.status !== "inactive")) {
        data.assignTeacher({teacherMembershipId:teacherMembership.membershipId,classId:cls.classId,subjectId:subjects[0].subjectId});
        state = data.getStateFor(tenant.institution.institutionId);
      }
    }

    for (let number = 1; number <= 200; number++) {
      const branchIndex = Math.floor((number - 1) / 40);
      const username = number === 1 ? "BhanuStudent" : "gaya.student." + String(number).padStart(3,"0");
      const displayName = number === 1 ? "Bhanu Student" : "Gaya Demo Student " + String(number).padStart(3,"0");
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
    writeMeta({...metaValue,sampleDataCreated:true,sampleDataCreatedAt:new Date().toISOString(),phase2DemoDataSeeded:true,phase2DemoDataSeededAt:new Date().toISOString(),summary,ids:{...metaValue.ids,branchIds:branches.map(row=>row.branchId),classIds:classes.map(row=>row.classId),principalUserId:phase2.principalUserId,principalMembershipId:phase2.principalMembershipId}});
    return summary;
  }
  window.C10DemoAccountAuth = Object.freeze({login,currentSession,clearSession,ensureTenant,seedSampleData,meta});
})();