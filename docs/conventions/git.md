# Git and versioning

- **Branches.** `main` is always releasable. Work happens on short-lived branches named `type/scope-topic`, for example `feat/tokens-motion`.
- **Commits** follow [Conventional Commits](https://www.conventionalcommits.org/):

  ```
  feat(tokens): add motion duration and easing tokens
  fix(ui): restore focus to the trigger when a dialog closes
  docs(adr): record the choice of chart library
  ```

  Types: `feat`, `fix`, `docs`, `refactor`, `test`, `chore`, `ci`, `perf`, `build`. Scope is the package or area.

- **Versioning.** Packages follow [semver](https://semver.org/), managed by [Changesets](https://github.com/changesets/changesets). Each package has its own CHANGELOG. Before 1.0, minor versions may contain breaking changes, and they are called out in the changeset.
- **Pull requests** are focused, pass `npm run check`, and are squash-merged.
