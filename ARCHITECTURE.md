# DependAgent Architecture

## 1. Principles

DependAgent uses a framework-independent core and Adapter/Strategy implementations for each ecosystem. The core never contains ecosystem-specific parsing or registry rules.

## 2. Logical components

### Core engine

Coordinates discovery, manifest parsing, registry lookup, update classification, filtering, mutation planning, and result aggregation.

### Monorepo scanner

Walks from `projectPath`, applies the maximum depth, built-in ignored directories, root `.gitignore`, and user ignore globs. It emits supported manifest paths with normalized relative paths.

The default project path is `process.cwd()` and the default maximum depth is five levels. The scanner supports single-language repositories, polyglot monorepositories, and isolated nested services.

### Workspace resolver

Finds workspace roots for pnpm, npm/yarn workspaces, and Cargo workspaces. It associates a manifest with one lockfile synchronization scope and prevents duplicate runs.

Workspace synchronization runs once from the root containing the workspace marker and shared lockfile. Independent Python and Go manifests use their own directory as the synchronization scope.

### Ecosystem adapters

Each adapter implements manifest detection, dependency extraction, constraint classification, latest-version lookup key creation, and format-preserving replacement.

Initial adapters:

- `PackageJsonAdapter`
- `PyProjectAdapter`
- `GoModAdapter`
- `CargoTomlAdapter`

### Registry clients

Registry clients provide latest versions and metadata through a common interface. A session-scoped cache is keyed by ecosystem and normalized package name. Requests are concurrent, timeout-bound, and error-aware.

The initial registry mapping is npm for package.json, PyPI JSON for pyproject.toml, proxy.golang.org for go.mod, and crates.io for Cargo.toml.

### Lockfile runners

Runners execute native package-manager commands in the correct workspace or manifest directory. Runner failures become warnings in both CLI and MCP results.

The initial commands are npm install, uv lock, go mod tidy, and cargo update. A missing executable or non-zero exit must not remove a successful manifest update.

### Interface layers

- CLI parses arguments, invokes application services, and renders human or JSON output.
- MCP exposes the same application services through stdio tools and structured schemas.

## 3. Data flow

```mermaid
flowchart TD
    A[CLI or MCP request] --> B[Application service]
    B --> C[Monorepo scanner]
    C --> D[Manifest adapter]
    D --> E[Dependency records]
    E --> F[Registry cache and clients]
    F --> G[Version classifier]
    G --> H[Manifest-scoped report]
    H --> I{Update requested?}
    I -- No --> J[Render result]
    I -- Yes --> K[Update planner]
    K --> L[Format-preserving writer]
    L --> M[Workspace resolver]
    M --> N[Lockfile runner]
    N --> J
```

## 4. Core domain model

The primary record is manifest-scoped:

```text
DependencyRecord {
  manifestPath
  ecosystem
  packageName
  currentRange
  currentVersion
  latestVersion
  constraintKind
}
```

Reports contain `minor`, `major`, and `pinned` collections for each manifest. Paths are relative to `projectPath`.

## 5. Safety invariants

1. Pinned dependencies are never mutated automatically.
2. Minor updates never cross the current major version.
3. Major updates require explicit opt-in.
4. Dry-run never writes manifests or lockfiles.
5. A failed lockfile command never erases a successful manifest mutation.
6. A workspace lockfile is synchronized at most once per update operation.

## 6. Extension model

Adding an ecosystem requires a manifest adapter, registry client, lockfile strategy, fixtures, and registration in the adapter catalog. Core business logic and interface layers remain unchanged.
