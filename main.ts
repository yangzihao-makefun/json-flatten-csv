import fs from "node:fs";

// Fast nested-JSON flattener: JSON array of objects -> dotted CSV.
// One JSON.parse, one recursive walk per row. Columns get an index
// the first time they are seen; each row is stored as [index, cell]
// pairs so the output pass never does a name lookup. Cells are
// finished strings during the walk: null becomes "", arrays are
// compact JSON, numbers/booleans stringify (they can never need
// CSV quoting), and only real strings pay for the quote check.

const inDir = process.env.MAKEFUN_INPUT_DIR || "/input";
const outDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";
const name = fs.readdirSync(inDir).find((f) => f.endsWith(".in"));
const rows = JSON.parse(fs.readFileSync(inDir + "/" + name, "utf8"));

const colIndex = new Map();
const flat = new Array(rows.length);

function cell(v) {
  const t = typeof v;
  if (t === "string") {
    return v.includes(",") || v.includes('"') ||
      v.includes("\n") || v.includes("\r")
      ? '"' + v.replaceAll('"', '""') + '"'
      : v;
  }
  if (v === null) return "";
  return t === "object" ? cell(JSON.stringify(v)) : String(v);
}

function walk(obj, prefix, out) {
  for (const k in obj) {
    const v = obj[k];
    const key = prefix ? prefix + "." + k : k;
    if (v !== null && typeof v === "object" && !Array.isArray(v)) {
      walk(v, key, out);
    } else {
      let idx = colIndex.get(key);
      if (idx === undefined) {
        idx = colIndex.size;
        colIndex.set(key, idx);
      }
      out.push(idx, cell(v));
    }
  }
}

for (let i = 0; i < rows.length; i++) {
  const out = [];
  walk(rows[i], "", out);
  flat[i] = out;
}

// Default sort = UTF-16 code-unit order, exactly as specified.
const names = [...colIndex.keys()].sort();
const order = new Array(colIndex.size);
for (let j = 0; j < names.length; j++) order[colIndex.get(names[j])] = j;

const header = names
  .map((s) =>
    s.includes(",") || s.includes('"') || s.includes("\n") || s.includes("\r")
      ? '"' + s.replaceAll('"', '""') + '"'
      : s
  )
  .join(",");

let text = header + "\n";
const cells = new Array(names.length);
for (const row of flat) {
  cells.fill("");
  for (let p = 0; p < row.length; p += 2) cells[order[row[p]]] = row[p + 1];
  text += cells.join(",") + "\n";
}

fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(outDir + "/" + name.slice(0, -3) + ".out", text);
