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
    const rows=(state.timetable||[]).filter(x=>x.status==="active"&&x.teacherMembershipId===teacherMembershipId)
      .sort((a,b)=>Number(a.dayOfWeek)-Number(b.dayOfWeek)||String(a.startTime).localeCompare(String(b.startTime)));
    const structure=db.getAcademicStructure(),working=structure.workingDays||[1,2,3,4,5],periods=[];
    const toMinutes=value=>{const p=String(value||"").split(":").map(Number);return p.length===2?p[0]*60+p[1]:-1;};
    const fmt=value=>String(Math.floor(value/60)).padStart(2,"0")+":"+String(value%60).padStart(2,"0");
    let cursor=toMinutes(structure.startTime||"08:00");
    const count=Number(structure.periodCount||8),duration=Number(structure.periodMinutes||45),breakAfter=Number(structure.breakAfterPeriod||0);
    for(let n=1;n<=count;n++){const start=cursor,end=cursor+duration;periods.push({periodNumber:n,startTime:fmt(start),endTime:fmt(end)});cursor=end;if(n===breakAfter&&n<count)cursor+=Number(structure.breakMinutes||0);}
    const rangeFor=slot=>{if(Number(slot.startPeriod)>0)return {start:Number(slot.startPeriod),count:Number(slot.periodCount||1)};const start=periods.findIndex(p=>p.startTime===slot.startTime),end=periods.findIndex(p=>p.endTime===slot.endTime);return {start:start>=0?start+1:0,count:start>=0&&end>=start?end-start+1:1};};
    const hue=id=>{let value=0;for(const ch of String(id||""))value=(value*31+ch.charCodeAt(0))|0;return Math.abs(value)%360;};
    const hostNote=message=>{host.replaceChildren(el("p","academic-muted",message));};
    if(!rows.length){hostNote("No timetable sessions are assigned to your membership yet.");return rows;}
    if(!periods.length||!working.length){hostNote("Your institution has not configured its timetable structure yet.");return rows;}
    const table=el("table","academic-matrix"),thead=el("thead"),head=el("tr");head.append(el("th","","Hour / period"));
    working.forEach(day=>head.append(el("th","",dayNames[Number(day)]||"Day "+day)));thead.append(head);table.append(thead);
    const body=el("tbody"),occupied=new Set();
    periods.forEach(period=>{
      const row=el("tr"),label=el("td","period-label","P"+period.periodNumber+"\n"+period.startTime+"–"+period.endTime);row.append(label);
      working.forEach(day=>{
        const key=day+":"+period.periodNumber;if(occupied.has(key))return;
        const cell=el("td"),slot=rows.find(item=>Number(item.dayOfWeek)===Number(day)&&rangeFor(item).start===period.periodNumber&&rangeFor(item).start>0);
        if(slot){
          const span=Math.max(1,rangeFor(slot).count);cell.rowSpan=span;
          for(let i=1;i<span;i++)occupied.add(day+":"+(period.periodNumber+i));
          const card=el("div","academic-session"),color=hue(slot.subjectId);
          card.style.backgroundColor="hsl("+color+" 62% 89%)";card.style.borderLeftColor="hsl("+color+" 42% 43%)";
          const subject=subjects.find(x=>x.subjectId===slot.subjectId)?.name||slot.subjectId;
          const className=classes.find(x=>x.classId===slot.classId)?.name||slot.classId;
          card.append(el("strong","",subject),el("span","",className),el("span","",(slot.startTime||period.startTime)+"–"+(slot.endTime||period.endTime)+" · "+(slot.sessionType==="lab"?"Laboratory":"Theory")));
          if(slot.room)card.append(el("small","",slot.room));cell.append(card);
        }else cell.append(el("div","academic-cell-button","Free"));
        row.append(cell);
      });
      body.append(row);
      if(Number(structure.breakAfterPeriod)===period.periodNumber&&period.periodNumber<periods.length){const breakRow=el("tr","break-row"),breakCell=el("td","","BREAK · "+Number(structure.breakMinutes||0)+" min");breakCell.colSpan=working.length+1;breakRow.append(breakCell);body.append(breakRow);}
    });
    table.append(body);const wrap=el("div","academic-matrix-wrap");wrap.append(table);host.replaceChildren(wrap);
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