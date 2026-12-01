# Encrypted private content delivery

The Worker reads encrypted content from the private staging repository, checks the signed-in student's class and active content subscription in D1, decrypts the selected object inside the Worker, and returns only the authorized object. Production Pages must not contain Q-bank or PYQ source files.

## Worker configuration

Set these non-secret variables in wrangler.toml:
- CONTENT_SOURCE_REPO = "AI-Hobbiest/ExamGuru-Quest-Site"
- CONTENT_SOURCE_REF = "main"
- CONTENT_MANIFEST_PATH = "content/manifest.json"

Set these Worker secrets:
- CONTENT_SOURCE_TOKEN: fine-grained GitHub token restricted to the staging repository with Contents: Read-only.
- CONTENT_MASTER_KEY: base64 encoding of 32 cryptographically random bytes.

Generate a key locally with openssl rand -base64 32. Store it in a secure secret manager. Never commit it or paste it into source files.

## Encrypting content

Use scripts/encrypt_examguru_content.mjs for each source JSON/PDF. Store ciphertext under content/encrypted/ in staging. Collect each printed entry into content/manifest.json. The manifest contains metadata only, not questions or PDF contents.

Each object uses AES-256-GCM with a per-class/per-subject key derived from the master key using HKDF-SHA-256. The object ID, class, subject and kind are authenticated as additional data. The Worker verifies the ciphertext SHA-256 digest before decryption.

Manifest shape:
\`\`\`json
{"schemaVersion":1,"contents":[{"id":"class6-science-bank","classId":"6","subjectId":"science","kind":"question-bank","title":"Class 6 Science Question Bank","path":"content/encrypted/class-6/science.json.enc","iv":"base64url-encoded-12-byte-iv","sha256":"64-character-hex-digest","contentType":"application/json"}]}
\`\`\`

## API

- GET /api/content/manifest returns only items the authenticated student is entitled to see.
- GET /api/content/{id} returns decrypted JSON/PDF only after checking the student's current profile class and an active matching subscription.
- GET /api/admin/content-subscriptions lists subscriptions (Platform Admin).
- POST /api/admin/content-subscriptions grants a class-wide or subject-specific subscription. Body: {"studentId":"C10-...","classId":"6","subjectId":"science"}. Omit subjectId for all subjects in that class.
- DELETE /api/admin/content-subscriptions/{subscriptionId} revokes a subscription.

The browser never receives the GitHub token or encryption key. As with any browser-delivered content, an authorized learner can save or capture content after it is decrypted and displayed.

## Rollout order

1. Apply migration 0007_secure_content_entitlements.sql after the existing D1 migrations.
2. Set Worker secrets and variables.
3. Encrypt source Q-bank/PYQ files in staging and create content/manifest.json.
4. Make staging private and grant the Worker token read-only access.
5. Deploy the Worker and configure js/api-config.js.
6. Grant test subscriptions and verify allowed/denied requests before switching production content loaders.

Do not remove existing production data or switch live content loaders until the staging inventory is reconciled and the secure endpoints pass class/subscription regression tests.
