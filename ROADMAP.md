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

## v0.2.x Smart upgrades and verification

Status: Planned

- [ ] Smart Major Stepping
- [ ] Peer dependency compatibility analysis
- [ ] AI assisted changelog and migration hints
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
