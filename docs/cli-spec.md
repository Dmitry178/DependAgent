# CLI Specification

## Commands

### `dependagent check [path]`

Checks supported manifests without changing files. Omitting the command is an alias for `check`.
When path is omitted, the command scans the current working directory.

Options:

- `--json`: emit machine-readable JSON
- `--all`: include manifests without available updates
- `--depth <number>`: maximum discovery depth; default `5`
- `--ignore <glob>`: add an ignored path pattern; repeatable
- `--no-cache`: ignore the manifest discovery cache and refresh it

Discovery always skips node_modules, .git, .venv, venv, env, **pycache**, target, vendor, dist, build, .next, .turbo, and .cache. The root .gitignore is also applied.

### `dependagent update [packages...]`

Updates minor dependencies by default.

Options:

- `--major`: allow major updates
- `--major-strategy <next|latest>`: choose the next major line or the latest version when multiple major versions are available
- `--path <dir>`: limit manifests to a directory
- `--manifest <file>`: limit the operation to a manifest
- `--dry-run`: show planned changes without writing
- `--no-sync`: skip lockfile synchronization
- `--depth <number>`: maximum discovery depth; default `5`
- `--ignore <glob>`: add an ignored path pattern; repeatable
- `--no-cache`: ignore the manifest discovery cache and refresh it

Package arguments restrict the update to named packages. The path option restricts discovery to a service directory and the manifest option restricts the operation to one manifest. Without `--major`, major updates are reported but not changed.

### `dependagent mcp`

Starts the MCP server over stdio. Protocol messages are read from stdin and written to stdout. Logs must not corrupt stdout.

## Output

Human output lists manifests with available updates, grouped by relative
manifest path. The `check` command supports `--all` when a complete manifest
inventory is needed:

```text
Dependency manifests:
- apps/web/package.json
  - typescript: 6.0.3 -> 7.0.2 [major]
- services/api/go.mod
  - golang.org/x/crypto: v0.38.0 -> v0.39.4 [major, stepped]
- apps/desktop/Cargo.toml
  - no updates found
```

JSON output contains equivalent structured groups, the number of discovered manifests, and warnings. Registry warnings include the ecosystem, package, request URL, HTTP status when available, and the underlying network or response error.

Minor output uses the form `package-name: current-range -> latest-version`. Pinned items include the text `[pinned - skipped]`.

## Exit codes

- `0`: completed successfully
- `1`: invalid arguments or an operation-level failure
- `2`: no supported manifests found
- `3`: updates are available during `check`

Lockfile failures do not change a successful update into an uncaught exception; they are reported as warnings. The final exit policy for a warning-only update is `0`.

## Safety

Pinned requirements are skipped. `--major` is mandatory for major updates. `--dry-run` must not write manifests or lockfiles.
