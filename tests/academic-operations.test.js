"use strict";
const assert=require("node:assert/strict");
const fs=require("node:fs");
const vm=require("node:vm");

const institutionId="INST-ACADEMIC-OPS-TEST";
const accounts=[
 {userId:"USER-T1",username:"teacher.one",displayName:"Teacher One",status:"active",roles:[{role:"teacher",institutionId,membershipId:"MEM-T1"}]},
 {userId:"USER-T2",username:"teacher.two",displayName:"Teacher Two",status:"active",roles:[{role:"teacher",institutionId,membershipId:"MEM-T2"}]},
 {userId:"USER-PRINCIPAL",username:"principal.one",displayName:"Principal One",status:"active",roles:[{role:"principal",institutionId,membershipId:"MEM-PRINCIPAL"}]}
];
const memory={};
const localStorage={
 getItem:key=>Object.prototype.hasOwnProperty.call(memory,key)?memory[key]:null,
 setItem:(key,value)=>{memory[key]=String(value);return true;},
 removeItem:key=>{delete memory[key];}
};
const session={examguru_active_institution_v1:institutionId};
const sessionStorage={getItem:key=>session[key]||null,setItem:(key,value)=>{session[key]=String(value);},removeItem:key=>{delete session[key];}};
const iam={
 findUser:value=>accounts.find(x=>x.userId===value||x.username===value)||null,
 findInstitution:id=>id===institutionId?{institutionId,name:"Academic Operations Test College"}:null,
 allUsers:()=>accounts,
 saveUser:user=>{const i=accounts.findIndex(x=>x.userId===user.userId);if(i>=0)accounts[i]=user;return user;},
 assignRole(userId,role,inst,options={}){const u=accounts.find(x=>x.userId===userId);if(!u)throw Error("User not found");const m={role,institutionId:inst,membershipId:"MEM-"+role.toUpperCase(),branchId:options.branchId||null};u.roles.push(m);return m;}
};
const window={ExamGuruLocalIAM:iam,ExamGuruAuthState:{role:"institution",institutionRole:"school_admin",institutionId}};
const context={window,localStorage,sessionStorage,Date,Math,JSON,Number,String,Array,Object,Error,RegExp,Set,Map};
vm.runInNewContext(fs.readFileSync("js/institution-data-store.js","utf8"),context,{filename:"institution-data-store.js"});
const db=window.ExamGuruInstitutionData;
db.setInstitution(institutionId);

const branch=db.createBranch("Main Campus","MAIN");
const grade=db.createGrade("Grade 10","G10");
const subject=db.createSubject("Mathematics","MATH");
const classA=db.createClass({name:"Grade 10 A",branchId:branch.branchId,gradeId:grade.gradeId,subjectIds:[subject.subjectId],academicYear:"2026-27"});
db.assignTeacher({teacherMembershipId:"MEM-T1",classId:classA.classId,subjectId:subject.subjectId});
db.assignTeacher({teacherMembershipId:"MEM-T2",classId:classA.classId,subjectId:subject.subjectId});

const slot=db.saveTimetableSlot({teacherMembershipId:"MEM-T1",classId:classA.classId,subjectId:subject.subjectId,dayOfWeek:1,startTime:"08:00",endTime:"08:45",room:"R-101"});
assert.equal(slot.status,"active");
assert.equal(db.listTimetable().length,1);

assert.throws(()=>db.saveTimetableSlot({teacherMembershipId:"MEM-T1",classId:classA.classId,subjectId:subject.subjectId,dayOfWeek:1,startTime:"08:30",endTime:"09:15",room:"R-102"}),/teacher already has/i,"teacher overlap is rejected");
assert.throws(()=>db.saveTimetableSlot({teacherMembershipId:"MEM-T2",classId:classA.classId,subjectId:subject.subjectId,dayOfWeek:1,startTime:"08:30",endTime:"09:15",room:"R-102"}),/class already has/i,"class overlap is rejected");
const otherSubject=db.createSubject("English","ENG");
const classB=db.createClass({name:"Grade 10 B",branchId:branch.branchId,gradeId:grade.gradeId,subjectIds:[otherSubject.subjectId],academicYear:"2026-27"});
assert.throws(()=>db.saveTimetableSlot({teacherMembershipId:"MEM-T1",classId:classB.classId,subjectId:otherSubject.subjectId,dayOfWeek:2,startTime:"08:00",endTime:"08:45"}),/teacher must have an active assignment/i,"teacher cannot be scheduled for an unassigned class-subject pair");

db.saveWorkloadLimit({teacherMembershipId:"MEM-T1",maxWeeklySlots:1});
assert.equal(db.workloadSnapshot().find(x=>x.teacherMembershipId==="MEM-T1").status,"within-limit");
db.saveTimetableSlot({teacherMembershipId:"MEM-T1",classId:classA.classId,subjectId:subject.subjectId,dayOfWeek:2,startTime:"08:00",endTime:"08:45",room:"R-101"});
const workload=db.workloadSnapshot().find(x=>x.teacherMembershipId==="MEM-T1");
assert.equal(workload.weeklySlots,2);
assert.equal(workload.status,"over-limit");

window.ExamGuruAuthState={role:"institution",institutionRole:"teacher",institutionId,membershipId:"MEM-T1",teacherMembershipId:"MEM-T1"};
assert.throws(()=>db.submitFacultyLeave({fromDate:"2026-02-31",toDate:"2026-03-01",leaveType:"annual",reason:"Invalid date test"}),/valid leave date range/i,"invalid calendar dates are rejected");
const leave=db.submitFacultyLeave({fromDate:"2026-12-14",toDate:"2026-12-15",leaveType:"annual",reason:"Planned personal leave"});
assert.equal(leave.status,"pending");
assert.equal(db.affectedLeaveSessions(leave.requestId).length,2);
assert.throws(()=>db.reviewFacultyLeave({requestId:leave.requestId,decision:"approved"}),/only an authorised institution admin/i,"faculty cannot approve their own leave");
assert.throws(()=>db.submitFacultyLeave({fromDate:"2026-12-14",toDate:"2026-12-14",leaveType:"annual",reason:"Duplicate request"}),/already have a pending or approved leave request/i,"overlapping leave requests are rejected");

window.ExamGuruAuthState={role:"institution",institutionRole:"school_admin",institutionId};
db.reviewFacultyLeave({requestId:leave.requestId,decision:"approved",reviewNote:"Approved"});
const occurrences=db.affectedLeaveSessions(leave.requestId);
assert.equal(occurrences.length,2);
const substitute=db.saveSubstitution({requestId:leave.requestId,slotId:occurrences[0].slotId,sessionDate:occurrences[0].sessionDate,substituteMembershipId:"MEM-T2",notes:"Lesson handover shared"});
assert.equal(substitute.status,"assigned");
assert.equal(db.listSubstitutions({teacherMembershipId:"MEM-T2"}).length,1);
assert.equal(db.saveSubstitution({requestId:leave.requestId,slotId:occurrences[0].slotId,sessionDate:occurrences[0].sessionDate,substituteMembershipId:"MEM-T2"}).substitutionId,substitute.substitutionId,"repeating the same substitution request is idempotent");
assert.throws(()=>db.saveSubstitution({requestId:leave.requestId,slotId:occurrences[0].slotId,sessionDate:"2026-12-15",substituteMembershipId:"MEM-T2"}),/does not occur on this date/i,"a weekly session cannot be substituted on the wrong weekday");

window.ExamGuruAuthState={role:"institution",institutionRole:"teacher",institutionId,membershipId:"MEM-T2",teacherMembershipId:"MEM-T2"};
assert.equal(db.listSubstitutions({teacherMembershipId:"MEM-T2"}).length,1);
assert.equal(db.listSubstitutions({teacherMembershipId:"MEM-T1"}).length,1);
assert.throws(()=>db.saveTimetableSlot({teacherMembershipId:"MEM-T2",classId:classA.classId,subjectId:subject.subjectId,dayOfWeek:3,startTime:"08:00",endTime:"08:45"}),/only an authorised institution admin/i,"faculty cannot change the timetable");


/* Phase 2.1 — institution structure, matrix slots, norms and multi-stage leave. */
window.ExamGuruAuthState={role:"institution",institutionRole:"school_admin",institutionId};
const department=db.createDepartment("Science","SCI");
db.addDepartmentMember(department.departmentId,"MEM-T1");
db.addDepartmentMember(department.departmentId,"MEM-T2");
db.setDepartmentClasses(department.departmentId,[classA.classId,classB.classId]);
db.appointHod(department.departmentId,"MEM-T1");
db.saveStaffProfile({employeeCode:"EMP-T1",membershipId:"MEM-T1",staffCategory:"teaching",departmentId:department.departmentId,designation:"HOD"});
db.saveStaffProfile({employeeCode:"EMP-T2",membershipId:"MEM-T2",staffCategory:"teaching",departmentId:department.departmentId,designation:"Teacher"});

const structure=db.saveAcademicStructure({weekdays:[1,2,3,4,5,6],periods:[
 {periodNo:1,label:"Period 1",startTime:"08:00",endTime:"08:45",periodType:"teaching"},
 {periodNo:2,label:"Period 2",startTime:"08:45",endTime:"09:30",periodType:"teaching"},
 {periodNo:3,label:"Break",startTime:"09:30",endTime:"10:00",periodType:"break"},
 {periodNo:4,label:"Period 3",startTime:"10:00",endTime:"10:45",periodType:"teaching"},
 {periodNo:5,label:"Period 4",startTime:"10:45",endTime:"11:30",periodType:"teaching"}
]});
assert.equal(structure.weekdays.length,6);
assert.equal(structure.periods.find(x=>x.periodType==="break").label,"Break");
assert.throws(()=>db.saveAcademicStructure({weekdays:[1],periods:[{periodNo:1,label:"One",startTime:"09:00",endTime:"10:00",periodType:"teaching"},{periodNo:2,label:"Two",startTime:"09:45",endTime:"10:30",periodType:"teaching"}]}),/cannot overlap/i,"institution periods cannot overlap");

const labSlot=db.saveStructuredTimetableSlot({teacherMembershipId:"MEM-T2",classId:classA.classId,subjectId:subject.subjectId,dayOfWeek:3,startPeriod:1,endPeriod:2,sessionType:"lab",room:"Physics Lab"});
assert.equal(labSlot.startTime,"08:00");
assert.equal(labSlot.endTime,"09:30");
assert.equal(labSlot.periodSpan,2,"combined laboratory occupies two consecutive periods as one session");
assert.equal(labSlot.sessionType,"lab");
const theorySlot=db.saveStructuredTimetableSlot({teacherMembershipId:"MEM-T1",classId:classA.classId,subjectId:subject.subjectId,dayOfWeek:2,startPeriod:4,endPeriod:4,sessionType:"theory",room:"Room 12"});
assert.equal(theorySlot.periodSpan,1);
assert.throws(()=>db.saveStructuredTimetableSlot({teacherMembershipId:"MEM-T2",classId:classA.classId,subjectId:subject.subjectId,dayOfWeek:2,startPeriod:2,endPeriod:4,sessionType:"lab",room:"Lab"}),/cannot span a break/i,"combined sessions cannot span a break period");
const block=db.addAcademicBlock({days:[4],startPeriod:4,endPeriod:5,blockType:"exam",reason:"Mid-term examinations"});
assert.equal(block.status,"active");
assert.throws(()=>db.saveStructuredTimetableSlot({teacherMembershipId:"MEM-T2",classId:classA.classId,subjectId:subject.subjectId,dayOfWeek:4,startPeriod:4,endPeriod:4,sessionType:"theory"}),/period is blocked/i,"recurring exam blocks prevent timetable allocation");
db.removeAcademicBlock(block.blockId);

const norm=db.saveSubjectNorm({classId:classA.classId,subjectId:subject.subjectId,requiredTheoryPeriods:3,requiredLabPeriods:2,source:"Institution scheme 2026-27, Science"});
assert.equal(norm.requiredLabPeriods,2);
const compliance=db.subjectNormCompliance();
assert.equal(compliance.length,1);
assert.equal(compliance[0].actualTheoryPeriods,3,"norm report counts actual weekly theory periods");
assert.equal(compliance[0].actualLabPeriods,2,"norm report counts all periods in a combined lab block");
db.saveAcademicWorkloadLimit({teacherMembershipId:"MEM-T2",maxWeeklyPeriods:1});
const teacherWorkload=db.academicWorkloadSnapshot().find(x=>x.teacherMembershipId==="MEM-T2");
assert.equal(teacherWorkload.weeklyPeriods,2);
assert.equal(teacherWorkload.status,"over-limit","combined lab periods count towards workload capacity");

const leaveRules=[
 {leaveType:"casual",label:"Casual Leave",thresholdDays:1,shortStages:["hod"],longStages:["hod","principal"]},
 {leaveType:"sick",label:"Sick Leave",thresholdDays:1,shortStages:["hod"],longStages:["hod","principal"]},
 {leaveType:"annual",label:"Annual Leave",thresholdDays:0,shortStages:["hod","principal"],longStages:["hod","principal"]},
 {leaveType:"personal",label:"Personal Leave",thresholdDays:1,shortStages:["hod"],longStages:["hod","principal"]}
];
db.saveLeaveWorkflowRules(leaveRules);
window.ExamGuruAuthState={role:"institution",institutionRole:"teacher",institutionId,membershipId:"MEM-T2",teacherMembershipId:"MEM-T2"};
const routedLeave=db.submitLeaveRequest({leaveType:"casual",fromDate:"2026-12-16",toDate:"2026-12-17",reason:"Family commitment"});
assert.equal(routedLeave.days,2);
assert.deepEqual(routedLeave.approvalSteps.map(x=>x.approverRole),["hod","principal"],"a two-day casual leave routes first to HOD and then to Principal");
window.ExamGuruAuthState={role:"institution",institutionRole:"hod",institutionId,membershipId:"MEM-T1",teacherMembershipId:"MEM-T1"};
assert.equal(db.listApprovalInbox().some(x=>x.requestId===routedLeave.requestId),true,"the assigned HOD sees the leave request in their approval inbox");
db.reviewLeaveStep({requestId:routedLeave.requestId,decision:"approved",reviewNote:"Department cover confirmed"});
assert.equal(db.listFacultyLeave().find(x=>x.requestId===routedLeave.requestId).status,"pending","HOD approval advances to the next stage but does not finalise leave");
assert.equal(db.listApprovalInbox().some(x=>x.requestId===routedLeave.requestId),false,"HOD inbox no longer shows a request after their stage is completed");
window.ExamGuruAuthState={role:"institution",institutionRole:"principal",institutionId,membershipId:"MEM-PRINCIPAL"};
assert.equal(db.listApprovalInbox().some(x=>x.requestId===routedLeave.requestId),true,"Principal sees the second-stage approval in their inbox");
db.reviewLeaveStep({requestId:routedLeave.requestId,decision:"approved",reviewNote:"Approved by Principal"});
assert.equal(db.listFacultyLeave().find(x=>x.requestId===routedLeave.requestId).status,"approved","leave is approved only after all configured stages complete");
assert.throws(()=>db.saveAcademicStructure(structure),/only institution admin/i,"Principal cannot change institution-wide timetable structure");
const affected=db.affectedLeaveSessions(routedLeave.requestId);
assert.ok(affected.some(x=>x.slotId===labSlot.slotId&&x.sessionDate==="2026-12-16"),"approved leave reveals the absent teacher's Wednesday lab session for cover planning");
const cover=db.saveWorkflowSubstitution({requestId:routedLeave.requestId,slotId:labSlot.slotId,sessionDate:"2026-12-16",substituteMembershipId:"MEM-T1",notes:"HOD covers laboratory"});
assert.equal(cover.substituteMembershipId,"MEM-T1");
window.ExamGuruAuthState={role:"institution",institutionRole:"hod",institutionId,membershipId:"MEM-T1",teacherMembershipId:"MEM-T1"};
assert.equal(db.canViewAcademicOverview().scope,"department","HOD sees department-scoped academic overview");
assert.equal(db.saveWorkflowSubstitution({requestId:routedLeave.requestId,slotId:labSlot.slotId,sessionDate:"2026-12-16",substituteMembershipId:"MEM-T1"}).substitutionId,cover.substitutionId,"repeating the same leave cover assignment is idempotent");
window.ExamGuruAuthState={role:"institution",institutionRole:"institution_viewer",institutionId,membershipId:"MEM-VIEWER"};
assert.equal(db.canViewAcademicOverview().scope,"institution","Institution Viewer receives institution-wide read scope");
assert.throws(()=>db.saveSubjectNorm({classId:classA.classId,subjectId:subject.subjectId,requiredTheoryPeriods:4,requiredLabPeriods:2}),/only institution admin/i,"Institution Viewer cannot change institution norms");

console.log("Academic Operations regression tests passed (matrix structure, lab spans, blocks, norms, capacity, staged leave, Principal approvals and substitutions).");
