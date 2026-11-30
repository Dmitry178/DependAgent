# DependAgent

DependAgent is a local CLI utility and MCP server for checking and safely updating dependency versions in single projects and polyglot monorepositories. It is a local, AI-agent-friendly alternative to Dependabot.

## Status

The project provides a local dependency check and update CLI and MCP server for:

- JavaScript and TypeScript through `package.json` and the npm registry
- Python through `pyproject.toml` and the PyPI JSON API
- Go through `go.mod` and `proxy.golang.org`
- Rust through `Cargo.toml` and the crates.io API

## Requirements

- Node.js 22 or newer
- The native package manager is optional for dependency checks, but required for lockfile synchronization

## Build and install locally

DependAgent requires Node.js 22 or newer. Build and verify the project from the
repository root:

```bash
npm ci
npm run typecheck
npm run lint
npm test
npm run build
```

Install the current checkout globally with a symlink during development:

```bash
npm link
dependagent --version
```

Alternatively, install a regular global copy:

```bash
npm install -g .
dependagent --version
```

The build output is written to `dist/`. The `build` script cleans stale output
before compiling, so the published package contains only the current build.

## Quick start

After a published release:

```bash
npx dependagent check
npx dependagent check ./my-project --json
npx dependagent check ./my-project --no-cache
npx dependagent update
npx dependagent update --major typescript
npx dependagent update --major --major-strategy next typescript
```

## Monorepositories

DependAgent recursively discovers supported manifests, groups results by relative manifest path, respects `.gitignore`, skips common generated and vendor directories, and deduplicates registry requests within one run.

```bash
npx dependagent check . --depth 5 --ignore "examples/**"
npx dependagent check . --no-cache
npx dependagent update --path services/api --no-sync
npx dependagent update --manifest apps/web/package.json --dry-run
```

## MCP configuration

DependAgent exposes an MCP server over stdio. After local installation, use
the `dependagent mcp` command. If the global command is not visible to an MCP
client, replace it with `node /absolute/path/to/dependagent/dist/index.js`.

### Claude Code

Add the server to the current project:

```bash
claude mcp add --transport stdio dependagent -- dependagent mcp
```

Use `--scope user` instead of the default local scope to make it available
across projects:

```bash
claude mcp add --scope user --transport stdio dependagent -- dependagent mcp
```

Verify the connection:

```bash
claude mcp list
claude mcp get dependagent
```

### Codex

Add this entry to `~/.codex/config.toml`, or to
`.codex/config.toml` for a trusted project:

```toml
[mcp_servers.dependagent]
command = "dependagent"
args = ["mcp"]
```

Codex can also add the same server from the command line:

```bash
codex mcp add dependagent -- dependagent mcp
```

### Cursor

Create or update `.cursor/mcp.json`:

```json
{
	"mcpServers": {
		"dependagent": {
			"command": "dependagent",
			"args": ["mcp"]
		}
	}
}
```

### OpenCode

Add DependAgent to `opencode.json` or `opencode.jsonc` using the OpenCode V2
configuration format:

```jsonc
{
	"$schema": "https://opencode.ai/config.json",
	"mcp": {
		"servers": {
			"dependagent": {
				"type": "local",
				"command": ["dependagent", "mcp"]
			}
		}
	}
}
```

Or add it globally:

```bash
opencode mcp add dependagent --global -- dependagent mcp
opencode mcp list
```

OpenCode reloads MCP configuration changes automatically.

### Windsurf

Add this entry to the Windsurf MCP configuration file, usually
`~/.codeium/windsurf/mcp_config.json`:

```json
{
	"mcpServers": {
		"dependagent": {
			"command": "dependagent",
			"args": ["mcp"]
		}
	}
}
```

Restart or reload Windsurf after changing the MCP configuration.

### Using the published package without global installation

Every client can launch the published package through `npx` instead:

```json
{
	"command": "npx",
	"args": ["-y", "dependagent", "mcp"]
}
```

## Safety model

Pinned versions are never changed automatically. Minor updates stay within the current major version. Major updates require explicit opt-in through `--major` or the major-update MCP tool. The MCP major-update tool requires a second call with `confirmMajor: true` after the agent warns the user about possible breaking changes. Lockfile failures produce warnings while preserving successful manifest changes.

### Go zero-major version policy

For Go modules, changes between different `0.x` minor-version lines are
treated as major-risk updates because they may contain breaking changes:

```text
v0.38.0 -> v0.38.5  # minor/patch update
v0.38.0 -> v0.39.4  # major-risk update
v0.38.0 -> v0.59.0  # major-risk update
```

These updates are reported by `check` and are not applied by the default
minor-update operation. Use the major-update flow with an explicit strategy:

```bash
dependagent update --major --major-strategy next
dependagent update --major --major-strategy latest
```

CLI output lists manifests with available updates by default. The `check`
command supports `--all` when a complete manifest inventory is needed.
Registry failures are reported separately
with the ecosystem, package name, complete request URL, HTTP status when
available, and the underlying network or response error. MCP responses expose
the same details in their `warnings` field; pass `includeAll: true` for all
manifests.

## Documentation

- [Product requirements](PRD.md)
- [Architecture](ARCHITECTURE.md)
- [Roadmap](ROADMAP.md)
- [CLI specification](docs/cli-spec.md)
- [MCP specification](docs/mcp-spec.md)
- [Implementation plan](docs/implementation.md)
- [Adding ecosystems](docs/adding-ecosystems.md)

## License

DependAgent is distributed under the [MIT License](LICENSE.md).
