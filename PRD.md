# DepAgent Product Requirements Document

## 1. Product overview

DepAgent is a local TypeScript CLI and Model Context Protocol server that discovers outdated dependencies, classifies updates as minor or major, and applies safe manifest changes across polyglot repositories.

## 2. Goals

1. Provide reliable dependency visibility without requiring a hosted service.
2. Make minor updates safe, predictable, and reversible through normal version control.
3. Make major updates explicit and controllable.
4. Support monorepositories with multiple manifests and languages.
5. Expose the same engine through a human-friendly CLI and structured MCP tools.
6. Preserve manifest formatting and comments.

## 3. Users and scenarios

### Developer

- Check a repository for outdated dependencies.
- Preview minor changes before writing files.
- Update one package or one monorepository service.
- Receive actionable lockfile warnings.

### Platform or monorepo maintainer

- Scan nested JavaScript, Python, Go, and Rust services.
- Distinguish identical package names in different manifests.
- Avoid running workspace lockfile commands repeatedly.

### AI agent

- Call `check_dependencies` before proposing changes.
- Call a minor-update tool for safe maintenance.
- Call the major-update tool only with explicit user intent.
- Call `index_dependencies` when dependency manifests may have been added or
  removed.
- Consume stable JSON grouped by manifest path.

## 4. Product scope

The product includes four manifest ecosystems, recursive discovery, project
configuration and indexing, ignore rules, workspace resolution, registry
caching, SemVer classification, pinned handling, format-preserving updates,
lockfile synchronization, CLI commands, MCP stdio transport, and
unit/integration tests with Vitest.

Supported ecosystems:

| Ecosystem                 | Manifest       | Registry         |
| ------------------------- | -------------- | ---------------- |
| JavaScript and TypeScript | package.json   | npm registry     |
| Python                    | pyproject.toml | PyPI JSON API    |
| Go                        | go.mod         | proxy.golang.org |
| Rust                      | Cargo.toml     | crates.io API    |

The architecture must use Adapter and Strategy patterns so adding an ecosystem does not change core business logic.

Project-local state is stored in `.depagent/`:

- `config.toml` contains user-editable settings and update rules;
- `index.json` contains the persisted list of supported dependency manifests;
- `.gitignore` keeps this tool-specific state out of the host repository by
  default.

## 5. Future scope

- Docker and GitHub Actions dependency manifests
- JVM and .NET manifests
- Automatic changelog or migration analysis
- Automatic testing and rollback
- Supply-chain cooldown filtering
- Multi-step major upgrades
- Private registry authentication and organization-wide policies

## 6. Functional requirements

- The default project path is the current working directory.
- Running `depagent` without arguments displays the version and available
  commands.
- `depagent init` creates `.depagent/config.toml`, `.depagent/index.json`, and
  `.depagent/.gitignore`.
- `depagent index` refreshes the persisted manifest index and reports added and
  removed manifests.
- Discovery is recursive and defaults to a maximum depth of five directory levels.
- Discovery skips node_modules, .git, .venv, venv, env, __pycache__, target, vendor, dist, build, .next, .turbo, and .cache.
- Discovery skips `.depagent`.
- Discovery applies root .gitignore rules and user supplied glob exclusions.
- The core dependency identity is scoped to manifest path, ecosystem, package
  name, current range, selected target version, and update strategy.
- CLI `check` and `update` use the persisted manifest index. MCP creates the
  index automatically on first use and supports explicit index refresh.
- `check` reports only dependencies with available updates by default.
- `check --all` can include indexed manifests without available updates.
- Reports are grouped by relative manifest path.
- Updates are classified as minor when the major component is unchanged and major otherwise.
- A major update changes X in X.Y.Z. A minor update changes Y or Z while keeping X unchanged.
- For Go modules, changes between different `0.x` minor-version lines are
  treated as major-risk updates.
- Pinned requirements are reported as skipped and never modified.
- Unprefixed exact versions and exact equality constraints are pinned. Prefixes such as caret, tilde, comparison operators, and Go v versions are preserved.
- Flexible prefixes are preserved during replacement.
- Registry requests are parallelized and deduplicated in memory per run.
- Discovery defaults to five directory levels and supports explicit depth and ignore patterns.
- Update commands support package and manifest/path filters, dry-run mode, and lockfile synchronization control.
- Minor updates are the default update mode and major updates require explicit opt-in.
- Update strategies include `current-major`, `next`, `latest`, and
  `target-major`.
- MCP and CLI support manifest-scoped and package-scoped update rules, allowing
  different strategies in one monorepository operation.
- `current-major` never crosses the installed major line.
- `target-major` selects the highest available version in the requested major
  line.
- Major update previews report the selected strategy, target version, major
  path, and confirmation requirement.
- MCP major mutations require `confirmMajor: true`.
- Workspace lockfiles are synchronized once at the workspace root.
- Independent Python and Go projects synchronize from their manifest directories.
- Missing or failing package managers produce warnings rather than uncaught exceptions.
- Registry failures report the ecosystem, package, request URL, HTTP status when
  available, and the underlying network or response error.
- MCP tools return structured results and have descriptions suitable for LLM tool selection.

## 7. Non-functional requirements

- Node.js 22.12.0 or newer.
- TypeScript strict mode.
- No `any`.
- English-only source code, comments, CLI output, and project documentation.
- Network timeouts and rate-limit/error handling.
- Native package managers are optional for checks but required for lockfile synchronization.
- No destructive Git operations.
- Formatting-preserving manifest edits.
- Project-local configuration uses TOML; generated manifest indexes use JSON.

## 8. Acceptance criteria

- A repository containing supported manifests can be discovered recursively.
- `depagent init` creates a usable project configuration and initial index.
- `depagent index` persists all supported manifests and reports additions and
  removals on refresh.
- A polyglot monorepository produces separate manifest-scoped results.
- MCP automatically creates a missing index and exposes an explicit
  `index_dependencies` tool for re-indexing.
- Repeated package lookups use one registry request per registry/package key.
- Pinned dependencies remain unchanged.
- Minor updates preserve the major version and original prefix.
- Major updates require explicit opt-in.
- `current-major` updates remain within the current major line.
- Per-target rules can update different manifests with different strategies in
  one operation.
- Dry-run writes no files.
- Lockfile command failures are represented as warnings.
- Registry errors include actionable request diagnostics.
- CLI JSON and MCP responses are deterministic and schema-compliant.
- Unit and integration tests cover SemVer, parsing, discovery, workspace resolution, caching, and pinned/range behavior.
- The package can be installed and launched through `npx depagent`.
