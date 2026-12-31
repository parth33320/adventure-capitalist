// Helpers for the question briefing: signatures, parameters, fallback examples.

export const paramsOf = template => {
  const m = String(template || '').match(/function\s+[\w$]+\s*\(([^)]*)\)/);
  if (!m) return [];
  return m[1].split(',').map(s => s.trim()).filter(Boolean);
};

export const signatureOf = template => {
  const m = String(template || '').match(/function\s+([\w$]+\s*\([^)]*\))/);
  return m ? m[1].replace(/\s+/g, ' ') : '';
};

const show = v => (v === undefined ? 'undefined' : JSON.stringify(v));

// Fallback rows built from plain tests. Tests that use makeArgs, check or throws are skipped.
export function deriveExamples(tests, entry) {
  return (tests || [])
    .filter(t => Array.isArray(t.args) && 'expect' in t && !t.makeArgs && !t.check && !t.throws)
    .map(t => ({
      label: t.name,
      input: `${entry}(${t.args.map(show).join(', ')})`,
      expected: show(t.expect),
      notExpected: '',
      why: '',
    }));
}

// Resolves what the briefing should show for a blueprint or a transfer block.
export function briefingFor(item, entry, tests) {
  const examples = item.examples && item.examples.length ? item.examples : deriveExamples(tests, entry);
  return {
    prompt: item.prompt || item.task || item.summary || '',
    context: item.context || '',
    glossary: item.glossary || [],
    examples,
    task: item.task ? String(item.task).replace(/^\/\/\s*/, '') : '',
    broken: item.broken || '',
    target: item.target || '',
  };
}

// Appends each line's short comment as an inline // comment. Brace-only lines are left alone.
// Comments never contain the blank marker, so fillTemplate keeps working.
export const annotateTemplate = (template, lines) =>
  String(template).split('\n').map(l => {
    const note = lines.find(n => n.line === l.trim());
    return note && note.comment ? `${l}  // ${note.comment}` : l;
  }).join('\n');

// Strips an inline comment and returns the code part, trimmed.
export const codeOf = line => {
  const i = line.indexOf('//');
  return (i >= 0 ? line.slice(0, i) : line).trim();
};
