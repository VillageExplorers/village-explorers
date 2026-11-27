/*
  The 27 database tests against the hosted development or staging project.
  Everything runs inside one transaction that is rolled back, so the hosted
  data is unchanged afterwards. See db/test/harness.ts.

    npm run test:db:hosted
*/
import { spawn } from "node:child_process";
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { WEB, refuseProduction, targetEnvironment } from "./common.mjs";

refuseProduction(targetEnvironment(), "The database test suite");
const files = readdirSync(join(WEB, "db", "test")).filter((f) => f.endsWith(".test.ts")).map((f) => join("db", "test", f));
const child = spawn(process.execPath, ["--test", "--test-concurrency=1", ...files], {
  cwd: WEB, stdio: "inherit", env: { ...process.env, VE_TEST_TARGET: "hosted" },
});
child.on("close", (code) => process.exit(code ?? 1));
