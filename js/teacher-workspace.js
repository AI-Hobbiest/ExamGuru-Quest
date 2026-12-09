/* Personal staff workspace: timetable, workload, leave and cover duties. */
(()=>{
  "use strict";
  const $=id=>document.getElementById(id),dayNames=["","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"];
  let rendered=false,auth=null,db=null;
  const el=(tag,cls,text)=>{const x=document.createElement(tag);if(cls)x.className=cls;if(text!==undefined)x.textContent=text;return x;};
  function show(host,rows,empty,render){host.replaceChildren();if(!rows.length){host.append(el("p","academic-muted",empty));return;}rows.forEach(row=>host.append(render(row)));}
  function teacherId(){return String(auth?.teacherMembershipId||auth?.membershipId||"");}
  function nameFor(rows,id,key){return rows.find(x=>x[key]===id)?.name||id;}
  function renderTimetable(state,teacherMembershipId){
    const host=$("mySpaceTimetableList"),classes=state.classes||[],subjects=state.subjects||[];
    const rows=(state.timetable||[]).filter(x=>x.status==="active"&&x.teacherMembershipId===teacherMembershipId).sort((a,b)=>Number(a.dayOfWeek)-Number(b.dayOfWeek)||String(a.startTime).localeCompare(String(b.startTime)));
    const table=el("table","academic-table"),head=el("thead"),tr=el("tr");
    ["Day","Time","Class","Subject","Session"].forEach(x=>tr.append(el("th","",x)));head.append(tr);table.append(head);
    const body=el("tbody");rows.forEach(x=>{const row=el("tr");[
      dayNames[Number(x.dayOfWeek)]||"—",String(x.startTime||"")+"–"+String(x.endTime||""),nameFor(classes,x.classId,"classId"),nameFor(subjects,x.subjectId,"subjectId"),x.sessionType==="lab"?"Laboratory":"Theory"
    ].forEach((v,i)=>row.append(el("td","",i===2?((classes.find(y=>y.classId===x.classId)?.name)||v):i===3?((subjects.find(y=>y.subjectId===x.subjectId)?.name)||v):v)));body.append(row);});
    table.append(body);host.replaceChildren();if(rows.length)host.append(table);else host.append(el("p","academic-muted","No timetable sessions are assigned to your membership yet."));
    return rows;
  }
  function renderWorkload(teacherMembershipId){
    const host=$("mySpaceWorkloadSummary"),row=db.workloadSnapshot().find(x=>x.teacherMembershipId===teacherMembershipId);host.replaceChildren();
    if(!row){host.append(el("p","academic-muted","Workload information is not available yet."));return null;}
    const stats=el("div","academic-summary");
    [["Weekly teaching",Number(row.weeklyHours).toFixed(2)+" h"],["Weekly target",(row.minWeeklyHours??"—")+"–"+(row.maxWeeklyHours??"—")+" h"],["Scheduled sessions",row.weeklySlots],["Status",row.status.replace(/-/g," ")]].forEach(([label,value])=>{const card=el("div","academic-metric");card.append(el("strong","",value),el("span","",label));stats.append(card);});
    host.append(stats);return row;
  }
  function renderLeave(state,teacherMembershipId){
    const types=db.getLeaveWorkflow().filter(x=>x.active!==false),select=$("mySpaceLeaveType");
    select.replaceChildren();types.forEach(x=>{const option=el("option","",x.label);option.value=x.code;select.append(option);});
    const balances=db.leaveBalanceSnapshot({teacherMembershipId}),balanceHost=$("mySpaceLeaveBalance"),table=el("table","academic-table"),head=el("thead"),hr=el("tr");
    ["Leave type","Entitlement","Used","Adjustment","Available"].forEach(x=>hr.append(el("th","",x)));head.append(hr);table.append(head);const body=el("tbody");
    balances.forEach(x=>{const row=el("tr");[
      x.label,x.entitlementDays===null?"Not configured":x.entitlementDays+" days",x.usedDays+" days",(x.adjustmentDays>0?"+":"")+x.adjustmentDays+" days",x.remainingDays===null?"—":x.remainingDays+" days"
    ].forEach(v=>row.append(el("td","",v)));body.append(row);});table.append(body);balanceHost.replaceChildren();if(balances.length)balanceHost.append(table);else balanceHost.append(el("p","academic-muted","Leave categories are not configured."));
    const history=db.listFacultyLeave({teacherMembershipId}),historyHost=$("mySpaceLeaveHistory");
    show(historyHost,history,"You have not submitted any leave requests.",x=>{const card=el("div","academic-metric"),chain=(x.approvalSteps||[]).map(s=>s.role.toUpperCase()+": "+s.status).join(" → ");card.append(el("strong","",x.leaveLabel||x.leaveType),el("span","",x.fromDate+" to "+x.toDate+" · "+x.status+" · "+chain));if(x.reviewNote)card.append(el("small","academic-muted",x.reviewNote));return card;});
    return history;
  }
  function renderSubstitutions(teacherMembershipId){
    const host=$("mySpaceSubstitutionList"),rows=db.listSubstitutions({teacherMembershipId}).filter(x=>x.substituteMembershipId===teacherMembershipId);
    show(host,rows,"No cover duties have been assigned to you.",x=>{const card=el("div","academic-metric");card.append(el("strong","",x.sessionDate+" · "+x.startTime+"–"+x.endTime),el("span","",(x.classId||"Class")+" · "+(x.subjectId||"Subject")+" · Cover for "+(x.absentTeacherMembershipId||"colleague")));return card;});
  }
  function render(authState){
    if(rendered)return;rendered=true;auth=authState||window.ExamGuruAuthState;db=window.ExamGuruInstitutionData;
    const status=$("teacherStatus"),context=$("teacherContext");
    try{
      if(!auth||auth.role!=="institution"||!["teacher","hod"].includes(auth.institutionRole))throw new Error("An authorised Teacher or HOD membership is required to open My Space.");
      const institutionId=String(auth.institutionId||sessionStorage.getItem("examguru_active_institution_v1")||""),teacherMembershipId=teacherId(),iam=window.ExamGuruLocalIAM;
      if(!institutionId||!teacherMembershipId||!iam||!db)throw new Error("Your staff membership or institution records could not be loaded. Please sign in again.");
      db.setInstitution(institutionId);
      const state=db.getStateFor(institutionId),inst=iam.findInstitution(institutionId),timetable=renderTimetable(state,teacherMembershipId),workload=renderWorkload(teacherMembershipId),leaves=renderLeave(state,teacherMembershipId);
      renderSubstitutions(teacherMembershipId);
      const pending=leaves.filter(x=>x.status==="pending").length;
      const summary=$("mySpaceSummary");summary.replaceChildren();
      [["Timetable sessions",timetable.length],["Teaching hours / week",workload?Number(workload.weeklyHours).toFixed(2)+" h":"—"],["Pending leave requests",pending],["Cover duties",db.listSubstitutions({teacherMembershipId}).length]].forEach(([label,value])=>{const card=el("div","academic-metric");card.append(el("strong","",value),el("span","",label));summary.append(card);});
      context.textContent=(inst?.name||institutionId)+" · "+teacherMembershipId+" · "+(auth.institutionRole==="hod"?"HOD + Teacher membership":"Teacher membership");
      status.textContent="Welcome to My Space · your personal information is scoped to your staff membership.";
      $("mySpaceSubmitLeave").addEventListener("click",()=>{try{const request=db.submitFacultyLeave({fromDate:$("mySpaceLeaveFrom").value,toDate:$("mySpaceLeaveTo").value,leaveType:$("mySpaceLeaveType").value,reason:$("mySpaceLeaveReason").value});$("mySpaceLeaveReason").value="";const updatedState=db.getStateFor(institutionId),updatedTimetable=renderTimetable(updatedState,teacherMembershipId),updatedWorkload=renderWorkload(teacherMembershipId),updatedLeaves=renderLeave(updatedState,teacherMembershipId);renderSubstitutions(teacherMembershipId);const updatedSummary=$("mySpaceSummary");updatedSummary.replaceChildren();[["Timetable sessions",updatedTimetable.length],["Teaching hours / week",updatedWorkload?Number(updatedWorkload.weeklyHours).toFixed(2)+" h":"—"],["Pending leave requests",updatedLeaves.filter(x=>x.status==="pending").length],["Cover duties",db.listSubstitutions({teacherMembershipId}).filter(x=>x.substituteMembershipId===teacherMembershipId).length]].forEach(([label,value])=>{const card=el("div","academic-metric");card.append(el("strong","",value),el("span","",label));updatedSummary.append(card);});window.UdbhavaFeedback?.success("Your leave request has been submitted.");}catch(e){status.textContent=e.message;status.style.color="#a54e4b";}});
    }catch(e){rendered=false;status.textContent=e.message||"Unable to load My Space.";status.style.color="#a54e4b";}
  }
  window.addEventListener("examguru-auth-state-ready",event=>render(event.detail),{once:true});
  if(window.ExamGuruAuthState)render(window.ExamGuruAuthState);
})();