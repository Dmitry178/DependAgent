# CLI Specification

## Commands

### `dependagent check [path]`

Checks supported manifests without changing files. Omitting the command is an alias for `check`.

Options:

- `--json`: emit machine-readable JSON
- `--depth <number>`: maximum discovery depth; default `5`
- `--ignore <glob>`: add an ignored path pattern; repeatable

### `dependagent update [packages...]`

Updates minor dependencies by default.

Options:

- `--major`: allow major updates
- `--path <dir>`: limit manifests to a directory
- `--manifest <file>`: limit the operation to a manifest
- `--dry-run`: show planned changes without writing
- `--no-sync`: skip lockfile synchronization

### `dependagent mcp`

Starts the MCP server over stdio. Protocol messages are read from stdin and written to stdout. Logs must not corrupt stdout.

## Output

Human output is grouped by relative manifest path and then by `Minor updates`, `Major updates`, and `Pinned updates skipped`. JSON output contains equivalent structured groups and warnings.

## Exit codes

- `0`: completed successfully
- `1`: invalid arguments or an operation-level failure
- `2`: no supported manifests found
- `3`: updates are available during `check`

Lockfile failures do not change a successful update into an uncaught exception; they are reported as warnings. The final exit policy for a warning-only update is `0`.

## Safety

Pinned requirements are skipped. `--major` is mandatory for major updates. `--dry-run` must not write manifests or lockfiles.
