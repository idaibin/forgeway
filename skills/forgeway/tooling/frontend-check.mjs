import { existsSync, lstatSync, readFileSync, realpathSync } from "node:fs";
import { dirname, relative, resolve } from "node:path";
import { catalog, inside, localProfiles, requireInput } from "./frontend-catalog.mjs";
import { syncWorkspaceGuidance } from "./workspace.mjs";

function regular(file) {
  return lstatSync(file, { throwIfNoEntry: false })?.isFile() && realpathSync(file) === file;
}

// Selection and validation must use the same inputs without importing project code.
export function nativeInputs(workspace, check) {
  return check.browser && workspace.browserSetup ? [workspace.browserSetup, ...check.files] : check.files;
}

export function inspectNativeFile(workspace, name, inspect) {
  const file = resolve(workspace.dir, name);
  try {
    if (inside(workspace.dir, file) && regular(file)) return inspect(file);
  } catch (error) {
    if (!["EACCES", "EPERM", "ENOENT", "ENOTDIR", "ELOOP"].includes(error.code)) throw error;
  }
}

export function missingTest(workspace, check) {
  return nativeInputs(workspace, check).find(name => !inspectNativeFile(workspace, name, () => true));
}

function visible(text) {
  return text.replace(/<!--[\s\S]*?-->/g, "").replace(/^```[^\n]*\n[\s\S]*?^```.*$/gm, "");
}

function links(text) {
  return [...text.matchAll(/\[[^\]\n]*\]\(([^)#\n]+)(?:#[^)]*)?\)/g)].map(m => m[1]);
}

export function projectCheck(workspace) {
  const { top, dir, file, apps } = workspace;
  const issues = [], rules = [], entries = [];
  if (!file) return { valid: false, issues: ["Missing forgeway.frontend.json"] };
  // Only inspect ancestors of this profile. A linked subdirectory may own the
  // project commands while its repository root owns the managed block.
  const chain = [];
  for (let path = dir; inside(top, path); path = dirname(path)) {
    chain.unshift(path);
    if (path === top) break;
  }
  const reachable = new Set([resolve(top, "AGENTS.md")]);
  for (const path of chain) {
    const agent = resolve(path, "AGENTS.md");
    const name = relative(top, agent);
    if (existsSync(resolve(path, "AGENTS.override.md"))) issues.push("Check override for " + name);
    if (!regular(agent)) continue;
    const raw = readFileSync(agent, "utf8");
    if (raw.includes("<!-- forgeway:rules")) {
      const { rules_status: status } = syncWorkspaceGuidance({ target: path });
      rules.push({ path: name, status });
      if (status !== "current") issues.push(name + ": " + status);
    }
    if (!reachable.has(agent)) continue;
    const text = visible(raw);
    const targets = links(text).map(link => resolve(path, link));
    for (const target of targets) reachable.add(target);
    if (!targets.includes(file)) continue;
    entries.push(name);
    for (const action of ["plan", "review", "test"]) {
      if (!text.includes("`forgeway frontend " + action + "`")) issues.push(name + ": missing frontend " + action);
    }
  }
  if (!rules.some(rule => reachable.has(resolve(top, rule.path)))) issues.push("Missing reachable managed rules");
  if (!entries.length) issues.push("No AGENTS.md link from repository root to " + relative(top, file));
  const selection = apps.map(app => {
    if (!app.rows.length || !app.checks.length) issues.push(app.app + ": missing cases or native checks");
    for (const check of app.checks) {
      const missing = missingTest(workspace, check);
      if (missing) issues.push(app.app + ": missing or non-local test " + missing);
    }
    return { app: app.app, templates: app.rows.length, checks: app.checks.length };
  });
  return { valid: !issues.length, issues, rules, entries, profile: relative(top, file), selection };
}

function inspectProject(root) {
  try {
    return projectCheck(catalog(root));
  } catch (error) {
    return { valid: false, issues: [error.code ?? "Invalid frontend project"] };
  }
}

export function afterGuidance(root) {
  // Guidance is also supported for standalone documents and backend projects.
  if (!localProfiles(root).length && !readFileSync(resolve(root, "AGENTS.md"), "utf8").includes("forgeway.frontend.json")) return;
  return inspectProject(root);
}

function parentCheck(root, member) {
  const agent = resolve(root, "AGENTS.md");
  // A non-repository parent opts in with a check instruction and explicit links.
  // Do not enumerate siblings or run checks from their packages.
  if (!existsSync(resolve(root, ".git")) && regular(agent)) {
    const text = visible(readFileSync(agent, "utf8"));
    if (text.includes("`forgeway frontend check`")) {
      const children = links(text).filter(s => /^(?:\.\/)?[^/]+\/AGENTS\.md$/.test(s));
      if (member && !children.some(link => dirname(resolve(root, link)) === member)) return;
      const issues = [], projects = [];
      if (existsSync(resolve(root, "AGENTS.override.md"))) issues.push("Parent guidance overridden");
      for (const link of new Set(children)) {
        const path = dirname(resolve(root, link));
        if (path === root || !inside(root, path) || !regular(resolve(root, link)) || !existsSync(resolve(path, ".git"))) {
          issues.push("Invalid project entry: " + link);
          continue;
        }
        projects.push({ project: relative(root, path), ...inspectProject(path) });
      }
      if (!projects.length) issues.push("No linked frontend projects");
      return { valid: !issues.length && projects.every(p => p.valid), issues, projects };
    }
  }
}

export function frontendCheck(root) {
  return parentCheck(root) ?? inspectProject(root);
}

// Run the same read-only check before selection, even when a conversation
// has already entered the repository. Never dispatch tests to sibling repos.
export function prepareFrontend(cwd, options) {
  const direct = parentCheck(cwd);
  let target = cwd;
  if (direct) {
    const files = (options.file ?? []).map(file => resolve(cwd, file));
    const match = direct.projects.filter(p => files.length &&
      files.every(file => inside(resolve(cwd, p.project), file)));
    requireInput(match.length === 1, "Enter one linked repository or specify --file paths within one project");
    target = resolve(cwd, match[0].project);
    options = { ...options, file: files };
  }
  const workspace = catalog(target, options.profile);
  const base = dirname(workspace.top);
  const check = direct ?? parentCheck(base, workspace.top);
  if (!check) return { workspace, options };
  const parent = {
    valid: check.valid, project: relative(base, workspace.top), checked: check.projects.map(p => p.project),
    issues: [...check.issues, ...check.projects.flatMap(p => p.issues.map(issue => p.project + ": " + issue))]
  };
  return { workspace, options, parent };
}
