/* First-login prompt for the seven-day Demo Institution demo account. */
(() => {
  "use strict";
  let mounted = false;
  const dismissedKey = "udbhava_demo_wizard_dismissed_v1";
  const style = `
    .institution-demo-backdrop{position:fixed;inset:0;z-index:100500;display:grid;place-items:center;padding:18px;background:rgba(26,28,54,.58);backdrop-filter:blur(8px)}
    .institution-demo-card{width:min(650px,100%);max-height:92vh;overflow:auto;border:1px solid #e4e2f0;border-radius:24px;padding:clamp(22px,4vw,34px);background:linear-gradient(145deg,#fff 0%,#fbfaff 65%,#f0f8f2 100%);box-shadow:0 28px 90px rgba(20,20,50,.28);color:#292c4c;font-family:Aptos,Inter,system-ui,sans-serif}
    .institution-demo-kicker{display:inline-flex;padding:7px 11px;border-radius:999px;background:#eeebfa;color:#5146a3;font-size:11px;font-weight:850;letter-spacing:.1em;text-transform:uppercase}
    .institution-demo-card h2{font-size:clamp(25px,4vw,34px);line-height:1.1;letter-spacing:-.035em;margin:16px 0 9px;color:#29284f}
    .institution-demo-card p{color:#6b6d83;line-height:1.6}
    .institution-demo-stats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin:20px 0}
    .institution-demo-stat{background:#fff;border:1px solid #e5e3ef;border-radius:15px;padding:15px}
    .institution-demo-stat b{display:block;font-size:23px;color:#5146a3}.institution-demo-stat span{font-size:12px;color:#74758a}
    .institution-demo-note{border:1px solid #dceade;background:#f2f8f2;border-radius:13px;padding:12px 14px;font-size:13px;color:#41614b}
    .institution-demo-actions{display:flex;gap:10px;flex-wrap:wrap;margin-top:22px}
    .institution-demo-actions button{border:0;border-radius:12px;padding:12px 18px;font:inherit;font-weight:800;cursor:pointer}
    .institution-demo-primary{background:#5146a3;color:#fff}.institution-demo-secondary{background:#f0eff7;color:#5146a3}
    .institution-demo-status{margin-top:14px;padding:12px;border-radius:12px;background:#f3f2f9;color:#4c4c6a;font-size:13px}
    .institution-demo-status.error{background:#fff0f0;color:#982d3b}
    @media(max-width:520px){.institution-demo-stats{grid-template-columns:1fr}.institution-demo-stat{display:flex;align-items:center;justify-content:space-between}}
  `;
  function academicDemoDataNeedsRepair(meta) {
    try {
      const demoSession = window.C10DemoAccountAuth?.currentSession?.();
      const institutionId = meta?.institutionId || demoSession?.institutionId;
      if (!institutionId) return true;
      const data = window.ExamGuruInstitutionData;
      const iam = window.ExamGuruLocalIAM;
      if (!data || !iam) return true;
      const state = data.getStateFor(institutionId);
      const classes = (state.classes || []).filter(row => row.status !== "inactive");
      const subjects = (state.subjects || []).filter(row => row.status !== "inactive");
      const timetable = (state.timetable || []).filter(row => row.status === "active");
      const expected = classes.flatMap(classRow => {
        const ids = Array.isArray(classRow.subjectIds) ? classRow.subjectIds.map(String) : [];
        return ids.filter(id => subjects.some(subject => String(subject.subjectId) === id))
          .map(subjectId => ({ classId: classRow.classId, subjectId }));
      });
      const coverageComplete = expected.length > 0 && expected.every(pair =>
        timetable.some(slot => slot.classId === pair.classId && slot.subjectId === pair.subjectId)
      );
      const users = iam.allUsers() || [];
      const admins = users.filter(user => user.status !== "inactive" &&
        (user.roles || []).some(role => role.role === "platform_admin" && !role.institutionId));
      const activeAdminSession = (() => {
        try {
          const raw = sessionStorage.getItem("examguru_mvp_admin_session_v1");
          const session = raw ? JSON.parse(raw) : null;
          return session && session.role === "admin" && session.rbacTestMode === "local-platform-admin"
            ? session : null;
        } catch (_) { return null; }
      })();
      const targetAdminUsername = activeAdminSession?.username || iam.platformAdminUsername || "";
      const principalOwner = targetAdminUsername
        ? admins.find(user => String(user.username).toLowerCase() === String(targetAdminUsername).toLowerCase())
        : admins.length === 1 ? admins[0] : null;
      const principalLinked = !!principalOwner && (principalOwner.roles || []).some(role =>
        role.role === "principal" && role.institutionId === institutionId && role.status !== "inactive"
      );
      const workloadReady=(state.workloadLimits||[]).some(row=>row.teacherMembershipId);
      const leaveReady=(state.leaveRequests||[]).some(row=>["pending","approved","pending_hod","pending_principal"].includes(row.status));
      return !coverageComplete || !principalLinked || !workloadReady || !leaveReady;
    } catch (_) { return true; }
  }

  function show(auth) {
    if (mounted || !auth || auth.demoAccountSession !== true || auth.role !== "institution" || auth.institutionRole !== "school_admin") return;
    const meta = window.C10DemoAccountAuth?.meta?.();
    const needsAcademicUpgrade=!!meta?.sampleDataCreated&&(
      Number(meta?.phase2DemoDataSeedVersion||0)<2 || academicDemoDataNeedsRepair(meta)
    );
    if (meta?.sampleDataCreated && !needsAcademicUpgrade) return;
    if (sessionStorage.getItem(dismissedKey) === "true" && !needsAcademicUpgrade) return;
    mounted = true;
    const css = document.createElement("style"); css.textContent = style; document.head.append(css);
    const backdrop = document.createElement("div"); backdrop.className = "institution-demo-backdrop";
    const card = document.createElement("section"); card.className = "institution-demo-card"; card.setAttribute("role","dialog"); card.setAttribute("aria-modal","true");
    const expiry = new Date(auth.demoExpiresAt).toLocaleString();
    card.innerHTML = `
      <span class="institution-demo-kicker">${meta?.sampleDataCreated ? "Academic demo upgrade · Demo Institution" : "First-login setup · Demo Institution"}</span>
      <h2>Welcome to your demo institution</h2>
      <p>Your Demo Institution workspace is ready. ${meta?.sampleDataCreated ? "Your original campus and student sample already exists. Add the new timetable, workload, leave and Principal testing records to this browser." : "Create a realistic sample campus now so you can explore institution operations, teaching and student experiences."}</p>
      <div class="institution-demo-stats">
        <div class="institution-demo-stat"><b>5</b><span>Branches / campuses</span></div>
        <div class="institution-demo-stat"><b>200</b><span>Student profiles</span></div>
        <div class="institution-demo-stat"><b>Class 10</b><span>Course content enabled</span></div>
      </div>
      <div class="institution-demo-note">All sample records are saved only in this browser. No real student data is used. Your demo login expires on <strong>${expiry}</strong>.</div>
      <div class="institution-demo-actions">
        <button class="institution-demo-primary" id="institutionCreateDemoData" type="button">${meta?.sampleDataCreated ? "Add academic demo data" : "Create demo data"}</button>
        <button class="institution-demo-secondary" id="institutionSkipDemoData" type="button">Not now</button>
      </div>
      <div class="institution-demo-status" id="institutionDemoStatus" role="status">This setup can be completed once for this browser.</div>
    `;
    backdrop.append(card); document.body.append(backdrop);
    const status = card.querySelector("#institutionDemoStatus"), create = card.querySelector("#institutionCreateDemoData");
    card.querySelector("#institutionSkipDemoData").addEventListener("click", () => {
      sessionStorage.setItem(dismissedKey,"true"); backdrop.remove();
    });
    create.addEventListener("click", () => {
      create.disabled = true; card.querySelector("#institutionSkipDemoData").disabled = true;
      create.textContent = "Preparing sample records…"; status.textContent = "Creating institution sample records, timetable sessions, workload targets, leave requests and Principal access.";
      try {
        const summary = window.C10DemoAccountAuth.seedSampleData();
        card.innerHTML = `
          <span class="institution-demo-kicker">Setup complete</span>
          <h2>Demo Institution is ready to explore</h2>
          <p>Your browser-local demo workspace has been created and checked.</p>
          <div class="institution-demo-stats">
            <div class="institution-demo-stat"><b>${summary.branches}</b><span>Branches</span></div>
            <div class="institution-demo-stat"><b>${summary.students}</b><span>Students</span></div>
            <div class="institution-demo-stat"><b>${summary.classes}</b><span>Class 10 sections</span></div>
            <div class="institution-demo-stat"><b>${summary.timetableSessions||0}</b><span>Timetable sessions</span></div>
            <div class="institution-demo-stat"><b>${summary.leaveRequests||0}</b><span>Leave samples</span></div>
          </div>
          <div class="institution-demo-note">Class 10 curriculum access is enabled. Demo data now includes a class/teacher timetable, workload targets, leave requests at HOD and Principal stages, and an institution-scoped Principal membership for the active Platform Admin identity. Sample records remain in this browser only.</div>
          <div class="institution-demo-actions"><button class="institution-demo-primary" id="institutionOpenWorkspace" type="button">Open Demo Institution</button></div>
        `;
        card.querySelector("#institutionOpenWorkspace").addEventListener("click", () => { sessionStorage.removeItem(dismissedKey); location.reload(); });
      } catch (error) {
        create.disabled = false; create.textContent = "Retry demo data setup";
        const skip = card.querySelector("#institutionSkipDemoData"); if (skip) skip.disabled = false;
        status.textContent = error && error.message || "Demo data could not be created. Please try again.";
        status.classList.add("error");
      }
    });
  }
  window.addEventListener("examguru-auth-state-ready", event => show(event.detail));
  if (window.ExamGuruAuthState) show(window.ExamGuruAuthState);
})();