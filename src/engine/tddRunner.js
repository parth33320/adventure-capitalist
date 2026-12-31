import { compile } from './sandbox';

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// Player code may mutate its inputs, so every run gets fresh copies. Keeps undefined values intact.
const clone = v => {
  if (Array.isArray(v)) return v.map(clone);
  if (v && typeof v === 'object') {
    const out = {};
    Object.keys(v).forEach(k => { out[k] = clone(v[k]); });
    return out;
  }
  return v;
};

// A test is { name, kind, args, expect } or { name, kind, args, check(result) -> true | string }.
// kind is one of: unit, integration, regression, security.
export function runSuite(source, entry, tests) {
  const compiled = compile(source, entry);
  if (!compiled.ok) {
    return {
      status: 'red',
      compileError: compiled.error,
      results: tests.map(t => ({ name: t.name, kind: t.kind, pass: false, message: compiled.error })),
      passed: 0,
      total: tests.length,
    };
  }
  const results = tests.map(t => {
    const args = t.makeArgs ? t.makeArgs() : clone(t.args || []);
    try {
      if (t.throws) {
        try {
          compiled.value(...args);
        } catch (e) {
          return { name: t.name, kind: t.kind, pass: true };
        }
        return { name: t.name, kind: t.kind, pass: false, message: 'Expected an error to be thrown.' };
      }
      const out = compiled.value(...args);
      if (typeof t.check === 'function') {
        const verdict = t.check(out, args);
        return verdict === true
          ? { name: t.name, kind: t.kind, pass: true }
          : { name: t.name, kind: t.kind, pass: false, message: String(verdict) };
      }
      return same(out, t.expect)
        ? { name: t.name, kind: t.kind, pass: true }
        : {
            name: t.name,
            kind: t.kind,
            pass: false,
            message: `Expected ${JSON.stringify(t.expect)} but got ${JSON.stringify(out)}`,
          };
    } catch (err) {
      return { name: t.name, kind: t.kind, pass: false, message: `${err.name}: ${err.message}` };
    }
  });
  const passed = results.filter(r => r.pass).length;
  return {
    status: passed === tests.length ? 'green' : 'red',
    results,
    passed,
    total: tests.length,
  };
}

// Fills "____" blanks in a template with answers in order.
export function fillTemplate(template, answers) {
  let i = 0;
  return template.replace(/____/g, () => {
    const a = answers[i++];
    return a === undefined || a === '' ? '____' : a;
  });
}
