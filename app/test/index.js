/*
 * This Node runs `node --test test/` as the directory, not as the files
 * inside it. This file runs those files, each in its own process, which
 * is the same suite as `node --test test/*.test.js`.
 *
 * The parent test run sets NODE_TEST_CONTEXT. A nested `node --test`
 * under that variable skips the files, so it is cleared here. The files
 * do run, and a failure here is a failure of `node --test test/`.
 */
const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const files = fs.readdirSync(__dirname)
  .filter((name) => name.endsWith(".test.js"))
  .sort()
  .map((name) => path.join(__dirname, name));

const env = Object.assign({}, process.env);
delete env.NODE_TEST_CONTEXT;

const result = spawnSync(process.execPath, ["--test"].concat(files), {
  stdio: "inherit",
  env: env,
});

process.exit(result.status === null ? 1 : result.status);
