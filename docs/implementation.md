# Implementation Plan

## Phase 1: Foundation

Status: Completed

- Initialize a Node.js 22 TypeScript package.
- Enable strict type checking and Vitest.
- Define domain types, application service interfaces, and deterministic result models.

## Phase 2: Discovery

Status: Completed

- Implement bounded recursive traversal.
- Apply built-in ignored directories, root `.gitignore`, and user glob patterns.
- Detect `package.json`, `pyproject.toml`, `go.mod`, and `Cargo.toml`.
- Normalize and preserve relative manifest paths.
- Use the current working directory as the default project path and five levels as the default maximum depth.
- Skip generated, vendor, environment, and version control directories.

## Phase 3: Adapters and parsing

Status: Completed

- Parse JSON with source-range or targeted replacement support.
- Parse TOML while retaining source text and replacement ranges.
- Parse `go.mod` directives without rewriting unrelated content.
- Support PEP 621 and Poetry dependency tables.
- Support Cargo dependency tables and workspace metadata.
- Use targeted source replacement so comments, whitespace, and unrelated fields remain unchanged.

## Phase 4: Registries and caching

Status: Completed

- Implement npm, PyPI, Go proxy, and crates.io clients.
- Use `fetch` with abortable timeouts.
- Normalize cache keys by ecosystem and package name.
- Run unique lookups concurrently and aggregate errors as warnings.
- Map npm, PyPI JSON, proxy.golang.org, and crates.io to their corresponding adapters.

## Phase 5: Classification and planning

Status: Completed

- Parse current versions and prefixes.
- Identify pinned versus flexible constraints.
- Classify same-major releases as minor and different-major releases as major.
- Produce a manifest-scoped update plan before writing anything.

## Phase 6: Mutation and lockfiles

Status: Planned

- Apply targeted source replacements to preserve formatting and comments.
- Implement workspace-root discovery for JavaScript and Rust.
- Run native lockfile commands once per workspace scope.
- Run isolated Python and Go commands in their manifest directories.
- Convert missing executables and non-zero exits into warnings.
- Synchronize npm, pnpm, yarn, and Cargo workspaces once at their root.
- Synchronize independent Python and Go projects from the manifest directory.

## Phase 7: Interfaces and tests

Status: In progress

- Implement CLI rendering and exit codes.
- Implement MCP tool registration, descriptions, and schemas.
- Add unit tests for SemVer, constraints, adapters, and cache behavior.
- Add integration fixtures for monorepositories, `.gitignore`, workspaces, dry-run, and lockfile failures.

## Technical decisions

The implementation should prefer source-preserving parsers or targeted range replacement over serializing a complete parsed object. Every adapter must expose parse, inspect, and update operations without leaking parser details into the core.
