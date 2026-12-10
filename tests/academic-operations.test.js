"use strict";
const assert=require("node:assert/strict");
const fs=require("node:fs");
const vm=require("node:vm");
const institutionId="INST-ACADEMIC-OPS-TEST";
const accounts=[
 {userId:"USER-T1",username:"teacher.one",displayName:"Teacher One",status:"active",roles:[{role:"teacher",institutionId,membershipId:"MEM-T1"}]},
 {userId:"USER-T2",username:"teacher.two",displayName:"Teacher Two",status:"active",roles:[{role:"teacher",institutionId,membershipId:"MEM-T2"}]},
 {userId:"USER-P",username:"principal.one",displayName:"Principal One",status:"active",roles:[{role:"principal",institutionId,membershipId:"MEM-PRINCIPAL"}]}
];
const memory={};
const localStorage={getItem:key=>Object.prototype.hasOwnProperty.call(memory,key)?memory[key]:null,setItem:(key,value)=>{memory[key]=String(value);return true;},removeItem:key=>{delete memory[key];}};
const session={examguru_active_institution_v1:institutionId};
const sessionStorage={getItem:key=>session[key]||null,setItem:(key,value)=>{session[key]=String(value);},removeItem:key=>{delete session[key];}};
const iam={
 findUser:value=>accounts.find(x=>x.userId===value||x.username===value)||null,
 findInstitution:id=>id===institutionId?{institutionId,name:"Academic Operations Test College"}:null,
 allUsers:()=>accounts,
 saveUser:user=>{const i=accounts.findIndex(x=>x.userId===user.userId);if(i>=0)accounts[i]=user;return user;},
 assignRole(userId,role,inst,options={}){const u=accounts.find(x=>x.userId===userId);if(!u)throw Error("User not found");const membershipId="MEM-"+role.toUpperCase();const m={role,institutionId:inst,membershipId,branchId:options.branchId||null};u.roles.push(m);return m;}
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
const branchB=db.createBranch("North Campus","NORTH");
const classB=db.createClass({name:"Grade 10 B",branchId:branchB.branchId,gradeId:grade.gradeId,subjectIds:[subject.subjectId],academicYear:"2026-27"});
assert.throws(()=>db.assignTeacher({teacherMembershipId:"MEM-T1",classId:classB.classId,subjectId:subject.subjectId}),/different campus/i,"a teacher cannot be assigned to a second campus");
assert.throws(()=>db.assignTeacher({teacherMembershipId:"MEM-T2",classId:classB.classId,subjectId:subject.subjectId}),/different campus/i,"another teacher also remains restricted to their assigned campus");

db.saveAcademicStructure({workingDays:[1,2,3,4,5],startTime:"08:00",periodCount:8,periodMinutes:45,breakAfterPeriod:4,breakMinutes:30,labBlockSizes:[2,3]});
assert.equal(db.getLeaveWorkflow().find(x=>x.code==="casual").secondApprover,"","CL has one HOD approval by default");
assert.equal(db.getLeaveWorkflow().find(x=>x.code==="personal").secondApprover,"","Personal leave defaults to HOD approval only");
const entitlementWorkflow=db.getLeaveWorkflow().map(x=>({...x,annualEntitlementDays:x.code==="annual"?18:null}));
db.saveLeaveWorkflow(entitlementWorkflow);
assert.equal(db.getLeaveWorkflow().find(x=>x.code==="annual").annualEntitlementDays,18,"institution leave entitlements are configurable per category");
const structure=db.getAcademicStructure();
assert.equal(structure.periodCount,8);
assert.deepEqual(Array.from(structure.workingDays),[1,2,3,4,5]);
assert.throws(()=>db.saveAcademicStructure({workingDays:[1,2,3,4,5],startTime:"08:00",periodCount:14,periodMinutes:120,breakAfterPeriod:4,breakMinutes:30,labBlockSizes:[2,3]}),/cannot extend beyond midnight/i,"institution day cannot be configured beyond 24 hours");

const department=db.createDepartment("Science","SCI");
db.addDepartmentMember(department.departmentId,"MEM-T1");
db.addDepartmentMember(department.departmentId,"MEM-T2");
db.appointHod(department.departmentId,"MEM-T2");

const legacySlot=db.saveTimetableSlot({teacherMembershipId:"MEM-T1",classId:classA.classId,subjectId:subject.subjectId,dayOfWeek:1,startTime:"08:00",endTime:"08:45",room:"R-101"});
assert.equal(legacySlot.status,"active");
assert.equal(db.listTimetable().length,1);
assert.throws(()=>db.addAcademicBlock({dayOfWeek:1,startPeriod:1,periodCount:1,blockType:"exam",reason:"Legacy session collision"}),/already contain a scheduled class/i,"exam blocking detects legacy timetable sessions");
assert.throws(()=>db.saveAcademicStructure({workingDays:[1,2,3,4,5],startTime:"07:45",periodCount:8,periodMinutes:45,breakAfterPeriod:4,breakMinutes:30,labBlockSizes:[2,3]}),/does not align with the new period structure/i,"changing the institution bell time cannot silently hide a legacy timetable session");
assert.throws(()=>db.saveTimetableSlot({teacherMembershipId:"MEM-T1",classId:classA.classId,subjectId:subject.subjectId,dayOfWeek:1,startTime:"08:30",endTime:"09:15",room:"R-102"}),/teacher already has/i,"teacher overlap is rejected");
assert.throws(()=>db.saveTimetableSlot({teacherMembershipId:"MEM-T2",classId:classA.classId,subjectId:subject.subjectId,dayOfWeek:1,startTime:"08:30",endTime:"09:15",room:"R-102"}),/class already has/i,"class overlap is rejected");

const matrixTheory=db.saveMatrixTimetableSlot({teacherMembershipId:"MEM-T1",classId:classA.classId,subjectId:subject.subjectId,dayOfWeek:2,startPeriod:1,periodCount:1,sessionType:"theory",room:"R-101"});
assert.equal(matrixTheory.startTime,"08:00");
assert.equal(matrixTheory.startPeriod,1);
const matrixLab=db.saveMatrixTimetableSlot({teacherMembershipId:"MEM-T1",classId:classA.classId,subjectId:subject.subjectId,dayOfWeek:2,startPeriod:2,periodCount:2,sessionType:"lab",room:"Math Lab"});
assert.equal(matrixLab.periodCount,2);
assert.equal(matrixLab.sessionType,"lab");
assert.throws(()=>db.saveMatrixTimetableSlot({teacherMembershipId:"MEM-T1",classId:classA.classId,subjectId:subject.subjectId,dayOfWeek:2,startPeriod:4,periodCount:2,sessionType:"lab"}),/cannot cross the institution break/i,"combined lab must not cross the break");

const block=db.addAcademicBlock({date:"2026-12-16",startPeriod:5,periodCount:2,blockType:"revision_test",subjectId:subject.subjectId,reason:"Mathematics revision test"});
const wholeDayBlock=db.addAcademicBlock({date:"2026-12-18",startPeriod:1,periodCount:8,blockType:"exam",reason:"Full-day examination"});assert.equal(wholeDayBlock.periodCount,8,"institution admin can block a one-time full day");
assert.equal(block.blockDate,"2026-12-16","new blocks store one explicit calendar date");
assert.equal(block.dayOfWeek,3,"the date-derived weekday is retained for timetable lookup");
assert.equal(block.blockType,"revision_test");assert.equal(block.subjectId,subject.subjectId,"revision test can be associated with one subject");
assert.throws(()=>db.addAcademicBlock({date:"2026-12-16",startPeriod:6,periodCount:1,blockType:"exam",reason:"Overlapping one-time block"}),/already blocked/i,"overlapping blocks on the same date are rejected");
const laterSameWeekday=db.addAcademicBlock({date:"2026-12-23",startPeriod:5,periodCount:2,blockType:"exam",reason:"Following week's exam"});assert.equal(laterSameWeekday.blockDate,"2026-12-23","the same weekday and hours can be blocked on a different date");
assert.throws(()=>db.addAcademicBlock({date:"2026-12-14",startPeriod:1,periodCount:1,blockType:"exam",reason:"Monday lesson clash"}),/already contain a scheduled class/i,"date-specific blocks detect timetable sessions on that exact date");
assert.throws(()=>db.addAcademicBlock({date:"2026-12-15",startPeriod:1,periodCount:1,blockType:"exam",reason:"Tuesday lesson clash"}),/already contain a scheduled class/i,"date-specific blocks detect timetable sessions on the matching weekday and date");
assert.throws(()=>db.addAcademicBlock({date:"2026-02-31",startPeriod:1,periodCount:1,blockType:"exam",reason:"Invalid date"}),/valid calendar date/i,"invalid one-time block dates are rejected");
assert.throws(()=>db.addAcademicBlock({date:"2026-12-24",startPeriod:1,periodCount:1,blockType:"revision_test",reason:"Missing subject"}),/choose the subject/i,"revision tests require a subject");
const dateIndependentSlot=db.saveMatrixTimetableSlot({teacherMembershipId:"MEM-T1",classId:classA.classId,subjectId:subject.subjectId,dayOfWeek:3,startPeriod:5,periodCount:1,sessionType:"theory"});db.deactivateTimetableSlot(dateIndependentSlot.slotId);
assert.equal(db.addAcademicBlock({dayOfWeek:4,startPeriod:8,periodCount:1,blockType:"event",reason:"Legacy recurring event"}).blockDate,"","legacy stored blocks remain readable during migration");
assert.throws(()=>db.saveMatrixTimetableSlot({teacherMembershipId:"MEM-T1",classId:classA.classId,subjectId:subject.subjectId,dayOfWeek:4,startPeriod:8,periodCount:1,sessionType:"theory"}),/slot is blocked/i,"legacy recurring blocks retain their old guard");

db.saveSubjectNorm({classId:classA.classId,subjectId:subject.subjectId,theoryHours:1.5,labHours:1.5});
const norm=db.subjectNormSnapshot().find(x=>x.classId===classA.classId&&x.subjectId===subject.subjectId);
assert.equal(norm.requiredTheoryHours,1.5);
assert.equal(norm.requiredLabHours,1.5);
assert.equal(norm.actualTheoryHours,1.5);
assert.equal(norm.actualLabHours,1.5);
assert.equal(norm.theoryVarianceHours,0);
assert.equal(norm.labVarianceHours,0);

db.saveWorkloadPolicy({minWeeklyHours:1,maxWeeklyHours:2});
let workload=db.workloadSnapshot().find(x=>x.teacherMembershipId==="MEM-T1");
assert.equal(workload.weeklyHours,3);
assert.equal(workload.status,"over-limit");
db.saveFacultyWorkloadLimit({teacherMembershipId:"MEM-T1",minWeeklyHours:2,maxWeeklyHours:4});
workload=db.workloadSnapshot().find(x=>x.teacherMembershipId==="MEM-T1");
assert.equal(workload.status,"within-range");
assert.equal(workload.maxWeeklyHours,4);

window.ExamGuruAuthState={role:"institution",institutionRole:"teacher",institutionId,membershipId:"MEM-T1",teacherMembershipId:"MEM-T1"};
assert.throws(()=>db.submitFacultyLeave({fromDate:"2026-02-31",toDate:"2026-03-01",leaveType:"annual",reason:"Invalid date test"}),/valid leave date range/i,"invalid calendar dates are rejected");
const annual=db.submitFacultyLeave({fromDate:"2026-12-14",toDate:"2026-12-15",leaveType:"annual",reason:"Planned annual leave"});
assert.equal(annual.status,"pending");
assert.deepEqual(Array.from(annual.approvalSteps,x=>x.role),["hod","principal"]);
assert.equal(db.affectedLeaveSessions(annual.requestId).length,3);
assert.throws(()=>db.reviewFacultyLeave({requestId:annual.requestId,decision:"approved"}),/assigned hod|institution admin may override/i,"teacher cannot approve leave");
assert.throws(()=>db.submitFacultyLeave({fromDate:"2026-12-14",toDate:"2026-12-14",leaveType:"annual",reason:"Duplicate request"}),/already have a pending or approved leave request/i,"overlapping leave requests are rejected");

window.ExamGuruAuthState={role:"institution",institutionRole:"principal",institutionId,membershipId:"MEM-PRINCIPAL"};
assert.throws(()=>db.reviewFacultyLeave({requestId:annual.requestId,decision:"approved"}),/assigned hod|institution admin may override/i,"Principal cannot bypass the first HOD approval");
window.ExamGuruAuthState={role:"institution",institutionRole:"hod",institutionId,membershipId:"MEM-T2",teacherMembershipId:"MEM-T2",departmentIds:[department.departmentId]};
db.reviewFacultyLeave({requestId:annual.requestId,decision:"approved",reviewNote:"HOD recommended"});
assert.equal(db.listFacultyLeave().find(x=>x.requestId===annual.requestId).status,"pending");
assert.equal(db.listFacultyLeave().find(x=>x.requestId===annual.requestId).approvalSteps[0].status,"approved");
assert.throws(()=>db.reviewFacultyLeave({requestId:annual.requestId,decision:"approved"}),/principal approval/i,"HOD cannot bypass Principal approval");
window.ExamGuruAuthState={role:"institution",institutionRole:"principal",institutionId,membershipId:"MEM-PRINCIPAL"};
db.reviewFacultyLeave({requestId:annual.requestId,decision:"approved",reviewNote:"Principal approved"});
assert.equal(db.listFacultyLeave().find(x=>x.requestId===annual.requestId).status,"approved");
const occurrences=db.affectedLeaveSessions(annual.requestId);
assert.equal(occurrences.length,3);
let annualBalance=db.leaveBalanceSnapshot({teacherMembershipId:"MEM-T1",year:2026}).find(x=>x.leaveType==="annual");
assert.equal(annualBalance.entitlementDays,18);
assert.equal(annualBalance.usedDays,2,"approved leave consumes configured working days");
assert.equal(annualBalance.remainingDays,16);
window.ExamGuruAuthState={role:"institution",institutionRole:"school_admin",institutionId,username:"admin.one"};
db.saveLeaveBalanceAdjustment({teacherMembershipId:"MEM-T1",leaveType:"annual",adjustmentDays:1,year:2026,reason:"Opening balance correction"});
annualBalance=db.leaveBalanceSnapshot({teacherMembershipId:"MEM-T1",year:2026}).find(x=>x.leaveType==="annual");
assert.equal(annualBalance.adjustmentDays,1);
assert.equal(annualBalance.remainingDays,17,"audited staff adjustment changes available balance");
assert.equal(db.listLeaveBalanceAdjustments({teacherMembershipId:"MEM-T1"}).length,1);

window.ExamGuruAuthState={role:"institution",institutionRole:"teacher",institutionId,membershipId:"MEM-T1",teacherMembershipId:"MEM-T1"};
const casual=db.submitFacultyLeave({fromDate:"2026-12-21",toDate:"2026-12-21",leaveType:"casual",reason:"One day casual leave"});
assert.deepEqual(Array.from(casual.approvalSteps,x=>x.role),["hod"],"CL is routed to a single HOD approval by default");
window.ExamGuruAuthState={role:"institution",institutionRole:"hod",institutionId,membershipId:"MEM-T2",teacherMembershipId:"MEM-T2",departmentIds:[department.departmentId]};
db.reviewFacultyLeave({requestId:casual.requestId,decision:"approved"});
assert.equal(db.listFacultyLeave().find(x=>x.requestId===casual.requestId).status,"approved","CL is completed after one HOD approval");
window.ExamGuruAuthState={role:"institution",institutionRole:"hod",institutionId,membershipId:"MEM-T2",teacherMembershipId:"MEM-T2",departmentIds:[department.departmentId],username:"Teacher Two"};
const hodOwnLeave=db.submitFacultyLeave({fromDate:"2026-12-22",toDate:"2026-12-22",leaveType:"casual",reason:"HOD personal leave"});
assert.throws(()=>db.reviewFacultyLeave({requestId:hodOwnLeave.requestId,decision:"approved"}),/self|assigned hod|institution admin may override/i,"an HOD cannot approve their own leave request");


window.ExamGuruAuthState={role:"institution",institutionRole:"school_admin",institutionId};
const substitute=db.saveSubstitution({requestId:annual.requestId,slotId:occurrences[0].slotId,sessionDate:occurrences[0].sessionDate,substituteMembershipId:"MEM-T2",notes:"Lesson handover shared"});
assert.equal(substitute.status,"assigned");
assert.equal(db.listSubstitutions({teacherMembershipId:"MEM-T2"}).length,1);
assert.equal(db.saveSubstitution({requestId:annual.requestId,slotId:occurrences[0].slotId,sessionDate:occurrences[0].sessionDate,substituteMembershipId:"MEM-T2"}).substitutionId,substitute.substitutionId,"repeating the same substitution request is idempotent");
assert.throws(()=>db.saveSubstitution({requestId:annual.requestId,slotId:occurrences[0].slotId,sessionDate:"2026-12-15",substituteMembershipId:"MEM-T2"}),/does not occur on this date/i,"a weekly session cannot be substituted on the wrong weekday");

window.ExamGuruAuthState={role:"institution",institutionRole:"teacher",institutionId,membershipId:"MEM-T2",teacherMembershipId:"MEM-T2"};
assert.equal(db.listSubstitutions({teacherMembershipId:"MEM-T2"}).length,1);
assert.equal(db.listSubstitutions({teacherMembershipId:"MEM-T1"}).length,1);
assert.throws(()=>db.saveMatrixTimetableSlot({teacherMembershipId:"MEM-T2",classId:classA.classId,subjectId:subject.subjectId,dayOfWeek:4,startPeriod:1,periodCount:1,sessionType:"theory"}),/only institution admin/i,"faculty cannot change timetable through the matrix");
console.log("Academic Operations regression tests passed (period structure, matrix scheduling, exam blocks, subject norms, workload hours, HOD/Principal approvals and substitutions).");
