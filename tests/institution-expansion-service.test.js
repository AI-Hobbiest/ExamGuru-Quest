const assert = require("node:assert/strict");
const { createInstitutionExpansionService } = require("../js/institution-expansion-service.js");

function makeStorage() {
  const values = new Map();
  return {
    values,
    createLocalStore({ kind, recordId, defaults, validate }) {
      const key = kind + ":" + recordId;
      return {
        load() {
          const value = values.has(key) ? structuredClone(values.get(key)) : defaults();
          assert.equal(validate(value), true, "stored record must match its tenant-scoped schema");
          return value;
        },
        save(value) {
          assert.equal(validate(value), true);
          values.set(key, structuredClone(value));
          return { persisted: true };
        }
      };
    }
  };
}
const storage = makeStorage();
const institutionId = "INST-A";
const users = [
  { userId:"u-student", username:"student@example.test", displayName:"Student One", roles:[{role:"student",institutionId,membershipId:"MEM-STUDENT"}] },
  { userId:"u-teacher", username:"teacher@example.test", displayName:"Teacher One", roles:[{role:"teacher",institutionId,membershipId:"MEM-TEACHER"}] },
  { userId:"u-teacher2", username:"teacher2@example.test", displayName:"Teacher Two", roles:[{role:"teacher",institutionId,membershipId:"MEM-TEACHER2"}] }
];
const iam = { allUsers:() => structuredClone(users) };
const tenantData = {
  classes:[{classId:"CLASS-A",name:"Class A",subjectIds:["science"],status:"active"}],
  subjects:[{subjectId:"science",name:"Science"}],
  enrolments:[{classId:"CLASS-A",studentMembershipId:"MEM-STUDENT",status:"active"}],
  assignments:[{classId:"CLASS-A",teacherMembershipId:"MEM-TEACHER",subjectId:"science",status:"active"}],
  departments:[]
};
let counter = 0;
const base = {
  storage, institutionId, tenantData, iam,
  now:() => "2026-12-10T10:00:00.000Z",
  idFactory:prefix => prefix + "-" + (++counter)
};
const admin = createInstitutionExpansionService({ ...base, actor:{role:"admin",username:"platform-admin"} });
const teacher = createInstitutionExpansionService({ ...base, actor:{role:"institution",institutionRole:"teacher",institutionId,membershipId:"MEM-TEACHER",teacherMembershipId:"MEM-TEACHER"} });
const student = createInstitutionExpansionService({ ...base, actor:{role:"student",institutionId,membershipId:"MEM-STUDENT",studentId:"u-student"} });
const otherTeacher = createInstitutionExpansionService({ ...base, actor:{role:"institution",institutionRole:"teacher",institutionId,membershipId:"MEM-TEACHER2",teacherMembershipId:"MEM-TEACHER2"} });
const unresolvedStudent = createInstitutionExpansionService({ ...base, actor:{role:"student",institutionId,username:"unresolved"} });
const paper = {
  kind:"exam-paper-snapshot", paperId:"PAPER-1", title:"Science Term Paper",
  classId:"10", subjectId:"science", totalMarks:20, durationMinutes:60,
  questions:[{questionId:"Q-1",prompt:"Question",type:"short-answer",marks:20}]
};

async function run() {
  assert.equal(admin.localOnly, true);
  assert.equal(admin.serverAuthoritative, false);
  assert.deepEqual(admin.getState().attendance, []);

  const first = teacher.markAttendance({
    classId:"CLASS-A", date:"2026-12-10",
    records:[{studentMembershipId:"MEM-STUDENT",status:"present"}]
  });
  assert.equal(first.length, 1);
  assert.equal(first[0].status, "present");
  teacher.markAttendance({
    classId:"CLASS-A", date:"2026-12-10",
    records:[{studentMembershipId:"MEM-STUDENT",status:"late",note:"Arrived after assembly"}]
  });
  assert.equal(teacher.listAttendance({classId:"CLASS-A",date:"2026-12-10"})[0].status, "late");
  assert.throws(() => teacher.markAttendance({
    classId:"CLASS-A",date:"2026-12-10",records:[{studentMembershipId:"MEM-OTHER",status:"present"}]
  }), /enrolled/);
  assert.throws(() => otherTeacher.markAttendance({
    classId:"CLASS-A",date:"2026-12-10",records:[{studentMembershipId:"MEM-STUDENT",status:"present"}]
  }), /outside your teaching/);
  assert.throws(() => student.markAttendance({
    classId:"CLASS-A",date:"2026-12-10",records:[{studentMembershipId:"MEM-STUDENT",status:"present"}]
  }), /not available/);

  const assessment = admin.createAssessment({
    classId:"CLASS-A", examDate:"2026-12-15", title:"December Assessment", paperSnapshot:paper
  });
  assert.equal(assessment.source, "Udbhava Studio");
  assert.equal(assessment.paperSnapshot.paperId, "PAPER-1");
  assert.equal(assessment.status, "draft");
  assert.throws(() => admin.createAssessment({
    classId:"CLASS-X", paperSnapshot:paper
  }), /active class/);
  assert.throws(() => admin.createAssessment({
    classId:"CLASS-A", subjectId:"subject-not-configured", paperSnapshot:paper
  }), /configured by this institution/);
  assert.throws(() => teacher.recordResult({
    assessmentId:assessment.assessmentId, studentMembershipId:"MEM-STUDENT", marks:10
  }), /Publish the examination/);
  admin.publishAssessment(assessment.assessmentId);
  const result = teacher.recordResult({
    assessmentId:assessment.assessmentId, studentMembershipId:"MEM-STUDENT",
    marks:16, grade:"A", feedback:"Good progress"
  });
  assert.equal(result.percentage, 80);
  assert.equal(result.status, "draft");
  assert.throws(() => teacher.recordResult({
    assessmentId:assessment.assessmentId, studentMembershipId:"MEM-STUDENT", marks:21
  }), /between zero/);
  assert.throws(() => teacher.publishResults(assessment.assessmentId), /not available/);
  admin.publishResults(assessment.assessmentId);
  assert.equal(student.listPublishedResultsForStudent("MEM-STUDENT").length, 1);
  assert.equal(student.listPublishedResultsForStudent("MEM-OTHER").length, 0);

  const opportunity = admin.createPlacementOpportunity({
    title:"Graduate Trainee", organisation:"Example Group", roleTitle:"Analyst", deadline:"2027-01-15"
  });
  assert.throws(() => unresolvedStudent.applyForPlacement({
    opportunityId:opportunity.opportunityId, studentMembershipId:"MEM-STUDENT"
  }), /membership could not be resolved/);
  const application = student.applyForPlacement({
    opportunityId:opportunity.opportunityId, studentMembershipId:"MEM-STUDENT", note:"Interested"
  });
  assert.equal(application.status, "submitted");
  assert.throws(() => student.applyForPlacement({
    opportunityId:opportunity.opportunityId, studentMembershipId:"MEM-OTHER"
  }), /own student membership/);
  assert.throws(() => student.applyForPlacement({
    opportunityId:opportunity.opportunityId, studentMembershipId:"MEM-STUDENT"
  }), /already applied/);
  admin.updatePlacementApplication(application.applicationId,"shortlisted","Initial review passed");
  assert.equal(admin.getState().placementApplications[0].status, "shortlisted");

  const mentor = admin.assignMentor({
    studentMembershipId:"MEM-STUDENT", mentorMembershipId:"MEM-TEACHER", focus:"Career planning"
  });
  assert.throws(() => admin.assignMentor({
    studentMembershipId:"MEM-STUDENT", mentorMembershipId:"MEM-TEACHER2"
  }), /already has an active mentor/);
  const checkin = teacher.addMentoringCheckin({
    relationshipId:mentor.relationshipId, date:"2026-12-10", summary:"Discussed goals", nextAction:"Prepare CV"
  });
  assert.equal(checkin.nextAction, "Prepare CV");
  assert.throws(() => otherTeacher.addMentoringCheckin({
    relationshipId:mentor.relationshipId, date:"2026-12-10", summary:"Unauthorised check-in"
  }), /assigned mentor/);

  const criterion = admin.addAccreditationCriterion({
    code:"Q1", title:"Academic planning", framework:"Institutional Quality"
  });
  const evidence = teacher.addAccreditationEvidence({
    criterionId:criterion.criterionId, title:"Academic calendar", reference:"docs/calendar.pdf"
  });
  assert.equal(evidence.criterionId, criterion.criterionId);
  assert.throws(() => admin.addAccreditationCriterion({code:"Q1",title:"Duplicate"}), /already exists/);
  assert.throws(() => teacher.addAccreditationCriterion({code:"Q2",title:"Not permitted"}), /not available/);

  const alumnus = admin.addAlumnus({name:"Former Student",passingYear:2020,programme:"Science"});
  assert.equal(alumnus.passingYear, 2020);
  const item = admin.addLibraryItem({title:"Reference Book",copies:1,category:"Reference"});
  assert.throws(() => unresolvedStudent.issueLibraryItem({
    itemId:item.itemId, borrowerMembershipId:"MEM-STUDENT", dueDate:"2026-12-20"
  }), /membership could not be resolved/);
  const loan = student.issueLibraryItem({
    itemId:item.itemId, borrowerMembershipId:"MEM-STUDENT", dueDate:"2026-12-20"
  });
  assert.equal(loan.status, "issued");
  assert.throws(() => student.issueLibraryItem({
    itemId:item.itemId, borrowerMembershipId:"MEM-STUDENT", dueDate:"2026-12-21"
  }), /No copies/);
  admin.returnLibraryItem(loan.loanId);
  assert.equal(admin.getState().libraryLoans[0].status, "returned");

  const announcement = admin.createAnnouncement({
    title:"Exam notice", message:"The exam timetable is available.", audience:"students"
  });
  admin.createAnnouncement({title:"Staff meeting",message:"Staff meeting at 3 PM.",audience:"staff"});
  assert.equal(student.listAnnouncements()[0].communicationId, announcement.communicationId);
  assert.equal(student.listAnnouncements().some(row => row.title === "Staff meeting"), false);
  assert.equal(student.listAnnouncements().some(row => row.audience === "staff"), false);
  assert.throws(() => student.markAnnouncementRead(announcement.communicationId, "MEM-TEACHER"), /own membership/);
  const read = student.markAnnouncementRead(announcement.communicationId, "MEM-STUDENT");
  assert.equal(read.membershipId, "MEM-STUDENT");
  assert.equal(student.markAnnouncementRead(announcement.communicationId, "MEM-STUDENT").readId, read.readId);

  const isolated = createInstitutionExpansionService({
    ...base, institutionId:"INST-B", actor:{role:"admin"}, tenantData:{classes:[],enrolments:[],assignments:[]}
  });
  assert.equal(isolated.getState().attendance.length, 0, "different institution IDs use isolated store records");
  assert.equal(isolated.getState().assessments.length, 0);
  isolated.createAnnouncement({title:"Tenant B notice",message:"Isolated tenant record."});
  assert.ok(admin.getState().audit.length >= 10, "writes are recorded in the local audit trail");
  const storedKeys = [...storage.values.keys()];
  assert.ok(storedKeys.includes("institution-expansion:INST-A"));
  assert.ok(storedKeys.includes("institution-expansion:INST-B"));

  console.log("Institution expansion service tests passed.");
}
run().catch(error => { console.error(error); process.exitCode = 1; });
