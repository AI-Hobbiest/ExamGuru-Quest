(()=>{"use strict";
const $=id=>document.getElementById(id),days=["","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"],palette=["#D9E9F3","#F7E6C4","#E4DDF5","#DDEEDC","#F4DCE0","#DDEBEA","#F2E3D7","#E2E8F4","#F0E8B9","#DBE7D8"];
let auth,iam,db,scope,manager=false,structure=null,editingSlotId="",selectedCell=null;
const byId=(a,id)=>a.find(x=>String(x.classId||x.subjectId||x.membershipId||x.teacherMembershipId)===String(id));
const status=(m,bad=false)=>{$("timetableStatus").textContent=m;$("timetableStatus").className="status"+(bad?" error":"");};
const make=(tag,cls,txt)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(txt!==undefined)n.textContent=txt;return n;};
const activeTeachers=()=>iam.allUsers().filter(u=>u.status==="active").flatMap(u=>(u.roles||[]).filter(r=>r.role==="teacher"&&r.institutionId===db.currentInstitutionId()&&r.status!=="inactive").map(r=>({user:u,role:r})));
const teacherName=id=>{const x=activeTeachers().find(t=>t.role.membershipId===id);return x?(x.user.displayName||x.user.name||x.user.username):String(id);};
const subjectName=id=>db.subjects().find(x=>x.subjectId===id)?.name||id;
const subjectColor=id=>{const s=subjectName(id);let h=0;for(let i=0;i<s.length;i++)h=(h*31+s.charCodeAt(i))|0;return palette[Math.abs(h)%palette.length];};
const classes=()=>{let rows=db.classes().filter(x=>x.status!=="inactive");if(scope.scope==="department")rows=rows.filter(x=>(db.getState().departments.find(d=>d.departmentId===scope.departmentId)?.classIds||[]).includes(x.classId));return rows;};
const teacherRows=()=>{let rows=activeTeachers();if(scope.scope==="department"){const d=db.getState().departments.find(x=>x.departmentId===scope.departmentId);rows=rows.filter(x=>(d?.memberIds||[]).includes(x.role.membershipId)||x.role.membershipId===d?.hodMembershipId);}if(scope.scope==="self")rows=rows.filter(x=>x.role.membershipId===scope.membershipId);return rows;};
function fill(id,rows,placeholder,value,label,selected){const e=$(id);if(!e)return;e.replaceChildren();const p=make("option","",placeholder);p.value="";e.append(p);rows.forEach(x=>{const o=make("option","",label(x));o.value=value(x);e.append(o);});if(selected&&rows.some(x=>String(value(x))===String(selected)))e.value=selected;}
function assignments(){return (db.getState().assignments||[]).filter(x=>x.status!=="inactive");}
function classAssignments(classId){return assignments().filter(a=>a.classId===classId);}
function teacherAssignments(teacherId){return assignments().filter(a=>a.teacherMembershipId===teacherId);}
function fillEditorSelects(classId,teacherId){
 const classList=classes(),teacherList=teacherRows();
 let selectedClass=classId||$("sessionClass").value||($("timetableView").value==="class"?$("matrixClass").value:"");
 let selectedTeacher=teacherId||$("sessionTeacher").value||($("timetableView").value==="teacher"?$("matrixTeacher").value:"");
 const byClass=selectedClass?classAssignments(selectedClass):[];
 if(!selectedClass&&selectedTeacher){const ids=[...new Set(teacherAssignments(selectedTeacher).map(a=>a.classId))];fill("sessionClass",classList.filter(x=>ids.includes(x.classId)),"Choose class",x=>x.classId,x=>x.name,selectedClass);selectedClass=$("sessionClass").value;}
 else fill("sessionClass",classList,"Choose class",x=>x.classId,x=>x.name,selectedClass);
 const eligibleTeacherIds=[...new Set(classAssignments(selectedClass).map(a=>a.teacherMembershipId))];
 fill("sessionTeacher",teacherList.filter(x=>eligibleTeacherIds.includes(x.role.membershipId)),"Choose teacher",x=>x.role.membershipId,x=>(x.user.displayName||x.user.username)+" · "+x.role.membershipId,selectedTeacher);
 selectedTeacher=$("sessionTeacher").value||selectedTeacher;
 const allowedSubjectIds=[...new Set(assignments().filter(a=>a.classId===selectedClass&&a.teacherMembershipId===selectedTeacher).map(a=>a.subjectId))];
 const cls=db.classes().find(x=>x.classId===selectedClass);
 const subjectRows=db.subjects().filter(x=>x.status!=="inactive"&&allowedSubjectIds.includes(x.subjectId)&&(!cls?.subjectIds?.length||cls.subjectIds.includes(x.subjectId)));
 fill("sessionSubject",subjectRows,"Choose assigned subject",x=>x.subjectId,x=>x.name,$("sessionSubject").value);
}
function structureSummary(){const box=$("currentStructureSummary");if(!structure){box.textContent="No institution structure has been configured yet.";return;}const teaching=structure.periods.filter(p=>p.periodType==="teaching");box.textContent=structure.weekdays.map(d=>days[d]).join(", ")+" · "+teaching.length+" teaching periods/day · "+structure.periods.length+" total rows including breaks · "+structure.periods[0].startTime+"–"+structure.periods[structure.periods.length-1].endTime;}
function renderBlockControls(){if(!structure)return;const opts=structure.periods.filter(x=>x.periodType==="teaching");fill("blockStartPeriod",opts,"From period",x=>x.periodNo,x=>x.label+" · "+x.startTime);fill("blockEndPeriod",opts,"To period",x=>x.periodNo,x=>x.label+" · "+x.endTime);}
function renderBlocks(){const host=$("blockList");host.replaceChildren();const rows=db.getState().academicBlocks||[];if(!rows.length){host.append(make("div","item muted","No examination or event blocks configured."));return;}rows.filter(x=>x.status==="active").forEach(b=>{const line=make("div","item",b.days.map(d=>days[d]).join(", ")+" · Period "+b.startPeriod+"–"+b.endPeriod+" · "+b.reason+(b.dateFrom?" · "+b.dateFrom+" to "+b.dateTo:" · recurring"));if(manager){const del=make("button","btn","Remove block");del.type="button";del.addEventListener("click",()=>run(()=>{db.removeAcademicBlock(b.blockId);renderBlocks();renderMatrix();}));line.append(del);}host.append(line);});}
function renderLegend(){const host=$("subjectLegend");host.replaceChildren();db.subjects().filter(x=>x.status!=="inactive").forEach(s=>{const chip=make("span","",s.name);chip.style.background=subjectColor(s.subjectId);host.append(chip);});}
function sessionPeriodRange(s){if(s.startPeriod&&s.endPeriod)return {start:Number(s.startPeriod),end:Number(s.endPeriod)};if(!structure)return null;const a=structure.periods.find(p=>p.periodType==="teaching"&&p.startTime===s.startTime),b=structure.periods.find(p=>p.periodType==="teaching"&&p.endTime===s.endTime);return a&&b?{start:a.periodNo,end:b.periodNo}:null;}
function blockAt(day,period){const today=$("matrixAsOf").value||new Date().toISOString().slice(0,10);return (db.getState().academicBlocks||[]).find(b=>b.status==="active"&&b.days.includes(day)&&period>=b.startPeriod&&period<=b.endPeriod&&(!b.dateFrom||today>=b.dateFrom)&&(!b.dateTo||today<=b.dateTo));}
function renderAcademicYear(){const mode=$("timetableView").value,entity=mode==="class"?$("matrixClass").value:$("matrixTeacher").value;let ids=[];if(mode==="class"&&entity)ids=[entity];else if(mode==="teacher"&&entity)ids=db.listTimetable({teacherMembershipId:entity}).map(x=>x.classId);const years=[...new Set(ids.map(id=>db.classes().find(x=>x.classId===id)?.academicYear).filter(Boolean))];$("matrixAcademicYear").value=years.length?years.join(", "):"Institution academic year";}
function renderMatrix(){
 renderAcademicYear();
 const host=$("timetableMatrix");host.replaceChildren();if(!structure){host.append(make("div","item","Institution structure not configured. Institution Admin should configure working days, daily periods and breaks below."));return;}
 const mode=$("timetableView").value,entity=mode==="class"?$("matrixClass").value:$("matrixTeacher").value;
 $("matrixClassField").hidden=mode!=="class";$("matrixTeacherField").hidden=mode!=="teacher";
 const visibleDays=structure.weekdays,asOf=$("matrixAsOf").value||new Date().toISOString().slice(0,10);
 if(!entity){host.append(make("div","item","Choose a class or faculty member to display the matrix."));return;}
 const sessions=db.listTimetable().filter(s=>(mode==="class"?s.classId===entity:s.teacherMembershipId===entity)&&(!s.effectiveFrom||asOf>=s.effectiveFrom)&&(!s.effectiveTo||asOf<=s.effectiveTo));
 const table=make("table","tm-matrix"),head=make("thead"),hr=make("tr");hr.append(make("th","","Period / Time"));visibleDays.forEach(d=>hr.append(make("th","",days[d])));head.append(hr);table.append(head);
 const body=make("tbody"),periods=structure.periods;
 const occupied=new Set();
 periods.forEach(p=>{
  const tr=make("tr"),th=make("th","tm-period");const strong=make("strong","",p.label);const small=make("small","",p.startTime+"–"+p.endTime);th.append(strong,small);tr.append(th);
  visibleDays.forEach(day=>{
   const key=day+":"+p.periodNo;if(occupied.has(key))return;
   const slot=sessions.find(s=>Number(s.dayOfWeek)===day&&sessionPeriodRange(s)?.start===p.periodNo);
   if(slot){
    const range=sessionPeriodRange(slot),span=range?range.end-range.start+1:1;
    for(let n=range?.start||p.periodNo;n<=(range?.end||p.periodNo);n++)occupied.add(day+":"+n);
    const td=make("td","tm-cell");td.rowSpan=span;
    const label=mode==="class"?subjectName(slot.subjectId):clsName(slot.classId);
    const slotBtn=make("button","tm-slot");
    slotBtn.style.backgroundColor=subjectColor(slot.subjectId);slotBtn.style.borderColor="#a7b9c5";
    slotBtn.append(make("strong","",label));
    slotBtn.append(make("small","",mode==="class"?teacherName(slot.teacherMembershipId):subjectName(slot.subjectId)));
    slotBtn.append(make("small","",(slot.sessionType==="lab"?"LAB · ":"")+slot.startTime+"–"+slot.endTime+(slot.room?" · "+slot.room:"")));
    slotBtn.type="button";slotBtn.setAttribute("aria-label",days[day]+" "+p.label+" "+label);
    if(manager)slotBtn.addEventListener("click",()=>openEditor({day,period:p.periodNo,slot}));
    else slotBtn.disabled=true;
    td.append(slotBtn);tr.append(td);return;
   }
   const blocked=blockAt(day,p.periodNo);
   const td=make("td","tm-cell");
   if(p.periodType==="break"){td.className="tm-break";td.textContent="Break";}
   else if(blocked){td.className="tm-block";td.textContent=blocked.reason;}
   else if(manager){const cell=make("button","","＋ Add session");cell.type="button";cell.addEventListener("click",()=>openEditor({day,period:p.periodNo}));td.append(cell);}
   else {td.textContent="—";}
   tr.append(td);
  });
  body.append(tr);
 });table.append(body);host.append(table);
}
function updateSpanOptions(start){
 const select=$("sessionSpan"),max=structure.periods.filter(p=>p.periodNo>=start&&p.periodType==="teaching").slice(0,4);let count=0;for(const p of max){if(p.periodNo!==start+count)break;count++;}
 const prior=select.value;select.replaceChildren();for(let i=1;i<=count;i++){const o=make("option","",i===1?"1 period":i+" consecutive periods");o.value=String(i);select.append(o);}select.value=Math.min(Number(prior)||1,count||1);
}
function openEditor({day,period,slot}){
 if(!manager)return;
 if(!slot){if($("timetableView").value==="teacher")$("sessionClass").value="";else $("sessionTeacher").value="";}
 selectedCell={day,period};editingSlotId=slot?.slotId||"";
 $("sessionEditor").hidden=false;$("sessionEditorTitle").textContent=slot?"Edit timetable session":"Create timetable session";
 $("selectedCellContext").textContent=days[day]+" · "+structure.periods.find(x=>x.periodNo===period).label+" · "+structure.periods.find(x=>x.periodNo===period).startTime;
 $("sessionClass").value="";$("sessionTeacher").value="";$("sessionSubject").value="";$("sessionRoom").value="";$("sessionEffectiveFrom").value=slot?.effectiveFrom||"";$("sessionEffectiveTo").value=slot?.effectiveTo||"";
 fillEditorSelects(slot?.classId||( $("timetableView").value==="class"?$("matrixClass").value:""),slot?.teacherMembershipId||($("timetableView").value==="teacher"?$("matrixTeacher").value:""));
 if(slot){$("sessionClass").value=slot.classId;$("sessionTeacher").value=slot.teacherMembershipId;fillEditorSelects(slot.classId,slot.teacherMembershipId);$("sessionSubject").value=slot.subjectId;$("sessionRoom").value=slot.room||"";$("sessionSpan").value=String(slot.periodSpan||1);$("sessionType").value=slot.sessionType||"theory";}
 else {$("sessionSpan").value="1";$("sessionType").value="theory";}
 updateSpanOptions(period);$("sessionSpan").value=String(slot?.periodSpan||1);
 $("deactivateSession").hidden=!slot;
 $("sessionEditor").scrollIntoView({behavior:"smooth",block:"center"});
}
function closeEditor(){$("sessionEditor").hidden=true;selectedCell=null;editingSlotId="";}
function assignmentsChanged(){fillEditorSelects($("sessionClass").value,$("sessionTeacher").value);}
function saveStructure(){
 const weekdays=[...$("workingDayOptions").querySelectorAll('input[type="checkbox"]:checked')].map(x=>Number(x.value));
 const count=Number($("structurePeriods").value),minutes=Number($("structureMinutes").value),breakAfter=Number($("structureBreakAfter").value),breakMinutes=Number($("structureBreakMinutes").value),start=$("structureStart").value;
 if(!start||!Number.isInteger(count)||count<1||count>12||!Number.isInteger(minutes)||minutes<30||minutes>120)throw Error("Enter a valid start time, teaching periods/day and period duration.");
 const toMin=s=>{const [h,m]=s.split(":").map(Number);return h*60+m;},fmt=n=>String(Math.floor(n/60)).padStart(2,"0")+":"+String(n%60).padStart(2,"0");
 let cursor=toMin(start),periodNo=0,periods=[];
 for(let i=1;i<=count;i++){periodNo++;periods.push({periodNo,label:"Period "+i,startTime:fmt(cursor),endTime:fmt(cursor+minutes),periodType:"teaching"});cursor+=minutes;if(breakAfter===i){periodNo++;periods.push({periodNo,label:"Break",startTime:fmt(cursor),endTime:fmt(cursor+breakMinutes),periodType:"break"});cursor+=breakMinutes;}}
 db.saveAcademicStructure({weekdays,periods});structure=db.getAcademicStructure();renderStructure();renderMatrix();status("Institution timetable structure saved.");
}
function renderStructure(){structure=db.getAcademicStructure();if(!structure){$("structurePanel").hidden=!manager;return;}$("structurePanel").hidden=!manager;$("workingDayOptions").querySelectorAll('input[type="checkbox"]').forEach(x=>x.checked=structure.weekdays.includes(Number(x.value)));$("structureStart").value=structure.periods[0]?.startTime||"08:30";const teaching=structure.periods.filter(p=>p.periodType==="teaching");$("structurePeriods").value=teaching.length;const first=teaching[0],second=teaching[1];if(first&&second)$("structureMinutes").value=(Number(second.startTime.slice(0,2))*60+Number(second.startTime.slice(3)))-(Number(first.startTime.slice(0,2))*60+Number(first.startTime.slice(3)));const br=structure.periods.find(p=>p.periodType==="break");$("structureBreakAfter").value=br?String(structure.periods.filter(p=>p.periodType==="teaching"&&p.periodNo<br.periodNo).length):"0";if(br)$("structureBreakMinutes").value=(Number(br.endTime.slice(0,2))*60+Number(br.endTime.slice(3)))-(Number(br.startTime.slice(0,2))*60+Number(br.startTime.slice(3)));structureSummary();renderBlockControls();renderBlocks();}
function loadViewOptions(){
 const cs=classes(),ts=teacherRows();fill("matrixClass",cs,"Choose class",x=>x.classId,x=>x.name);fill("matrixTeacher",ts,"Choose faculty",x=>x.role.membershipId,x=>(x.user.displayName||x.user.username));if(!$("matrixClass").value&&cs.length)$("matrixClass").value=cs[0].classId;if(!$("matrixTeacher").value&&ts.length)$("matrixTeacher").value=ts[0].role.membershipId;fill("sessionClass",cs,"Choose class",x=>x.classId,x=>x.name);fill("sessionTeacher",ts,"Choose teacher",x=>x.role.membershipId,x=>(x.user.displayName||x.user.username));if(scope.scope==="self"){$("timetableView").value="teacher";$("timetableView").disabled=true;$("matrixTeacher").value=scope.membershipId;}if(scope.scope==="department"){$("timetableView").disabled=false;$("matrixClassField").hidden=$("timetableView").value!=="class";$("matrixTeacherField").hidden=$("timetableView").value!=="teacher";}
}
function run(fn){try{fn();renderMatrix();window.UdbhavaFeedback?.success("Your timetable changes have been saved.");status("Timetable updated successfully.");}catch(e){status(e.message||"The timetable action failed.",true);}}
function init(resolved){
 auth=resolved||window.ExamGuruAuthState;iam=window.ExamGuruLocalIAM;db=window.ExamGuruInstitutionData;
 if(!auth||!iam||!db){status("Sign-in details or institution data could not be loaded.",true);return;}
 const sameInst=auth.role==="admin"||auth.role==="institution"&&String(auth.institutionId)===String(db.currentInstitutionId());if(!sameInst){status("Your active institution does not match this page.",true);return;}
 scope=db.canViewAcademicOverview();manager=db.canManageAcademicOperations();
 if(!manager&&scope.scope==="none"){status("You do not have access to this timetable.",true);return;}
 $("structurePanel").hidden=!manager;
 loadViewOptions();if(!$("matrixAsOf").value)$("matrixAsOf").value=new Date().toISOString().slice(0,10);structure=db.getAcademicStructure();renderStructure();renderLegend();
 if(manager){$("saveStructure").addEventListener("click",()=>run(saveStructure));$("addBlock").addEventListener("click",()=>run(()=>{const daysSelected=[...$("blockDays").selectedOptions].map(x=>Number(x.value));db.addAcademicBlock({days:daysSelected,startPeriod:$("blockStartPeriod").value,endPeriod:$("blockEndPeriod").value,blockType:$("blockType").value,dateFrom:$("blockDateFrom").value,dateTo:$("blockDateTo").value,reason:$("blockReason").value});$("blockReason").value="";renderBlocks();}));$("saveSession").addEventListener("click",()=>run(()=>{if(!selectedCell)throw Error("Select an empty matrix cell first.");db.saveStructuredTimetableSlot({slotId:editingSlotId,dayOfWeek:selectedCell.day,startPeriod:selectedCell.period,endPeriod:selectedCell.period+Number($("sessionSpan").value)-1,classId:$("sessionClass").value,subjectId:$("sessionSubject").value,teacherMembershipId:$("sessionTeacher").value,room:$("sessionRoom").value,effectiveFrom:$("sessionEffectiveFrom").value,effectiveTo:$("sessionEffectiveTo").value,sessionType:$("sessionType").value});closeEditor();}));$("cancelSession").addEventListener("click",closeEditor);$("deactivateSession").addEventListener("click",()=>run(()=>{db.deactivateTimetableSlot(editingSlotId);closeEditor();}));$("sessionClass").addEventListener("change",assignmentsChanged);$("sessionTeacher").addEventListener("change",assignmentsChanged);$("sessionSpan").addEventListener("change",()=>{if(Number($("sessionSpan").value)>1)$("sessionType").value="lab";});}
 $("timetableView").addEventListener("change",()=>{loadViewOptions();renderMatrix();});$("matrixClass").addEventListener("change",renderMatrix);$("matrixTeacher").addEventListener("change",renderMatrix);$("matrixAsOf").addEventListener("change",renderMatrix);
 renderMatrix();status(manager?"Manage the institution timetable and structure.":"Read-only academic timetable view.");
}
if(window.ExamGuruAuthState)init(window.ExamGuruAuthState);else window.addEventListener("examguru-auth-state-ready",e=>init(e.detail),{once:true});
})();