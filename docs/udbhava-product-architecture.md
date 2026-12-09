# Udbhava Product Architecture

> Adopted product brand: **Udbhava**. The existing product naming and visual system use Udbhava. Trademark and domain checks are separate business/legal tasks. This document defines product architecture and navigation; it does not alter learning content.

## Product model

Udbhava is one integrated education platform with five product modules and a shared platform foundation. The modules are functional boundaries and navigation workspaces, not separate applications or repositories.

| Module | Purpose | Primary users | Existing entry points / capabilities |
|---|---|---|---|
| **Udbhava Learn** | Student and family learning experience | Students, parents / guardians | `dashboard.html`, `practice.html`, `study.html`, `learning.html`, `exam-practice.html`, `pyq-library.html`, `clat.html`, `clat-dashboard.html`, `assigned-test.html`, `assigned-paper.html`, `profile.html`, `parent.html`, student/parent guides |
| **Udbhava Campus** | Institution and academic operations | Institution Admin, HOD, teachers, Institution Viewer | `institution-operations.html`, `institution-branches.html`, `institution-academics.html`, `institution-departments.html`, `institution-assignments.html`, `institution-enrolments.html`, `institution-content.html`, `institution-learning.html`, `institution-competitive-exams.html`, `teacher-workspace.html`, `institution-academic-operations.html`; institution-scoped access to `user-management.html` |
| **Udbhava AI** | Shared intelligent learning and operational assistant | Authenticated users, subject to role and learning scope | Existing contextual assistant in `js/knowledge-assistant.js` and `js/knowledge-assistant-model.js`; launched from the shared shell and embedded as a cross-module capability |
| **Udbhava Studio** | Academic authoring, curriculum and assessment production | Platform Admin and authorised content managers | Admin workspace content areas: question banks, curriculum catalogue, CBSE question review, Study Library / knowledge base, Exam Paper Studio; `competitive-exams-admin.html` |
| **Udbhava Admin** | Platform-wide governance and administration | Platform Admin | Admin overview, account and role administration, access governance, platform reporting, institution operations oversight, entitlements, demo management and release operations |

## Shared platform foundation

The modules use the existing shared application foundation:

- Existing sign-in and authentication flows.
- Existing role-based route and navigation filtering.
- Existing account records, role assignments and institution membership context.
- Existing data files and browser-local stores.
- Shared responsive navigation, theme controls and contextual AI assistant.
- Existing GitHub Pages deployment model.

The module selector is navigation only. It does not grant a role, institution membership, entitlement or data access. Every destination continues to rely on the existing role and scope checks.

## Module navigation rules

The shared shell presents only workspaces appropriate to the authenticated account:

| Current account role | Available module workspaces |
|---|---|
| Student | Learn, AI |
| Parent / Guardian | Learn, AI |
| Institution role (Institution Admin, HOD, Teacher, Institution Viewer) | Campus, AI |
| Platform Admin | Admin, Campus, Studio, AI |

The current demo/role-preview selector remains separate. It is a local preview facility and must not be presented as a secure identity switch or as proof of institutional authorisation.

Within Platform Admin navigation:
- Institution pages are grouped under Campus.
- Question banks, curriculum, knowledge resources, content review and paper authoring are grouped under Studio.
- Platform overview, account/role governance, global reports, entitlements, demo controls and release controls are grouped under Admin.

Within institution roles, institution administration, academic structure, teaching and enrolment functions remain under Campus. Student and parent learning flows remain under Learn.

## AI placement

Udbhava AI is a dedicated module entry for the existing assistant, but the assistant remains a cross-module capability. It may also be surfaced contextually inside Learn, Campus and Studio. Its answers and actions must continue to respect the current account role and assigned learning/institution scope.

## Product boundaries

- **Learn consumes** published learning resources and assessments; it does not own global content authoring.
- **Campus manages** institution-scoped people, academic structures and assignments; it does not own global platform governance.
- **AI assists** users in the context of their existing permissions; it does not bypass permissions or independently change data access.
- **Studio creates and curates** curriculum resources, question banks and assessments; publishing remains subject to existing controls.
- **Admin governs** platform-wide users, roles, institutions, configuration and operations.

## Explicit non-goals for this restructuring

- No question-bank, study-library, curriculum or learning-content audit, rewrite, regeneration or deletion.
- No changes to student or parent accounts, passwords, authentication records, memberships or role assignments.
- No changes to assessment history, progress records, learning data, entitlement data or institution records.
- No new backend, database, hosting service or identity provider.
- No repository split into five applications.
- The current `assets/examguru-saraswati.svg` is the approved artwork for the present release. It is a symbolic Saraswathi-inspired emblem (lotus, open book and Veena string), not a figurative portrait of the Goddess. Retain it unchanged; no replacement or additional figurative artwork is required for this branding release.
- No claim that browser-local state or client-side role checks provide server-enforced tenant isolation.

## Implementation and validation scope

This restructuring is limited to:
1. A common five-module product map and page-to-module ownership.
2. Shared-shell module selection and role-aware module navigation.
3. Consistent Udbhava product naming in the shared shell and sign-in experience.
4. Shared visual tokens for the brand palette and module selector.
5. Static checks of navigation classification and regression tests for existing authentication and routes.

The canonical source remains `AI-Hobbiest/ExamGuru-Quest-Site`. The existing public GitHub Pages repository remains `AI-Hobbiest/ExamGuru-Quest`. The repositories and deployment model are not redesigned by this document.
