# Phase 2 — Academic Operations

Status: implementation slice for review. Phase 1 Student Profile + Faculty Master remains the source of faculty and student records.

## Agreed roadmap

- **Phase 1 · Foundation:** Student Profile + Faculty Master.
- **Phase 2 · Academic Operations:** Timetable + Workload + Leave/Substitution.
- **Phase 3 · Academic Evaluation:** Offline Assessments + Attendance.
- **Phase 4 · Career Development:** Placement + Student Mentoring.
- **Phase 5 · Institutional Excellence:** Accreditation + Alumni + Library + Communication.

Phase 2 deliberately builds the timetable, workload and leave/substitution workflows together because they share faculty assignments and availability. Attendance and offline assessments remain Phase 3.

## Page and access

The workspace is split into three dedicated pages: `institution-timetable.html`, `institution-workload.html` and `institution-leave.html`. `institution-academic-operations.html` is a navigation hub only.

- Platform Admin and Institution Admin manage timetable sessions, institution structure, workload limits/norms, leave rules, leave decisions and substitutions.
- Principal has institution-wide read access to timetable, workload and norms, and approves the configured Principal leave stages; Principal cannot edit the institution timetable structure or grant roles.
- Teachers and HODs view their own timetable and substitute sessions and submit leave requests for their own Teacher membership.
- Institution Viewers receive read-only access to the institution-wide timetable and workload/norms snapshot.
- Students and Parents have no access to this workspace.

HOD remains an appointment overlay on a Teacher membership. It is not a new global role.

## Timetable

A timetable entry is a recurring weekly session that references an existing institution Teacher membership, class/cohort, subject and teaching assignment. It can optionally include a room and effective date range.

Validation prevents:
- scheduling a non-teacher or a teacher from another institution;
- scheduling a class/subject pair that the teacher has not been assigned to teach;
- selecting a subject outside the class/cohort's configured subject set;
- invalid weekday/time ranges;
- overlapping sessions for the same teacher, class/cohort or room during overlapping effective dates.

Deactivation is used instead of deleting a timetable row so existing references remain stable.

## Workload

Workload is currently measured as **scheduled teaching periods per week**. A combined two-period lab contributes two periods. It is not yet a duration/credit-hour calculation. An Institution Admin sets an optional weekly period capacity for each Teacher membership. The workspace compares currently effective scheduled periods against that capacity and reports Within limit, Over limit or Limit not set.

Substitution sessions are tracked separately and are not added to the recurring weekly slot count in this initial slice.

## Leave and substitution

A Teacher/HOD can submit a leave request for a date range, category and short reason. Each leave category has configurable short/long duration approval chains; the default casual/sick policy is HOD for one day and HOD → Principal for longer requests, while annual leave defaults to HOD → Principal. Overlapping pending/approved requests for the same faculty member are blocked. Each approval step is handled by the configured HOD, Principal or Institution Admin override. A request is approved only after every required stage is completed; approval does not change the staff master employment status.

For approved leave, the substitution planner derives the recurring timetable sessions that fall on the leave dates. A substitute must:
- be another active Teacher membership in the same institution;
- already have an active assignment for the affected class and subject;
- have no overlapping recurring timetable session on that date/time;
- have no other substitution assigned at the same date/time.

A session can have only one active substitution. Substitutions can be cancelled without deleting their history.

## Storage and security boundary

The timetable uses a class-wise or faculty-wise day-period matrix. Institution Admin configures working days, period times, breaks, combined lab spans and exam/event blocks. Subject colours are consistent across matrix views. Workload/norm reports show configured theory/lab periods against actual currently effective weekly delivery.

Principal is a first-class institution membership role in the local IAM, role experience matrix, membership contract and Worker invitation contract. The additive D1 migration `0007_principal_institution_role.sql` expands the membership role constraint while preserving existing membership IDs. A Principal can receive explicit all-branch scope; Institution Admin may grant it only to the Principal in their own institution.

The current implementation follows the existing local-first Udbhava Campus architecture. New records are stored with the other institution academic records in the existing browser-local institution data store. No new database, cloud service, login system, API provider or paid service is introduced.

This is a controlled prototype workflow, not production-grade multi-user collaboration:
- data is limited to the browser/device where it was created and is not synchronised to other devices;
- browser-local data can be cleared or modified by the device user;
- client-side route and role checks are UX boundaries, not server-enforced authorisation;
- do not use this release as the sole control for legally binding staff leave or high-stakes class coverage.

Server-authoritative multi-user use requires the separately approved authenticated Worker/API and persistent database activation. No D1 migration, Worker deployment or cloud cutover is part of Phase 2.

## Regression coverage

`tests/academic-operations.test.js` covers timetable creation and conflict checks, teaching-assignment validation, workload limits, leave submission/approval, overlapping leave prevention, substitution eligibility and faculty-versus-admin action permissions. Existing route/navigation and Pages workflow tests continue to run.
