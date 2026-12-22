// Print only the named slices of the package's own reading index. No project discovery.
import { readFileSync, realpathSync } from "node:fs";
import { dirname, relative, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
function section(body, anchor, ref) {
  if (!anchor) return body.trimEnd();
  const lines = body.split(/\r?\n/);
  let start = -1, end = lines.length, level = 0, fence;
  for (const [i, line] of lines.entries()) {
    const delimiter = /^ {0,3}(`{3,}|~{3,})(.*)$/u.exec(line);
    if (delimiter) {
      const run = delimiter[1];
      if (!fence) fence = run;
      else if (run.startsWith(fence) && !delimiter[2].trim()) fence = undefined;
      continue;
    }
    if (fence) continue;
    const heading = /^(#{1,6})\s+(.+)$/u.exec(line);
    if (!heading) continue;
    const depth = heading[1].length;
    if (start >= 0 && depth <= level && end === lines.length) end = i;
    // The index uses simple, unique heading anchors; do not guess ambiguous slugs.
    if (heading[2].trim().toLowerCase().replaceAll(" ", "-") !== anchor) continue;
    if (start >= 0) throw Error("章节不唯一: " + ref);
    start = i; level = depth;
  }
  if (start < 0) throw Error("找不到章节: " + ref);
  return lines.slice(start, end).join("\n").trimEnd();
}

export function readRules(keys, directory = root) {
  const base = realpathSync(directory);
  const index = resolve(base, "standards/README.md");
  const rows = new Map();
  const lines = readFileSync(index, "utf8").split(/\r?\n/);
  const header = "| 切片 | 何时读 | 原文章节 |";
  const start = lines.indexOf(header);
  if (start < 0 || start !== lines.lastIndexOf(header) || lines[start + 1] !== "| --- | --- | --- |")
    throw Error("规范索引缺少唯一切片表");
  for (let i = start + 2; i < lines.length && lines[i].trim(); i++) {
    const line = lines[i];
    const row = /^\| `([a-z][a-z0-9-]*)` \| ([^|]+) \| ([^|]+) \|$/u.exec(line);
    if (!row || rows.has(row[1])) throw Error("规范索引切片格式错误或重名: " + line);
    const [, key, when, links] = row;
    const refs = [...links.matchAll(/\[[^\]]+\]\(([^)]+)\)/gu)].map(m => m[1]);
    if (!refs.length || links.replace(/\[[^\]]+\]\([^)]+\)/gu, "").replaceAll("、", "").trim())
      throw Error("规范索引引用不完整: " + key);
    rows.set(key, { when, refs });
  }
  if (!rows.size) throw Error("规范索引没有切片");
  if (!keys.length) return [...rows].map(([k, v]) => k + ": " + v.when).join("\n");
  const refs = new Set();
  for (const key of keys) {
    if (!rows.has(key)) throw Error("未知切片: " + key + "；不传参数可查看目录");
    for (const ref of rows.get(key).refs) refs.add(ref);
  }
  const files = new Map(), output = [];
  for (const ref of refs) {
    const target = /^(\.{1,2}\/[a-z0-9./-]+\.md)(?:#([\p{L}\p{N}-]+))?$/u.exec(ref);
    if (!target) throw Error("无效的包内引用: " + ref);
    const file = realpathSync(resolve(dirname(index), target[1]));
    const name = relative(base, file);
    if (!name || name === ".." || name.startsWith(".." + sep)) throw Error("引用不在包内: " + ref);
    if (!files.has(file)) files.set(file, readFileSync(file, "utf8"));
    output.push(name + (target[2] ? "#" + target[2] : "") + "\n" + section(files.get(file), target[2], ref));
  }
  return output.join("\n\n");
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try { console.log(readRules(process.argv.slice(2))); }
  catch (error) { console.error(error.message); process.exitCode = 2; }
}
