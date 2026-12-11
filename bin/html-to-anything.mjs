#!/usr/bin/env node
// node:sqlite still prints an ExperimentalWarning on Node 22–24; it is noise for the people this tool is for.
const emitWarning = process.emitWarning;
process.emitWarning = function (warning, ...rest) {
  if (String(warning?.message ?? warning).includes('SQLite')) return;
  return emitWarning.call(process, warning, ...rest);
};
const { main } = await import('../src/cli.mjs');
process.exitCode = await main(process.argv.slice(2));
