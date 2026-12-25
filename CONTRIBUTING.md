# Contributing · Como contribuir

Issues and pull requests are welcome in English or Portuguese. *Escreva em português ou inglês, como preferir.*

## Run it

```bash
npm test          # no install step: the project has no dependencies
npm run demo      # http://127.0.0.1:4817
```

## Ground rules

- **No dependencies, no build step, Node 18+.** A newer Node API needs a working fallback and a note in `docs/ARCHITECTURE.md`.
- **Never commit real logs.** Fixtures in `tests/fixtures/` are invented: only field names and event order follow the real format. No real title, path, id, email or prompt, not even in an issue or screenshot. Use `--demo` or `--private` for images.
- **Logs are read-only and the server stays on `127.0.0.1`.**
- **Do not guess a status.** If the log does not prove it, document the limit instead.
- **Two languages.** Interface text goes through `t('texto em português')`, with the English version in `public/i18n.js`. A test fails if one is missing.
- **Original art only.** Use your own models or CC0 ones with a source link. Nothing from an existing franchise: no characters, names, symbols, techniques or uniforms.
- **Borrowed code** needs a compatible license, its notice kept and a credit in both READMEs.

## Add an agent

1. Look at the real log format on your own machine and list which statuses it can prove.
2. Write `src/parsers/<agent>.js` (log rows to common model) and `src/watchers/<agent>.js` (where the files are).
3. Add the source in `src/watchers/index.js` and the agent's name in `src/public-view.js` and `public/app.js`.
4. Add one invented fixture per status and test each one.
5. Add its log to `tests/privado.test.js`, so `--private` is proven for it too.

## Add a scene

See [docs/SCENE-PACKS.md](docs/SCENE-PACKS.md).
