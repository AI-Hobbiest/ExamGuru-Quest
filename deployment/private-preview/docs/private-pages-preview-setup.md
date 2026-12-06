# Private Udbhava test site

This deployment is deliberately gated. It publishes only from an organisation-owned repository after GitHub confirms the Pages site is already private. It must not be used from the personal-account repository or with public Pages visibility.

## Why an organisation is required

GitHub Pages can be enabled for private repositories on eligible paid plans, but restricting a published Pages site to repository readers requires GitHub Enterprise Cloud and an organisation-owned project repository. A private Pages site is available only to people who have read access to that repository.

Official guidance:
- [Privately published GitHub Pages sites](https://docs.github.com/en/enterprise-cloud/pages/getting-started-with-github-pages/about-privately-published-github-pages-sites)
- [Setting up a GitHub Enterprise Cloud trial](https://docs.github.com/en/enterprise-cloud/admin/overview/setting-up-a-trial-of-github-enterprise-cloud)
- [Transferring a repository](https://docs.github.com/en/repositories/creating-and-managing-repositories/transferring-a-repository)

## One-time account setup

1. Start a GitHub Enterprise Cloud trial using the existing personal GitHub account. Choose the enterprise option that uses personal GitHub.com accounts, not Enterprise Managed Users.
2. Create an organisation inside that enterprise account. Keep the organisation membership limited to approved testers.
3. Transfer `AI-Hobbiest/ExamGuru-Quest-Site` into that organisation. Keep the repository private.
4. In the transferred repository, open **Settings → Pages**. Configure the publishing source as **GitHub Actions** and set **GitHub Pages visibility** to **Private**. Do not continue while it says Public.
5. Under **Settings → Secrets and variables → Actions → Variables**, add:
   - Name: `UDHBAVA_PRIVATE_PAGES_READY`
   - Value: `true`
6. Give only approved testers read access to the private repository. Private Pages access follows repository read access.
7. Open **Actions → Publish private Udbhava preview → Run workflow**.

The workflow checks the repository owner and reads the GitHub Pages `.public` flag before assembling or deploying anything. It fails closed if Pages is absent, public, or the readiness variable is missing. Once deployed, the exact private Pages URL appears under **Settings → Pages** and in the successful workflow run.

## Keep the staging feed connected

The content pipeline in `AI-Hobbiest/ExamGuru-Quest` now supports a repository variable named `UDHBAVA_STAGING_REPOSITORY`. After transferring the target repository, set this variable in the **source** repository to `<organisation-name>/ExamGuru-Quest-Site`. Until that variable is set, the workflow safely retains the existing `AI-Hobbiest/ExamGuru-Quest-Site` destination. Ensure the source repository's `DEPLOY_TOKEN` secret has write access to the transferred organisation repository (for a fine-grained token, grant repository Contents read/write). Do not make the destination public to work around a token-permission issue.

## Safety boundary

- No Cloudflare, Netlify, Vercel, or external hosting is used.
- This workflow does not change repository visibility.
- This workflow refuses to deploy while the repository is owned by the personal account.
- This workflow refuses to deploy unless the existing GitHub Pages configuration is confirmed private.
- Only files under the application root (`*.html`, `assets/`, `css/`, `data/`, `js/`) and `.nojekyll` are published.
- The preview retains the private repository's current test content and account files. Access is gated by GitHub's private Pages access control and repository permissions.
