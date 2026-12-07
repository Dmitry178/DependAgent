# DepAgent

DepAgent is a local CLI and MCP server for checking and updating
dependencies in polyglot repositories. It runs on the user's machine: there
is no hosted service, web interface, or database.

Supported manifests:

| Manifest         | Ecosystem | Registry        |
| ---------------- | --------- | --------------- |
| `package.json`   | npm       | npm Registry    |
| `pyproject.toml` | Python    | PyPI            |
| `go.mod`         | Go        | Go module proxy |
| `Cargo.toml`     | Rust      | crates.io       |

## Requirements

- Node.js 22.12.0 or newer
- Network access to the relevant registry for checks and updates
- The native package manager is optional for checks, but required when
  lockfile synchronization is enabled during an update

## Quick start

Run DepAgent from a published package:

```bash
npx depagent check
npx depagent update
```

The commands use the current directory by default. A path can be supplied:

```bash
depagent check ./my-project
depagent check ./my-project --json
depagent update --path services/api
```

`check` only reads files. `update` changes non-pinned dependencies within
their current major version and synchronizes the lockfile when possible.

The CLI command is `depagent`:

```bash
depagent check
```

Preview changes without writing:

```bash
npx depagent update --dry-run
```

Update selected packages or one manifest:

```bash
npx depagent update typescript zod
npx depagent update --manifest apps/web/package.json
npx depagent update --strategy current-major typescript
npx depagent update --major --strategy target-major --target-major 6 typescript
```

### Verify major updates and rollback

Major updates can be applied one at a time with an explicit verification
command:

```bash
depagent update --major \
  --major-strategy next \
  --test-cmd "npm test" \
  --rollback
```

After each individual major update, DepAgent runs the test command from the
project root. The sequence stops at the first failed verification.

`--test-cmd` explicitly opts in to running a local command. `--rollback`
explicitly opts in to restoring files when verification fails. Snapshots are
stored in `.depagent/snapshots/<date-time>/` and preserve manifest and
lockfile paths, including same-named files in monorepositories. Failed
snapshots are retained for diagnosis; successful snapshots are removed.

## CLI

Running `depagent` without arguments shows the version and available
commands.

Initialize the project before using the CLI check/update workflow:

```bash
depagent init
```

Use `--force` to repair an existing configuration without overwriting its
values. It validates the TOML and appends the current commented examples only
when they are missing:

```bash
depagent init --force
```

Refresh the saved dependency manifest index after adding or removing project
files:

```bash
depagent index
```

Project settings are stored in `.depagent/config.toml`. The generated
`.depagent/.gitignore` ignores the entire directory by default.

### Check for updates

```text
depagent check [path]
```

Useful options:

```text
--json                 Print structured JSON
--all                  Include manifests without available updates
--depth <number>       Maximum discovery depth (default: 5)
--ignore <glob>        Ignore a path; can be repeated
--no-cache             Refresh manifest discovery
--cooldown <days>      Exclude versions published within this many days
```

`check` reads manifest paths from `.depagent/index.json`. Use `check --all` to
include indexed manifests without available updates.
The exit code is `3` when updates are available, `2` when no supported
manifests are found, and `0` when the check completes without updates.

### Example result

In a monorepository, results are grouped by the relative path of each
manifest. Regular updates, major updates, and pinned dependencies are shown
separately in the same report:

```text
Dependency manifests:
- apps/mobile/package.json
  - react: 18.3.1 -> 18.4.0
  - typescript: 5.6.3 -> 6.0.1 [major]
- services/api/pyproject.toml
  - httpx: 0.27.2 -> 0.28.1
  - pydantic: 2.8.2 -> 2.10.4
- services/worker/go.mod
  - golang.org/x/sync: v0.8.0 -> v0.10.0 [major]
- tools/desktop/Cargo.toml
  - serde: 1.0.210 -> 1.0.215 [pinned - skipped]

Completed with 1 warning(s) or error(s).
Diagnostics were recorded. Details: .depagent/logs/2026-12-05T21-15-30Z-check.log
```

The MCP tools return the same information as structured data. A response is
organized around the operation and its manifest-scoped reports:

```json
{
	"projectPath": "/path/to/project",
	"discoveredManifests": 4,
	"manifests": [
		{
			"path": "apps/mobile/package.json",
			"ecosystem": "npm",
			"minor": [
				{
					"packageName": "react",
					"currentVersion": "18.3.1",
					"latestVersion": "18.4.0"
				}
			],
			"major": [],
			"pinned": []
		}
	],
	"changes": [],
	"warnings": [],
	"logPath": ".depagent/logs/2026-12-05T21-15-30Z-check.log"
}
```

### Update dependencies

```text
depagent update [packages...]
```

Useful options:

```text
--major                       Allow major updates
--major-strategy <next|latest> Choose a strategy for multi-major updates
--path <dir>                  Limit discovery to a directory
--manifest <file>             Limit the operation to one manifest
--dry-run                     Show changes without writing
--no-sync                     Skip lockfile synchronization
--depth <number>              Maximum discovery depth
--ignore <glob>               Ignore a path; can be repeated
--no-cache                    Refresh manifest discovery
--strategy <strategy>         current-major, next, latest, or target-major
--target-major <number>       Target major line
--compatibility-policy <mode> warn or reject peer conflicts
--migration-info <mode>       none, links, or content for major updates
--test-cmd <command>          Run a verification command after each major update
--rollback                    Restore the snapshot after failed verification
--cooldown <days>              Exclude versions published within this many days
```

Warnings and errors are written to
`.depagent/logs/<date-time>-<command>.log`. The CLI keeps the normal output
concise and prints the path to the detailed diagnostics.

## Discovery and configuration

DepAgent recursively finds supported manifests, applies the root
`.gitignore`, skips common generated/vendor directories, and groups results by
relative manifest path. It also understands npm, pnpm, and Cargo workspaces.

Repository-specific settings are stored in `.depagent/config.toml` after
running `depagent init`:

```toml
# Discovery depth; default: 5
# max_depth = 5

# Additional paths to ignore during discovery
# ignore_patterns = ["examples/**", "vendor/**"]

# Restrict discovery to selected manifests
# manifests = ["apps/web/package.json", "services/api/pyproject.toml"]

# Peer dependency conflicts: warn (default) or reject updates
# compatibility_policy = "warn"

# Migration links/content for major updates; default: none
# migration_info = "none"

# Exclude releases published within this many days
# cooldown_days = 7

# Select update strategies for specific manifests or packages
# [[rules]]
# manifest_path = "apps/web/package.json"
# packages = ["typescript", "react"]
# strategy = "current-major"

# [[rules]]
# manifest_path = "package.json"
# packages = ["typescript"]
# strategy = "target-major"
# target_major = 6

# [[rules]]
# manifest_path = "services/api/pyproject.toml"
# strategy = "target-major"
# target_major = 3
```

For example, this rule keeps TypeScript on the 6.x major line in every
`package.json`:

```toml
[[rules]]
manifest_path = "**/package.json"
packages = ["typescript"]
strategy = "target-major"
target_major = 6
```

When packages need different major lines, use separate rules. The `packages`
array groups packages that share the same strategy and target:

```toml
[[rules]]
manifest_path = "**/package.json"
packages = ["typescript"]
strategy = "target-major"
target_major = 6

[[rules]]
manifest_path = "**/package.json"
packages = ["eslint", "prettier"]
strategy = "target-major"
target_major = 8
```

If several packages share the same target major, they can be listed in one
`packages` array instead of repeating the rule.

Command and tool options take precedence over repository configuration.
Cooldown applies to major, minor, and patch releases. Versions published
within the configured number of days are excluded from selection and reported
in the operation result.
Manifest paths must be relative to the project and remain inside it.

The configuration file contains only persistent project settings. One-off or
safety-sensitive options such as `--major`, `--dry-run`, `--test-cmd`,
`--rollback`, `--no-sync`, and `--no-cache` remain command-line or MCP
parameters.

The project manifest index is stored in `.depagent/index.json`. Run
`depagent index` or use MCP's `index_dependencies` tool after adding or
removing dependency files. MCP also supports `refreshIndex: true`.

## Safety model

- Pinned versions are reported but never changed automatically.
- The default update mode never crosses a major version.
- Major updates require `--major` in the CLI.
- The MCP major-update tool requires explicit `confirmMajor: true`.
- Multi-major updates require either `next` (the next available major line) or
  `latest` (directly to the latest version).
- `check` and `--dry-run` do not write manifests or lockfiles.
- Lockfile failures are returned as warnings and do not undo a successful
  manifest update.
- Peer compatibility conflicts are warnings by default; set
  `compatibility_policy = "reject"` to block conflicting mutations.
- Migration source lookup is disabled by default. Use `migration_info = "links"`
  or `"content"` only when migration details are requested.
- Verification commands are never run unless `--test-cmd` or MCP
  `testCommand` is explicitly supplied.
- Files are never restored after verification failure unless `--rollback` or
  MCP `rollback: true` is explicitly supplied.

For Go modules, different `0.x` minor lines are treated as major-risk
updates:

```text
v0.38.0 -> v0.38.5  # regular update
v0.38.0 -> v0.39.4  # major-risk update
```

## MCP

Start the MCP server over stdio:

```bash
depagent mcp
```

The server exposes:

- `check_dependencies` – inspect dependencies without changing files;
- `update_minor_dependencies` – apply non-pinned updates within the current
  major version;
- `update_major_dependencies` – preview and, after confirmation, apply major
  updates.

All MCP tools accept `migrationInfo`: `none` (default), `links`, or `content`.
Migration sources are not fetched unless this is explicitly enabled. Use
`content` only when the user asks for breaking-change or migration details.
All MCP check and update tools also accept `cooldownDays`, which excludes
recent major, minor, and patch releases.

The `update_major_dependencies` tool also accepts `testCommand` and
`rollback`. `testCommand` runs after each major update; `rollback: true`
restores the project-local snapshot if verification fails. Operation warnings
and errors are available through the structured `logPath` result field.

The simplest client configuration is:

```json
{
	"mcpServers": {
		"depagent": {
			"command": "npx",
			"args": ["-y", "depagent", "mcp"]
		}
	}
}
```

For a local checkout, build the project and replace the command with
`node /absolute/path/to/depagent/dist/index.js`, keeping `mcp` as the
argument. Other MCP clients use the same command and argument fields in their
configuration.

## Development

```bash
npm ci
npm run typecheck
npm run lint
npm test
npm run build
```

The compiled executable is written to `dist/index.js`. To use the current
checkout as a global command:

```bash
npm link
depagent --version
```

## Documentation

- [Architecture](ARCHITECTURE.md)
- [CLI specification](docs/cli-spec.md)
- [MCP specification](docs/mcp-spec.md)
- [Adding ecosystems](docs/adding-ecosystems.md)
- [Product requirements](PRD.md)
- [Roadmap](ROADMAP.md)

## License

DepAgent is distributed under the [MIT License](LICENSE.md).
