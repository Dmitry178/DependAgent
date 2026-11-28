# Adding a New Ecosystem

## 1. Define the contract

Document the manifest filename, dependency locations, version syntax, registry API, lockfile behavior, and pinned/range rules.

## 2. Implement an adapter

An adapter should:

1. Detect its manifest.
2. Parse supported dependency sections.
3. Return manifest-scoped dependency records.
4. Classify constraints as pinned or flexible.
5. Produce source-preserving update replacements.

Do not add ecosystem-specific branches to the core engine.

## 3. Implement a registry client

Use the common registry client contract, normalized cache keys, request timeouts, and explicit handling for missing versions, rate limits, and network failures.

## 4. Implement lockfile behavior

Declare whether synchronization is workspace-scoped or manifest-scoped, which executable is required, the command arguments, and the working directory.

## 5. Add registration and documentation

Register the adapter and client in the catalog. Update the README, architecture, roadmap, CLI/MCP schemas, and implementation documentation.

## 6. Add tests

Include fixtures for:

- valid and unsupported dependency syntax;
- pinned and flexible constraints;
- formatting and comment preservation;
- current, minor, and major versions;
- registry responses and errors;
- workspace and lockfile behavior.

## 7. Acceptance checklist

- No `any` or ecosystem logic in the core.
- All identifiers, comments, tests, and documentation are in English.
- Existing ecosystem tests remain green.
- CLI and MCP report the new ecosystem consistently.
