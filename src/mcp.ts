import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";
import { DependAgent } from "./engine.js";
import { PACKAGE_VERSION } from "./version.js";

const input = {
	projectPath: z.string().optional(),
	maxDepth: z.number().int().nonnegative().optional(),
	ignorePatterns: z.array(z.string()).optional(),
	manifestPaths: z.array(z.string()).optional(),
	packages: z.array(z.string()).optional(),
	syncLockfile: z.boolean().optional(),
	refreshCache: z.boolean().optional(),
};

async function toolResponse(
	action: () => Promise<unknown>,
): Promise<CallToolResult> {
	try {
		return {
			content: [
				{ type: "text", text: JSON.stringify(await action(), null, 2) },
			],
		};
	} catch (error) {
		const code =
			error &&
			typeof error === "object" &&
			"code" in error &&
			typeof error.code === "string"
				? error.code
				: "OPERATION_FAILED";
		return {
			content: [
				{
					type: "text",
					text: JSON.stringify({
						code,
						error: String(error),
					}),
				},
			],
			isError: true,
		};
	}
}

export function createMcpServer(): McpServer {
	const server = new McpServer({
		name: "dependagent",
		version: PACKAGE_VERSION,
	});
	server.tool(
		"check_dependencies",
		"Recursively scan a project for outdated JavaScript, Python, Go, and Rust dependencies. Results are grouped by manifest path and divided into minor, major, and pinned updates. This tool never changes files.",
		{
			projectPath: z.string().optional(),
			maxDepth: z.number().int().nonnegative().optional(),
			ignorePatterns: z.array(z.string()).optional(),
			manifestPaths: z.array(z.string()).optional(),
			refreshCache: z.boolean().optional(),
		},
		async (args) =>
			toolResponse(() =>
				new DependAgent().check({
					...args,
					noCache: args.refreshCache,
				}),
			),
	);
	server.tool(
		"update_minor_dependencies",
		"Update non-pinned dependencies within their current major version. Manifest formatting is preserved. Optionally synchronize lockfiles; failures are returned as warnings.",
		input,
		async (args) =>
			toolResponse(() =>
				new DependAgent().update({
					...args,
					allowMajor: false,
					noCache: args.refreshCache,
				}),
			),
	);
	server.tool(
		"update_major_dependencies",
		"Explicitly update non-pinned dependencies across major versions. This may introduce breaking changes. Use manifestPaths or packages for controlled monorepository updates and review the returned warnings.",
		input,
		async (args) =>
			toolResponse(() =>
				new DependAgent().update({
					...args,
					allowMajor: true,
					noCache: args.refreshCache,
				}),
			),
	);
	return server;
}

export async function startMcpServer(): Promise<void> {
	const server = createMcpServer();
	await server.connect(new StdioServerTransport());
}
