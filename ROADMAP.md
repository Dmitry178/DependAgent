# DependAgent Roadmap

## v0.1.0 Documentation and architecture

Status: Completed

- [x] Product requirements and technical specifications
- [x] System architecture and data flow documentation
- [x] Implementation plan
- [x] CLI and MCP specifications
- [x] AI agent guide and ecosystem extension guide
- [x] MIT license and project documentation

## v0.1.1 Foundation

Status: Completed

- [x] TypeScript and Node.js project foundation
- [x] CLI and MCP stdio server
- [x] Initial ecosystem adapter structure
- [x] Initial registry client structure
- [x] Initial dependency classification structure
- [x] Initial update engine and lockfile runner structure
- [x] Initial unit and integration tests

## v0.1.2 Discovery

Status: Completed

- [x] Bounded recursive traversal
- [x] Built in ignored directories
- [x] Root gitignore processing
- [x] Custom glob patterns
- [x] Negated ignore rules
- [x] Supported manifest detection
- [x] Normalized relative paths
- [x] Deterministic result sorting

## v0.1.3 Adapters and parsing

Status: Completed

- [x] Package json parsing
- [x] PEP 621 and Poetry parsing
- [x] Go module parsing
- [x] Cargo dependency and workspace parsing
- [x] Format preserving targeted replacements
- [x] Workspace metadata support

## v0.1.4 Registries and caching

Status: Completed

- [x] Registry clients and per run caching
- [x] Concurrent requests and timeout handling
- [x] Rate limit and network error handling

## v0.1.5 Classification and planning

Status: Completed

- [x] Complete SemVer classification
- [x] Complete pinned and range handling
- [x] Manifest scoped update planning

## v0.1.6 Mutation and lockfiles

Status: Completed

- [x] Format preserving mutation workflows
- [x] Workspace aware lockfile synchronization
- [x] Isolated project lockfile runners

## v0.1.7 Manifest discovery cache and fast scanner

Status: Completed

- [x] Store the manifest discovery cache in the operating system cache directory outside the target repository
- [x] Add cache schema versioning, atomic writes, and silent storage failure fallback
- [x] Add optional dependagent.json and .dependagent.json configuration
- [x] Validate configuration values and reject manifest path traversal
- [x] Add configuration errors and warnings for invalid or missing manifest paths
- [x] Cache discovered manifests and workspace topology
- [x] Invalidate cache using scan options, TTL, Git HEAD, Git manifest state, and file existence
- [x] Add the CLI no cache flag and MCP refreshCache parameter
- [x] Implement the Git fast path with git ls files and a two second timeout
- [x] Apply custom ignore patterns after Git discovery
- [x] Add filesystem scanning fallback with directory pruning
- [x] Reuse cached workspace topology when workspace root mtimes are unchanged
- [x] Add manifest cache and configuration tests

## v0.1.8 Interfaces and tests

Status: Completed

- [x] Complete CLI rendering and exit codes
- [x] Complete MCP integration
- [x] Full integration and cache test coverage
- [x] Add GitHub Actions CI and npm release workflows

## v0.2.0 Safe major update foundation

- [x] Require explicit confirmation before MCP major mutations
- [x] Warn about possible breaking changes before confirmation
- [x] Prevent mutation when confirmation is missing
- [x] Return a major update preview with current versions, latest versions, major gaps, and available strategies

## v0.2.1: Smart major stepping

- [x] Look up complete registry version history
- [x] Offer `next` and `latest` major update strategies
- [x] Preserve version prefixes for stepped major updates
- [x] Treat Go `0.x` minor-line changes as major-risk updates
- [x] Add CLI and MCP strategy parameters
- [x] Report direct major jumps versus one-major steps

## v0.2.2: Per-target update strategies

- [ ] Add `current-major` updates that stay within the installed major line
- [ ] Add explicit `target-major` selection
- [ ] Support `current-major`, `next`, `latest`, and `target-major` per manifest and package
- [ ] Support mixed update strategies in one monorepository operation
- [ ] Add MCP rule arrays and per-package strategy previews
- [ ] Add repeatable CLI manifest-scoped update rules
- [ ] Preserve major confirmation and version-prefix behavior for all strategies

## v0.2.3: Peer dependency compatibility analysis

- [ ] Peer dependency compatibility analysis

### Phase 2.3: AI assisted changelog and migration hints

- [ ] AI assisted changelog and migration hints

### Phase 2.4: Verify and rollback

- [ ] Sequential major updates with test command
- [ ] Automatic restore and rollback

## v0.3.x Containers and CI and CD

Status: Planned

- [ ] Dockerfile and Docker Compose support
- [ ] GitHub Actions workflow dependency support
- [ ] Docker Hub, GHCR, and GitHub release and tag integrations

## Future

Status: Planned

- [ ] Supply chain cooldown filtering
- [ ] Maven, Gradle Kotlin DSL, and .NET project support
- [ ] Additional registries and enterprise authentication
- [ ] Configurable policies and organization wide rules
