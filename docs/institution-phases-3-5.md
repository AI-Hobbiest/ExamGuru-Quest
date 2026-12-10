# Udbhava Campus expansion — Phases 3–5

This document records the functional scope delivered by the Phase 3–5 feature branch. It is separate from the earlier Udbhava Signature visual redesign.

## Phase 3 · Academic Evaluation

- **Attendance:** daily class/cohort register with Present, Absent, Late and Excused statuses. Saving the same class/date updates the existing student's register entry rather than duplicating it.
- **Offline assessments:** a Campus assessment is created from an existing frozen question-paper snapshot saved by Udbhava Studio. The institution selects the Campus class and subject explicitly; Studio subject identifiers are not assumed to match institution subject identifiers.
- **Evaluation and Learn results:** staff record student marks and feedback against the paper's maximum marks. An authorised Institution Admin or Principal publishes the result set. Published results appear in the student's Learn results page.
- The Studio question bank and source paper are not rewritten. The selected paper snapshot is copied into the Campus assessment as the immutable examination version.

## Phase 4 · Career Development

- **Placement:** institution staff publish opportunities with organisation, role, eligibility and deadline. Students submit one application per opportunity. Staff can move applications through Submitted, Shortlisted, Interview, Offered, Placed, Rejected or Withdrawn.
- **Mentoring:** authorised staff assign a teacher to a student. The assigned teacher records dated check-ins, discussion notes and next actions. Students can read their own mentoring record in the Career Development workspace.

## Phase 5 · Institutional Excellence

- **Accreditation:** institution leaders define criteria/framework references; teaching and academic staff attach evidence references and notes.
- **Alumni:** institution leaders maintain basic alumni directory entries and engagement references.
- **Library:** institution leaders maintain catalogue items and copy counts. Institution staff issue and return loans; students can browse the catalogue and create a loan against their own institution membership.
- **Communication:** authorised staff publish announcements to the institution, staff or student audience. Students and staff see announcements addressed to their audience and can mark them as read. Parent-targeted delivery is not exposed in this first workspace release. This is an in-app local notice, not email/SMS/push delivery.

## Shared-engine and preservation rules

- One provider-neutral service, `js/institution-expansion-service.js`, stores all Phase 3–5 records under the active institution ID using the existing `C10Storage` versioned local-store adapter.
- The service reads the active institution's existing classes, subjects, enrolments, staff assignments and IAM memberships. New records use membership IDs and institution-scoped store keys, not institution names, user emails or institution-specific constants.
- The app uses the existing Learn, Campus, Studio and Admin workspaces. No sixth top-level module is introduced.
- Existing question banks, curriculum packages, student learning records, account credentials, authentication data and historical assessments are not migrated or rewritten.
- No new backend, database, Cloudflare service, hosting provider, third-party service or sync adapter is added.

## Current release boundary

This implementation is local-first, like the current institution operations layer. These new records are saved in the current browser profile and are not synchronised across devices or users. The role checks in the browser support the existing preview workflow; they are not server-authoritative security controls. Do not use this local release for confidential placement, student or institutional records until a server-authoritative persistence and access-control layer is separately approved and implemented.

Communication announcements are visible only inside Udbhava's local workspace. Document references in accreditation evidence are references only; files are not uploaded by this feature. Library issue/return is an inventory ledger, not a barcode scanner or external library system integration.

## Regression coverage

`tests/institution-expansion-service.test.js` covers tenant separation, daily attendance updates, Studio-paper snapshot linkage, result publication, student visibility, placement applications, mentor scoping, accreditation evidence, alumni, library circulation and communication read tracking. The Pages workflow also syntax-checks the new service/controller and verifies the new pages/assets are assembled.
