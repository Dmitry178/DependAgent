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

Status: Planned

- [ ] Format preserving mutation workflows
- [ ] Workspace aware lockfile synchronization
- [ ] Isolated project lockfile runners

## v0.1.7 Interfaces and tests

Status: In progress

- [ ] Complete CLI rendering and exit codes
- [ ] Complete MCP integration
- [ ] Full integration and cache test coverage

## v0.2.0 Smart upgrades and verification

Status: Planned

- [ ] Smart Major Stepping
- [ ] Peer dependency compatibility analysis
- [ ] AI assisted changelog and migration hints
- [ ] Sequential major updates with test command
- [ ] Automatic restore and rollback

## v0.3.0 Containers and CI and CD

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
