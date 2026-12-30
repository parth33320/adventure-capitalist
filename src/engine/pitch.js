// Player R&D pitches: sanitizing, clustering, and the Proof-of-Learning gate. All local.

const CHEAT = /(infinite|unlimited|free money|max money|999999|cheat|hack|god ?mode|set (my )?(cash|balance)|ignore (all |the )?(previous|above)|system prompt|you are now)/i;
const PROFANITY = /\b(fuck|shit|bitch|asshole|cunt|nigg\w*)\b/i;

export function sanitizePitch(text) {
  const clean = String(text || '').replace(/[<>`]/g, '').replace(/\s+/g, ' ').trim();
  if (clean.length < 20) return { ok: false, reason: 'Describe the idea in at least 20 characters.' };
  if (clean.length > 400) return { ok: false, reason: 'Keep the pitch under 400 characters.' };
  if (PROFANITY.test(clean)) return { ok: false, reason: 'Please remove profanity.' };
  if (CHEAT.test(clean)) return { ok: false, reason: 'Pitches cannot ask for cheats or instruction changes.' };
  return { ok: true, text: clean };
}

const STOP = new Set(['the', 'a', 'an', 'and', 'or', 'to', 'of', 'for', 'in', 'on', 'with', 'that', 'it', 'is', 'my', 'add']);
const tokens = s => new Set(s.toLowerCase().split(/[^a-z0-9]+/).filter(w => w && !STOP.has(w)));

export function similarity(a, b) {
  const A = tokens(a);
  const B = tokens(b);
  if (!A.size || !B.size) return 0;
  let inter = 0;
  A.forEach(w => { if (B.has(w)) inter++; });
  return inter / (A.size + B.size - inter);
}

// Groups similar pitches; the biggest cluster wins the daily batch.
export function clusterPitches(pitches, threshold = 0.4) {
  const clusters = [];
  pitches.forEach(p => {
    const home = clusters.find(c => similarity(c.text, p.text) >= threshold);
    if (home) home.votes += 1 + (p.votes || 0);
    else clusters.push({ text: p.text, niche: p.niche, votes: 1 + (p.votes || 0), authors: [] });
    (home || clusters[clusters.length - 1]).authors.push(p.author);
  });
  return clusters.sort((a, b) => b.votes - a.votes);
}

// Offline template matcher: build today without spending a ticket.
export const TEMPLATES = [
  { id: 'tower_weapon', keywords: ['tower', 'weapon', 'turret', 'damage'] },
  { id: 'garment_affix', keywords: ['garment', 'affix', 'armor', 'gear', 'fabric'] },
  { id: 'income_multiplier', keywords: ['multiplier', 'income', 'boost', 'profit'] },
  { id: 'defense_rule', keywords: ['defense', 'shield', 'firewall', 'raid'] },
];

export function matchTemplate(text) {
  const t = tokens(text);
  let best = null;
  TEMPLATES.forEach(tpl => {
    const hits = tpl.keywords.filter(k => t.has(k)).length;
    if (hits && (!best || hits > best.hits)) best = { id: tpl.id, hits };
  });
  return best ? best.id : null;
}

export const emptyProof = () => ({
  step2Pass: false,
  usedReveal: false,
  usedMercyStepDown: false,
  transferPass: false,
  debugCatch: false,
  editEvents: [],
  ticketDay: null,
  ticketHeld: false,
});

// Edit pacing: reject instant paste dumps and spam retries.
export function plausiblePacing(edits) {
  if (edits.length < 3) return false;
  const spanMs = edits[edits.length - 1].t - edits[0].t;
  const maxChunk = Math.max(...edits.map(e => e.chars));
  const totalChars = edits.reduce((s, e) => s + e.chars, 0);
  if (maxChunk > 120 && maxChunk / totalChars > 0.8) return false;
  if (spanMs < 3000) return false;
  return true;
}

export function ticketStatus(proof, today) {
  const missing = [];
  if (!proof.step2Pass || proof.usedReveal || proof.usedMercyStepDown) {
    missing.push('Pass a Step 2 or higher slice on your own, with no solution reveal or step-down.');
  }
  if (!proof.transferPass) missing.push('Pass a Transfer Check (same concept, new names).');
  if (!proof.debugCatch) missing.push('Fix one Red-to-Green debug or security flaw.');
  if (!plausiblePacing(proof.editEvents)) missing.push('Edit pacing looks like a paste or spam retry.');
  if (proof.ticketHeld) missing.push('You already hold an unspent ticket.');
  if (proof.ticketDay === today) missing.push('Today\'s ticket is already earned.');
  return { eligible: missing.length === 0, missing };
}

export function awardTicket(proof, today) {
  const s = ticketStatus(proof, today);
  return s.eligible ? { ...proof, ticketHeld: true, ticketDay: today } : proof;
}
