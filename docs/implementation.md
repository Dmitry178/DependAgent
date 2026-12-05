# Implementation Plan

## Phase 1: v0.1.x Core dependency management

Status: In progress

### Phase 1.1: Foundation

Status: Completed

- Initialize a Node.js 22 TypeScript package.
- Enable strict type checking and Vitest.
- Define domain types, application service interfaces, and deterministic result models.

### Phase 1.2: Discovery

Status: Completed

- Implement bounded recursive traversal.
- Apply built-in ignored directories, root `.gitignore`, and user glob patterns.
- Detect `package.json`, `pyproject.toml`, `go.mod`, and `Cargo.toml`.
- Normalize and preserve relative manifest paths.
- Use the current working directory as the default project path and five levels as the default maximum depth.
- Skip generated, vendor, environment, and version control directories.

### Phase 1.3: Adapters and parsing

Status: Completed

- Parse JSON with source-range or targeted replacement support.
- Parse TOML while retaining source text and replacement ranges.
- Parse `go.mod` directives without rewriting unrelated content.
- Support PEP 621 and Poetry dependency tables.
- Support Cargo dependency tables and workspace metadata.
- Use targeted source replacement so comments, whitespace, and unrelated fields remain unchanged.

### Phase 1.4: Registries and caching

Status: Completed

- Implement npm, PyPI, Go proxy, and crates.io clients.
- Use `fetch` with abortable timeouts.
- Normalize cache keys by ecosystem and package name.
- Run unique lookups concurrently and aggregate errors as warnings.
- Map npm, PyPI JSON, proxy.golang.org, and crates.io to their corresponding adapters.

### Phase 1.5: Classification and planning

Status: Completed

- Parse current versions and prefixes.
- Identify pinned versus flexible constraints.
- Classify same-major releases as minor and different-major releases as major.
- Produce a manifest-scoped update plan before writing anything.

### Phase 1.6: Mutation and lockfiles

Status: Completed

- Apply targeted source replacements to preserve formatting and comments.
- Implement workspace-root discovery for JavaScript and Rust.
- Run native lockfile commands once per workspace scope.
- Run isolated Python and Go commands in their manifest directories.
- Convert missing executables and non-zero exits into warnings.
- Synchronize npm, pnpm, yarn, and Cargo workspaces once at their root.
- Synchronize independent Python and Go projects from the manifest directory.

### Phase 1.7: Manifest discovery cache and fast scanner

Status: Completed

- Implement the global operating system cache outside the target repository.
- Derive cache file names from the normalized project root using a truncated SHA 256 hash.
- Add atomic cache writes and silent fallback when cache storage is unavailable or invalid.
- Add project configuration loading from `.depagent/config.toml`.
- Validate configuration fields, relative manifest paths, and path traversal.
- Apply configuration precedence from CLI or MCP parameters, then repository configuration, then defaults.
- Add configuration errors for invalid TOML and unsafe manifest paths.
- Add warnings for configured manifest paths that do not exist.
- Cache discovered manifest paths and the detected ecosystem using the canonical Ecosystem type and crates identifier.
- Cache workspace topology and workspace root modification times.
- Implement cache invalidation using scan options, TTL, Git HEAD, Git dirty manifest state, and file existence.
- Add CLI no cache and MCP refreshCache controls.
- Implement the Git fast path with git ls files and a two second timeout.
- Apply custom ignore patterns in memory after Git discovery.
- Add filesystem scanning fallback with directory pruning for non Git projects or Git failures.
- Reuse cached workspace topology when workspace root modification times are unchanged.
- Add scanner performance tests for the synthetic CI workload.

### Phase 1.8: Interfaces and tests

Status: Completed

- Implement CLI rendering and exit codes.
- Implement MCP tool registration, descriptions, and schemas.
- Add unit tests for SemVer, constraints, adapters, and cache behavior.
- Add integration fixtures for monorepositories, `.gitignore`, workspaces, dry-run, and lockfile failures.
- Add GitHub Actions workflows for continuous integration and release validation.
- Automate npm package publication on version tags or GitHub releases so DepAgent can be consumed through `npx`.
- Verify the built package with `npm pack --dry-run` before publication.

## Phase 2: v0.2.x Smart upgrades and verification

Status: In progress

### Phase 2.1: Smart Major Stepping

Status: Completed

- Require explicit `confirmMajor: true` before MCP major mutations.
- Return a structured breaking-change warning before an unconfirmed major update.
- Prevent file changes when major-update confirmation is missing.
- Return a major update preview with current versions, latest versions, major gaps, and available strategies.
- Add a major version history lookup for each supported registry.
- Add an opt in one major step mode that updates a dependency from major X to the next available major instead of the newest major.
- Preserve the original version constraint prefix during stepped major updates.
- Treat Go `0.x` minor-line changes as major-risk updates for checking and mutation.
- Add CLI configuration for one major step behavior.
- Add MCP parameters and structured response fields for stepped major updates.
- Report when an update is a direct major jump or a one major step.

### Phase 2.2: Per-target update strategies and project configuration

Status: Completed

- Implement `current-major` selection for the latest version within the current major line.
- Implement per-target `next`, `latest`, and explicit `target-major` selection.
- Support different update strategies for different manifests and packages in one monorepository operation.
- Add MCP rule arrays with manifest-scoped and package-scoped strategy selection.
- Report the selected strategy and target version for every affected package.
- Add CLI strategy, target-major, and repeatable manifest-scoped rule options.
- Preserve major confirmation and version-prefix behavior for all strategies.

- Add `depagent init`.
- Create `.depagent/config.toml` and `.depagent/.gitignore`.
- Use TOML for project configuration and remove legacy JSON configuration files.
- Show version and command help when the CLI is run without arguments.

### Phase 2.3: Persistent dependency index

Status: Completed

- Add `depagent index` for explicit manifest discovery refresh.
- Store discovered manifests in `.depagent/index.json`.
- Make CLI `check` and `update` use the project index.
- Automatically create the index on the first MCP check or update.
- Add the MCP `index_dependencies` tool and `refreshIndex` parameter.
- Tell AI agents when reindexing is appropriate after manifest files change.

### Phase 2.4: Peer dependency compatibility analysis

Status: Completed

- Read npm `peerDependencies` metadata for the exact proposed package version.
- Compare proposed updates with peer dependency requirements of other dependencies in the manifest.
- Report incompatible or potentially conflicting peer dependency ranges before mutation.
- Include structured compatibility issues and warnings in CLI and MCP results.
- Support `warn` and `reject` compatibility policies; reject prevents conflicting mutations.
- Configure the policy with `compatibility_policy` in `.depagent/config.toml`, `--compatibility-policy` in the CLI, or `compatibilityPolicy` in MCP.

### Phase 2.5: AI assisted changelog and migration hints

Status: Completed

- Retrieve release and changelog metadata for major updates only.
- Extract GitHub repository, release, and changelog URLs from registry metadata.
- Add opt-in links to GitHub Releases, CHANGELOG files, and migration guides to CLI and MCP responses.
- Return structured migration hint fields for AI agents.
- Keep external changelog retrieval timeout bound, size-limited, and best effort.
- Keep migration lookup disabled by default; use `migration_info = "none"`, `"links"`, or `"content"` to control it.
- Return warnings when an explicitly requested migration source is unavailable.

### Phase 2.6: Verify and rollback

Status: Planned

- Add the CLI option `--test-cmd <command>`.
- Run major updates sequentially instead of applying all major updates at once.
- Run the configured verification command after each individual update.
- Record the pre-update file state before starting a verified update sequence.
- Restore the manifest, lockfile, and affected project files when verification fails.
- Stop the sequence after a failed update and return the failed package and command output.
- Add MCP parameters for verification command and rollback behavior.
- Require explicit user opt in before running commands or restoring files.
- Add integration tests for successful verification, failed verification, partial progress, and rollback.

## Phase 3: v0.3.x Containers and CI and CD

Status: Planned

### Phase 3.1: Docker manifests

- Add a Dockerfile adapter for image references and tags.
- Add a docker compose adapter for image references in services.
- Preserve YAML formatting, comments, anchors, and unrelated service configuration.
- Add Docker Hub and GHCR registry clients for image tag lookup.
- Classify image tag updates according to the configured tag policy.
- Add pinned image digest handling and never replace pinned digests automatically.
- Add tests for Dockerfile and Docker Compose parsing and source-preserving updates.

### Phase 3.2: GitHub Actions workflows

- Discover `.github/workflows/*.yml` and `.github/workflows/*.yaml`.
- Parse action references in the form `owner/repository@ref`.
- Query GitHub tags and releases through the GitHub API.
- Preserve workflow formatting and unrelated job configuration.
- Support pinned commit references and report them as skipped by default.
- Add GitHub API authentication, timeout, and rate limit handling.
- Add tests for workflow discovery, action reference parsing, and update planning.

### Phase 3.4: CI and CD integrations

- Add configuration for GitHub, Docker Hub, and GHCR registry credentials without storing secrets in project files.
- Add machine readable output suitable for CI jobs.
- Document CI exit code behavior and warning handling.
- Add a GitHub Actions workflow for DepAgent itself.
- Add release packaging and publish verification for npm and container artifacts.

## Phase 4: v0.4.x Future capabilities

Status Planned

### Phase 4.1: Supply chain cooldown

- Add the CLI option `--cooldown <days>`.
- Add an equivalent MCP parameter.
- Read publication timestamps from registry metadata.
- Exclude versions published less than the configured number of days ago.
- Explain cooldown exclusions in reports.

### Phase 4.2: Enterprise ecosystems

- Add Maven `pom.xml` support.
- Add Gradle Kotlin DSL `build.gradle.kts` support.
- Add .NET `*.csproj` support.
- Add corresponding registry clients and lockfile strategies.
- Preserve formatting and comments for each new manifest format.

### Phase 4.3: Enterprise authentication and policies

- Add configurable private registry endpoints.
- Support environment based credentials and authentication tokens.
- Add organization policies for allowed ecosystems, update classes, and registries.
- Add configurable severity, pinned dependency, and compatibility policies.
- Keep credentials out of cache files, reports, and repository configuration.

## Technical decisions

The implementation should prefer source-preserving parsers or targeted range replacement over serializing a complete parsed object. Every adapter must expose parse, inspect, and update operations without leaking parser details into the core.
