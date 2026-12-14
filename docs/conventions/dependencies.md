# Dependencies

1. **Prefer the platform.** Use what Node.js and the browser already provide (`fetch`, `Intl`, `crypto.randomUUID`, `<dialog>`) before adding a package.
2. **Runtime dependencies are rare.** Each one needs to:
   - be actively maintained,
   - have a permissive license (MIT, Apache-2.0, BSD or ISC),
   - be widely used, and
   - sit behind a markaz wrapper (ADR-0006).
     The pull request says why it is needed.
3. **Dev dependencies are freer.** They don't ship to apps, but they still need a clear purpose.
4. **Use semver ranges with a lockfile.** `package-lock.json` is committed. Dependabot proposes weekly updates, and CI must pass before merging.
5. **Audit.** `npm audit` runs in CI. A high-severity advisory blocks a release.
