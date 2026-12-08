import type { SchemaDiffEntry } from "./types.ts";

export type JsonDiffResult =
  | { ok: true; diffs: SchemaDiffEntry[]; identical: boolean }
  | { ok: false; error: string };

type SchemaNode = {
  primitiveTypes: Set<string>;
  hasObject: boolean;
  fields: Map<string, SchemaNode>;
  hasArray: boolean;
  isEmptyArrayOnly: boolean;
  arrayItem: SchemaNode | null;
  sample?: string;
};

function createEmptyNode(): SchemaNode {
  return {
    primitiveTypes: new Set<string>(),
    hasObject: false,
    fields: new Map<string, SchemaNode>(),
    hasArray: false,
    isEmptyArrayOnly: false,
    arrayItem: null,
  };
}

function formatSample(value: unknown): string {
  if (value === null) return "null";
  if (typeof value === "string") {
    const json = JSON.stringify(value);
    return json.length > 60 ? `${json.slice(0, 57)}..."` : json;
  }
  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  if (Array.isArray(value)) {
    return `[${value.length} item${value.length === 1 ? "" : "s"}]`;
  }
  if (typeof value === "object") {
    const keys = Object.keys(value);
    return `{${keys.slice(0, 3).join(", ")}${keys.length > 3 ? ", ..." : ""}}`;
  }
  return String(value);
}

function mergeValueIntoNode(node: SchemaNode, value: unknown): void {
  if (node.sample === undefined) {
    node.sample = formatSample(value);
  }

  if (value === null) {
    node.primitiveTypes.add("null");
    return;
  }

  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
    node.primitiveTypes.add(typeof value);
    return;
  }

  if (Array.isArray(value)) {
    node.hasArray = true;
    if (value.length === 0) {
      if (!node.arrayItem) {
        node.isEmptyArrayOnly = true;
      }
      return;
    }
    node.isEmptyArrayOnly = false;
    if (!node.arrayItem) {
      node.arrayItem = createEmptyNode();
    }
    for (const item of value) {
      mergeValueIntoNode(node.arrayItem, item);
    }
    return;
  }

  if (typeof value === "object") {
    node.hasObject = true;
    for (const [key, val] of Object.entries(value)) {
      let child = node.fields.get(key);
      if (!child) {
        child = createEmptyNode();
        node.fields.set(key, child);
      }
      mergeValueIntoNode(child, val);
    }
  }
}

function buildSchemaNode(value: unknown): SchemaNode {
  const node = createEmptyNode();
  mergeValueIntoNode(node, value);
  return node;
}

function formatNodeType(node: SchemaNode): string {
  const parts: string[] = [...node.primitiveTypes];
  if (node.hasObject) {
    parts.push("object");
  }
  if (node.hasArray) {
    if (node.arrayItem) {
      parts.push(`array<${formatNodeType(node.arrayItem)}>`);
    } else {
      parts.push("array<unknown>");
    }
  }
  parts.sort();
  return parts.join(" | ") || "unknown";
}

function isPureObject(node: SchemaNode): boolean {
  return node.hasObject && !node.hasArray && node.primitiveTypes.size === 0;
}

function isPureArray(node: SchemaNode): boolean {
  return node.hasArray && !node.hasObject && node.primitiveTypes.size === 0;
}

function joinChildPath(parentPath: string, key: string): string {
  if (/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(key)) {
    return `${parentPath}.${key}`;
  }
  return `${parentPath}[${JSON.stringify(key)}]`;
}

function diffNodes(
  path: string,
  oldNode: SchemaNode,
  newNode: SchemaNode,
  diffs: SchemaDiffEntry[]
): void {
  if (isPureObject(oldNode) && isPureObject(newNode)) {
    const allKeys = new Set([...oldNode.fields.keys(), ...newNode.fields.keys()]);
    const sortedKeys = [...allKeys].sort((a, b) => a.localeCompare(b));

    for (const key of sortedKeys) {
      const childPath = joinChildPath(path, key);
      const oldChild = oldNode.fields.get(key);
      const newChild = newNode.fields.get(key);

      if (!oldChild && newChild) {
        diffs.push({
          path: childPath,
          kind: "added",
          newType: formatNodeType(newChild),
          newSample: newChild.sample,
        });
      } else if (oldChild && !newChild) {
        diffs.push({
          path: childPath,
          kind: "removed",
          oldType: formatNodeType(oldChild),
          oldSample: oldChild.sample,
        });
      } else if (oldChild && newChild) {
        diffNodes(childPath, oldChild, newChild, diffs);
      }
    }
    return;
  }

  if (isPureArray(oldNode) && isPureArray(newNode)) {
    if (!oldNode.arrayItem && !newNode.arrayItem) {
      return;
    }
    if (!oldNode.arrayItem || !newNode.arrayItem) {
      diffs.push({
        path,
        kind: "type_changed",
        oldType: formatNodeType(oldNode),
        newType: formatNodeType(newNode),
        oldSample: oldNode.sample,
        newSample: newNode.sample,
      });
      return;
    }

    if (
      (isPureObject(oldNode.arrayItem) && isPureObject(newNode.arrayItem)) ||
      (isPureArray(oldNode.arrayItem) && isPureArray(newNode.arrayItem))
    ) {
      diffNodes(`${path}[]`, oldNode.arrayItem, newNode.arrayItem, diffs);
      return;
    }

    const oldType = formatNodeType(oldNode);
    const newType = formatNodeType(newNode);
    if (oldType !== newType) {
      diffs.push({
        path,
        kind: "type_changed",
        oldType,
        newType,
        oldSample: oldNode.sample,
        newSample: newNode.sample,
      });
    }
    return;
  }

  const oldType = formatNodeType(oldNode);
  const newType = formatNodeType(newNode);
  if (oldType !== newType) {
    diffs.push({
      path,
      kind: "type_changed",
      oldType,
      newType,
      oldSample: oldNode.sample,
      newSample: newNode.sample,
    });
  }
}

/**
 * Recursively compares the structural schema and types of two JSON documents.
 */
export function computeJsonDiff(baselineJson: string, currentJson: string): JsonDiffResult {
  let baselineValue: unknown;
  try {
    baselineValue = JSON.parse(baselineJson);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Invalid JSON";
    return { ok: false, error: `Invalid baseline JSON: ${msg}` };
  }

  let currentValue: unknown;
  try {
    currentValue = JSON.parse(currentJson);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Invalid JSON";
    return { ok: false, error: `Invalid current JSON: ${msg}` };
  }

  const baselineSchema = buildSchemaNode(baselineValue);
  const currentSchema = buildSchemaNode(currentValue);
  const diffs: SchemaDiffEntry[] = [];

  diffNodes("$", baselineSchema, currentSchema, diffs);
  diffs.sort((a, b) => a.path.localeCompare(b.path) || a.kind.localeCompare(b.kind));

  return {
    ok: true,
    diffs,
    identical: diffs.length === 0,
  };
}
