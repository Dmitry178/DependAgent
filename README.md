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

## Quick start

Once published:

```bash
npx dependagent check
npx dependagent check ./my-project --json
npx dependagent update
npx dependagent update --major typescript
npx dependagent mcp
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

Example Claude Desktop configuration:

```json
{
  "mcpServers": {
    "dependagent": {
      "command": "npx",
      "args": ["-y", "dependagent", "mcp"]
    }
  }
}
```

The same stdio server can be configured in Claude Code, Codex, Cursor, OpenCode, Windsurf and other MCP clients that support command-based servers.

## Safety model

Pinned versions are never changed automatically. Minor updates stay within the current major version. Major updates require explicit opt-in through `--major` or the major-update MCP tool. Lockfile failures produce warnings while preserving successful manifest changes.

## Documentation

- [Product requirements](PRD.md)
- [Architecture](ARCHITECTURE.md)
- [Roadmap](ROADMAP.md)
- [CLI specification](docs/cli-spec.md)
- [MCP specification](docs/mcp-spec.md)
- [Implementation plan](docs/implementation.md)
- [Adding ecosystems](docs/adding-ecosystems.md)

## License

DependAgent is distributed under the MIT License.
