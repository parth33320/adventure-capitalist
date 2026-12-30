#!/usr/bin/env node
// Daily blueprint job. Runs in GitHub Actions, never in the player's browser.
// Reads GEMINI_API_KEY from the environment (a GitHub Actions secret). Writes a candidate card
// to blueprints/drops/ for owner review. It never touches the live game code.
const fs = require('fs');
const path = require('path');
const { validateCard, buildPrompt, extractJson } = require('./dailyLib');

const ROOT = path.join(__dirname, '..');
const QUEUE = path.join(ROOT, 'pitches', 'queue.json');
const DROPS = path.join(ROOT, 'blueprints', 'drops');
const MODEL = process.env.GEMINI_MODEL || 'gemini-2.0-flash';

async function callGemini(prompt) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error('GEMINI_API_KEY is not set');
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.4, responseMimeType: 'application/json' },
    }),
  });
  if (!res.ok) throw new Error(`Gemini request failed with status ${res.status}`);
  const data = await res.json();
  return data.candidates[0].content.parts[0].text;
}

function topPitch() {
  if (!fs.existsSync(QUEUE)) return null;
  const queue = JSON.parse(fs.readFileSync(QUEUE, 'utf8'));
  const open = queue.filter(p => p.status === 'queued');
  open.sort((a, b) => (b.votes || 1) - (a.votes || 1));
  return open[0] || null;
}

async function main() {
  fs.mkdirSync(DROPS, { recursive: true });
  const existing = fs.readdirSync(DROPS).map(f => f.replace(/\.json$/, ''));
  const pitch = topPitch();
  const idea = pitch ? pitch.text : 'Propose one new small feature that teaches input validation or authorization for any business niche.';
  const raw = await callGemini(buildPrompt(idea, existing));
  const card = extractJson(raw);
  const verdict = validateCard(card);
  const day = new Date().toISOString().slice(0, 10);
  const out = { ...card, origin: pitch ? 'player-custom' : 'daily-gemini', date: day, validation: verdict };
  fs.writeFileSync(path.join(DROPS, `${card.id || 'invalid_' + day}.json`), JSON.stringify(out, null, 2));
  console.log(verdict.ok ? `Card ${card.id} passed the safety gate.` : `Card failed the gate: ${verdict.errors.join('; ')}`);
  if (!verdict.ok) process.exitCode = 1;
}

main().catch(err => { console.error(err.message); process.exit(1); });
