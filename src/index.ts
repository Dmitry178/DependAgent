#!/usr/bin/env node
import { runCli } from "./cli.js";

runCli(process.argv).catch((error) => {
	console.error(`Error: ${String(error)}`);
	process.exitCode = 1;
});
