/* Teacher workspace. Uses the authenticated teacher membership, including an HOD's own teaching membership. */
(()=>{
  "use strict";
  const $=id=>document.getElementById(id);
  let rendered=false;
  function render(auth){
    if(rendered)return;
    rendered=true;
    const status=$("teacherStatus"),host=$("teacherAssignments"),context=$("teacherContext");
    try{
      if(!auth||auth.role!=="institution"||!["teacher","hod"].includes(auth.institutionRole))throw new Error("An authorised Teacher or HOD membership is required to open this workspace.");
      const institutionId=String(auth.institutionId||sessionStorage.getItem("examguru_active_institution_v1")||"");
      const teacherMembershipId=String(auth.teacherMembershipId||auth.membershipId||"");
      const iam=window.ExamGuruLocalIAM,db=window.ExamGuruInstitutionData;
      if(!institutionId||!teacherMembershipId||!iam||!db)throw new Error("Your teaching membership or institution records could not be loaded. Please sign in again.");
      const state=db.getStateFor(institutionId);
      const rows=(state.assignments||[]).filter(x=>x.status!=="inactive"&&x.teacherMembershipId===teacherMembershipId);
      host.replaceChildren();
      rows.forEach(a=>{
        const cls=(state.classes||[]).find(x=>x.classId===a.classId);
        const sub=(state.subjects||[]).find(x=>x.subjectId===a.subjectId);
        const d=document.createElement("div");
        d.className="item";
        d.textContent=(cls?.name||a.classId)+" · "+(sub?.name||a.subjectId)+" · "+a.status;
        host.append(d);
      });
      if(!rows.length)host.textContent="No teaching assignments have been made for this membership.";
      const inst=iam.findInstitution(institutionId);
      context.textContent=(inst?.name||institutionId)+" · "+teacherMembershipId+" · "+rows.length+" assigned class/subject record(s).";
      status.textContent=auth.institutionRole==="hod"?"Your Teacher workspace is ready alongside your HOD responsibilities. Teaching records are scoped to your own teacher membership.":"Your Teacher workspace is ready. Records are scoped to your teacher membership.";
    }catch(e){
      rendered=false;
      status.textContent=e.message||"Unable to load teaching workspace.";
      status.className="status error";
    }
  }
  window.addEventListener("examguru-auth-state-ready",event=>render(event.detail),{once:true});
  if(window.ExamGuruAuthState)render(window.ExamGuruAuthState);
})();