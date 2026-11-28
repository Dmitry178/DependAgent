# DependAgent Product Requirements Document

## 1. Product overview

DependAgent is a local TypeScript CLI and Model Context Protocol server that discovers outdated dependencies, classifies updates as minor or major, and applies safe manifest changes across polyglot repositories.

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
- Consume stable JSON grouped by manifest path.

## 4. MVP scope

The MVP includes the four manifest ecosystems defined in `SPECIFICATION-v2.md`, recursive discovery, ignore rules, workspace resolution, registry caching, SemVer classification, pinned handling, format-preserving updates, lockfile synchronization, CLI commands, MCP stdio transport, and unit/integration tests with Vitest.

## 5. Out of scope for MVP

- Docker and GitHub Actions dependency manifests
- JVM and .NET manifests
- Automatic changelog or migration analysis
- Automatic testing and rollback
- Supply-chain cooldown filtering
- Multi-step major upgrades

## 6. Functional requirements

- `check` reports only dependencies with available updates.
- Reports are grouped by relative manifest path.
- Updates are classified as minor when the major component is unchanged and major otherwise.
- Pinned requirements are reported as skipped and never modified.
- Flexible prefixes are preserved during replacement.
- Registry requests are parallelized and deduplicated in memory per run.
- Discovery defaults to five directory levels and supports explicit depth and ignore patterns.
- Update commands support package and manifest/path filters, dry-run mode, and lockfile synchronization control.
- Missing or failing package managers produce warnings rather than uncaught exceptions.
- MCP tools return structured results and have descriptions suitable for LLM tool selection.

## 7. Non-functional requirements

- Node.js 20 or newer.
- TypeScript strict mode.
- No `any`.
- English-only source code, comments, CLI output, and project documentation.
- Network timeouts and rate-limit/error handling.
- No destructive Git operations in the MVP.
- Formatting-preserving manifest edits.

## 8. Acceptance criteria

- A repository containing supported manifests can be discovered recursively.
- A polyglot monorepository produces separate manifest-scoped results.
- Repeated package lookups use one registry request per registry/package key.
- Pinned dependencies remain unchanged.
- Minor updates preserve the major version and original prefix.
- Major updates require explicit opt-in.
- Dry-run writes no files.
- Lockfile command failures are represented as warnings.
- CLI JSON and MCP responses are deterministic and schema-compliant.
- Unit and integration tests cover SemVer, parsing, discovery, workspace resolution, caching, and pinned/range behavior.
