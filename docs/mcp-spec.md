# MCP Specification

## Transport

DependAgent runs as an MCP server over stdio:

```bash
npx dependagent mcp
```

All tool descriptions and schemas must clearly communicate safety behavior, manifest scope, and the difference between minor and major updates.

## `check_dependencies`

Purpose: recursively inspect a project and return outdated dependencies grouped by manifest path. It does not modify files.

The scan uses the current working directory when `projectPath` is omitted, defaults to five levels, applies the root `.gitignore`, and skips built in generated, vendor, and environment directories.

Input:

```json
{
  "projectPath": "string, optional",
  "maxDepth": "number, optional",
  "ignorePatterns": ["string, optional"],
  "manifestPaths": ["string, optional"],
  "refreshCache": "boolean, optional"
}
```

When `refreshCache` is `true`, the existing discovery cache is ignored and replaced after a successful scan.

## `update_minor_dependencies`

Purpose: update non-pinned dependencies within their current major version.

Input:

```json
{
  "projectPath": "string, optional",
  "manifestPaths": ["string, optional"],
  "packages": ["string, optional"],
  "syncLockfile": "boolean, default true",
  "maxDepth": "number, optional",
  "ignorePatterns": ["string, optional"],
  "refreshCache": "boolean, optional"
}
```

## `update_major_dependencies`

Purpose: explicitly update non-pinned dependencies across major versions. The response must warn that breaking changes may occur.

Input:

```json
{
  "projectPath": "string, optional",
  "manifestPaths": ["string, optional"],
  "packages": ["string, optional"],
  "syncLockfile": "boolean, default true",
  "maxDepth": "number, optional",
  "ignorePatterns": ["string, optional"],
  "refreshCache": "boolean, optional"
}
```

## Result shape

```json
{
  "projectPath": "string",
  "discoveredManifests": "number",
  "manifests": [
    {
      "path": "string",
      "ecosystem": "npm | pypi | go | crates",
      "minor": [],
      "major": [],
      "pinned": []
    }
  ],
  "changes": [],
  "warnings": []
}
```

Each dependency item includes its package name, current range, latest version, and classification. Update responses additionally include changed files, skipped items, and lockfile warnings.

Minor updates keep the current major version. Major updates are potentially breaking and are never applied by the minor tool. Pinned dependencies are returned in `pinned` and are never modified. Registry failures and lockfile failures are returned in `warnings`.

## Recommended agent flow

1. Call `check_dependencies`.
2. Review manifest paths and pinned items.
3. Call `update_minor_dependencies` for safe updates.
4. Use `update_major_dependencies` only after explicit approval.
5. Run project tests or builds after updates.
