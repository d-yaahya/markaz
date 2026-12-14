# Contributing

Thank you for helping. Contributions are welcome in English or Arabic.

## Setup

```sh
git clone https://github.com/d-yaahya/markaz.git
cd markaz
npm install
npm run check
```

Node.js 22.18 or later is required.

## Workflow

1. Open an issue first for anything larger than a small fix, so the approach can be agreed before you write code.
2. Create a branch from `main`: `feat/tokens-motion`, `fix/ui-dialog-focus`.
3. Follow [AGENTS.md](AGENTS.md) and the [conventions](docs/conventions/). They apply to people as well as agents.
4. Add tests, update `registry/centralizations.json` if an item's status changed, and add a changeset if a package's behavior changed.
5. Run `npm run check`. CI runs the same command.
6. Open a pull request using the template.

## Decisions

Significant technical choices are recorded as Architecture Decision Records in [docs/adr/](docs/adr/). Copy `0000-template.md`, take the next number, and include it in your pull request.

## Conduct

By taking part you agree to the [Code of Conduct](CODE_OF_CONDUCT.md).
