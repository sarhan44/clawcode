/**
 * Safe patch application: replace find with replace in file content.
 * Validates presence of find before applying.
 */

export interface PatchOp {
  file: string;
  operation: "replace";
  find: string;
  replace: string;
}

export interface PatchResult {
  file: string;
  applied: boolean;
  error?: string;
  newContent?: string;
  /** Positions in the plan that failed, for files with one or more rejected edits. */
  failedPatchIndices?: Set<number>;
}

export function applyPatch(content: string, find: string, replace: string): PatchResult {
  if (!find) {
    // Empty find is allowed only for empty/new files: treat as "set entire content"
    if (content.length === 0) {
      return { file: "", applied: true, newContent: replace };
    }
    return { file: "", applied: false, error: "Empty find string (only allowed for empty files)" };
  }
  const index = content.indexOf(find);
  if (index === -1) {
    return {
      file: "",
      applied: false,
      error: "Find string not found in content",
    };
  }
  const newContent = content.slice(0, index) + replace + content.slice(index + find.length);
  return { file: "", applied: true, newContent };
}

export function applyPatches(
  fileContents: Map<string, string>,
  patches: PatchOp[]
): Map<string, PatchResult> {
  const results = new Map<string, PatchResult>();

  for (const [index, p] of patches.entries()) {
    const file: PatchResult = results.get(p.file) ?? { file: p.file, applied: true };
    const content = file.newContent ?? fileContents.get(p.file);
    const result: PatchResult = content === undefined
      ? { file: p.file, applied: false, error: "File not in context" }
      : applyPatch(content, p.find, p.replace);
    if (result.applied) {
      file.newContent = result.newContent;
    } else {
      // Keep successful edits and the warning even if a later edit succeeds.
      file.applied = false;
      file.error = result.error;
      (file.failedPatchIndices ??= new Set()).add(index);
    }
    results.set(p.file, file);
  }

  return results;
}
