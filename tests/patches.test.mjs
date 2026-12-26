import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { applyPlanToDisk, buildDiffs, computePatchResults } from "../dist/agent/executor.js";

const edit = (file, find, replace) => ({ file, operation: "replace", find, replace });

for (const position of ["first", "last"]) {
  test(`preview matches disk when the ${position} edit to a file fails`, async (t) => {
    const root = await mkdtemp(join(tmpdir(), "clawcode-"));
    t.after(() => rm(root, { recursive: true, force: true }));
    const files = new Map([["a.ts", "before"], ["b.ts", "old"], ["c.ts", "untouched"]]);
    for (const [file, content] of files) await writeFile(join(root, file), content);

    const patches = [
      edit("a.ts", "before", "middle"),
      edit("b.ts", "old", "new"),
      edit("a.ts", "middle", "after"),
      edit("c.ts", "missing", "unused"),
    ];
    const failed = edit("a.ts", "missing", "unused");
    if (position === "first") patches.unshift(failed);
    else patches.push(failed);

    const results = computePatchResults(files, patches);
    const diffs = buildDiffs({ patches }, files, results);
    const writes = [];
    await applyPlanToDisk(root, { patches }, files, { onWriteFile: (file) => writes.push(file) });

    assert.deepEqual(writes, ["a.ts", "b.ts"]);
    assert.equal(await readFile(join(root, "a.ts"), "utf8"), "after");
    assert.equal(await readFile(join(root, "b.ts"), "utf8"), "new");
    assert.equal(await readFile(join(root, "c.ts"), "utf8"), "untouched");
    assert.deepEqual(diffs, [
      "--- a.ts\n+++ a.ts\n-before\n+middle",
      "--- b.ts\n+++ b.ts\n-old\n+new",
      "--- a.ts\n+++ a.ts\n-middle\n+after",
    ]);
    assert.equal(results.get("a.ts").applied, false);
    assert.match(results.get("a.ts").error, /not found/);
    assert.equal(results.get("b.ts").applied, true);
  });
}
