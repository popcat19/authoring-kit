# authoring-kit

Purpose: Add KDL diagnostics and contextual completion to a Bun project.

The project owns its schema and validation. The kit reads editor buffers in memory.
It does not read project files, invoke builds or provide formatting.

## Run the fixtures

Use Bun 1.3.13. Run `bun install --frozen-lockfile` and `bun run check`.
The latter checks strict types and runs the tests, including a real stdio client
and [example server](test/example.ts). The example suggests modes in
`lamps.kdl`. Try `lamp mode="br` and complete it to `lamp mode="bright"`.

## Connect a project

1. Set `devDependencies.authoring-kit` to `git+https://github.com/popcat19/authoring-kit.git#<commit>`, replacing `<commit>` with a reviewed full Git SHA. Run `bun install` and commit `bun.lock`. A fresh install can require network access. Editing after install works offline.
2. Adapt [test/example.ts](test/example.ts) as `server.ts` in the project root. Keep the server outside the app entry points. Use the same `@bgotink/kdl` version (0.4.2) when sharing parsed nodes with a validator.
3. Add the following to the project's `.helix/languages.toml`. Launch Helix from the project root. Check `hx --health kdl` and open `lamps.kdl`. Existing formatter settings still apply.

~~~toml
[language-server.lamps]
command = "bun"
args = ["server.ts", "--stdio"]

[[language]]
name = "kdl"
language-servers = ["lamps"]
~~~

## Provider contract

- `authoring-kit` exports the [types](src/provider.ts). Use `accepts(uri)` to restrict the server to project files. Both callbacks run synchronously. Return validation failures as diagnostics rather than throwing.
- `authoring-kit/diagnostics` exports `diagnostics(text, diagnose, uri?)`. Syntax errors take precedence. On valid KDL, `diagnose` gets the original text and a location-aware document. Use `diagnostic(text, element, message)` on the offending name or value. An absent location anchors at the start of the file.
- `authoring-kit/source` exports `positionAt(text, offset)` and `cursorAt(text, offset)`. Offsets and zero-based positions use UTF-16. A hit contains a document and cursor. Completion can use a temporarily repaired document with empty placeholders or appended delimiters. Recovery handles missing values, ordinary unfinished quotes and up to four unclosed blocks. Unsupported contexts can return no hit.
- `cursor.parents` runs from outermost to innermost. `kind` is `node` for names, `entry` for keys or positional arguments and `value` for property values. `property` is null for positional arguments. Match the typed `prefix` without surrounding quotes. Each suggestion replaces the entire token, quotes included. Supply valid KDL in `insertText`, which defaults to `label`.
- `authoring-kit/stdio` exports `serve(provider)`. Start with `bun server.ts --stdio`. Reserve stdout for LSP. Opening and changing a buffer publishes diagnostics. Closing clears them. Completion edits are single-line.
