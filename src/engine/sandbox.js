// In-browser evaluator for player-written code.
// This is a guard against accidents and casual abuse (static denylist plus shadowed globals).
// It is NOT a hard security boundary; player code only ever runs in the player's own tab.

const BANNED = [
  'window', 'document', 'globalThis', 'self', 'top', 'parent', 'frames',
  'fetch', 'XMLHttpRequest', 'WebSocket', 'EventSource', 'navigator',
  'localStorage', 'sessionStorage', 'indexedDB', 'Worker', 'SharedWorker',
  'postMessage', 'importScripts', 'import', 'require', 'process', 'eval',
  'Function', 'constructor', '__proto__', 'prototype', 'setTimeout',
  'setInterval', 'Reflect', 'Proxy', 'AsyncFunction', 'GeneratorFunction',
];

const BANNED_RE = new RegExp('(^|[^\\w$])(' + BANNED.join('|') + ')($|[^\\w$])');
const MAX_SOURCE_LENGTH = 8000;

// Names shadowed as parameters so player code sees them as undefined.
const SHADOWED = [
  'window', 'document', 'globalThis', 'self', 'top', 'parent', 'frames',
  'fetch', 'XMLHttpRequest', 'WebSocket', 'EventSource', 'navigator',
  'localStorage', 'sessionStorage', 'indexedDB', 'Worker', 'SharedWorker',
  'postMessage', 'importScripts', 'require', 'process', 'setTimeout',
  'setInterval', 'Reflect', 'Proxy',
];

export function checkSource(source) {
  if (typeof source !== 'string' || !source.trim()) {
    return { ok: false, reason: 'No code to run yet.' };
  }
  if (source.length > MAX_SOURCE_LENGTH) {
    return { ok: false, reason: 'Code is too long for the sandbox.' };
  }
  const stripped = source
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/.*$/gm, '');
  const hit = stripped.match(BANNED_RE);
  if (hit) {
    return { ok: false, reason: `"${hit[2]}" is not available in the build sandbox.` };
  }
  if (/\b(while\s*\(\s*(true|1)\s*\)|for\s*\(\s*;\s*;\s*\))/.test(stripped)) {
    return { ok: false, reason: 'Unbounded loops are blocked in the build sandbox.' };
  }
  return { ok: true };
}

// Compiles `source` and returns the value bound to `entry` (usually a function).
export function compile(source, entry) {
  const check = checkSource(source);
  if (!check.ok) {
    return { ok: false, error: check.reason };
  }
  try {
    const body = `"use strict";\n${source}\n;return (typeof ${entry} !== "undefined") ? ${entry} : undefined;`;
    // eslint-disable-next-line no-new-func
    const factory = new Function(...SHADOWED, body);
    const value = factory(...SHADOWED.map(() => undefined));
    if (value === undefined) {
      return { ok: false, error: `Define "${entry}" so the tests can find it.` };
    }
    return { ok: true, value };
  } catch (err) {
    return { ok: false, error: `${err.name}: ${err.message}` };
  }
}
