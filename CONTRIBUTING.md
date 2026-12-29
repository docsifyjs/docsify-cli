# Contributing to the development of `docsify-cli`

- Fork the repository on Github.
- Clone the repository locally.
- Make your changes to the code.
- Run `npm install` and `npm run build`.
- Run `npm link` which creates a symlink and thereby `docsify` can be accessed globally.
- After each edit, rerun `npm run build` so the new executable would be globally available.
- We use [commitlint conventional naming rules](https://www.npmjs.com/package/@commitlint/config-conventional#rules) for our commits, make sure that you follow them.
- Push to Github and open a pull request.

## Publishing docsify-cli

### One-time setup

1. Allow the workflow's `GITHUB_TOKEN` to push commits to `master` and create `v*` tags. Check the repository's branch and tag rules.
2. In the npm settings for **docsify-cli**, add a [GitHub Actions trusted publisher](https://docs.npmjs.com/trusted-publishers/). Set the owner to `docsifyjs`, the repository to `docsify-cli` and the workflow filename to `release.yml`. Leave the environment blank and allow direct publishing with `npm publish`. No npm token is needed.

### Run a release

Open **Actions → Release docsify-cli → Run workflow** and select `master`. Enter both versions without a `v` prefix.

| Input | Example | Requirement |
| --- | --- | --- |
| `version` | `5.0.1` | A newer docsify-cli version with no existing Git tag or npm release |
| `docsify_version` | `5.1.0` | A published docsify version at or above the current dependency minimum |

The workflow saves `docsify` with a caret range and locks the requested version. For CDN assets, `docsify init` uses the dependency's major version for stable releases and the full version for prereleases. The `--rc` flag still selects `docsify@rc`.

The release script builds the CLI, updates snapshots and generates the changelog. After lint and tests pass, the workflow pushes the release commit and tag together using the triggering user's GitHub name and noreply address. A separate job publishes the tested tarball via OIDC.

The CLI version determines the npm tag. Stable releases use `latest`, `-rc.1` uses `rc`, `-beta.1` uses `beta` and other prereleases use `next`.

If publishing fails after the push, check npm for the version first. If it is missing, fix the cause and choose **Re-run failed jobs** on the same run to reuse the original tarball.
