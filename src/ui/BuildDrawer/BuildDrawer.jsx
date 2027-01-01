import React, { useState, useMemo } from 'react';
import { useDispatch, useSelector } from '../../state/StoreProvider';
import { BLUEPRINTS, getBlueprint } from '../../engine/blueprints';
import { UNITS } from '../../engine/curriculum';
import { runSuite, fillTemplate } from '../../engine/tddRunner';
import { mercyFor, clampEconomy } from '../../engine/director';
import { decreaseBalance, increaseBalance, mountFeature, recordResult, recordEdit, consumeCrateAction, upgradeMastery, tuneFeature } from '../../state/actions';
import { MASTERY, masteryMult, nextMastery, describeEffect, isHardened, slotsFor, tuneFactor, TUNE_MAX } from '../../engine/mastery';
import { sfx } from '../../utils/audio';
import { Button, Icon, Badge, ChoiceGroup, Disclosure, Stepper } from '../kit/ui';
import { PitchSheet } from './PitchSheet';
import { Briefing } from './Briefing';
import { briefingFor, signatureOf } from '../../engine/briefing';
import './BuildDrawer.css';

const LEVEL_NAMES = { 1: 'Multiple choice', 2: 'Free text', 3: 'Expanded', 4: 'Full code' };
const CRATE_CASH = 25;

function composeCode(step, input) {
  if (step.kind === 'mc' || step.kind === 'free') return fillTemplate(step.template, input.answers);
  if (step.kind === 'body') return fillTemplate(step.template, [input.text]);
  return input.text;
}

function initialInput(step) {
  if (step.kind === 'mc' || step.kind === 'free') return { answers: [] , text: '' };
  if (step.kind === 'fix') return { answers: [], text: step.template };
  return { answers: [], text: '' };
}

// Renders a template line by line. Anything after // is a muted comment. The blank marker is only
// ever replaced in the code part, never inside a comment.
function CodeView({ template, blank }) {
  let blankIndex = 0;
  return (
    <pre className="code-block">
      {template.split('\n').map((line, i) => {
        const at = line.indexOf('//');
        const code = at >= 0 ? line.slice(0, at) : line;
        const comment = at >= 0 ? line.slice(at) : '';
        const parts = code.split('____');
        return (
          <div className="code-line" key={i}>
            {parts.map((p, j) => (
              <React.Fragment key={j}>
                {p}
                {j < parts.length - 1 && blank(blankIndex++)}
              </React.Fragment>
            ))}
            {comment && <span className="code-comment">{comment}</span>}
            {!code && !comment && ' '}
          </div>
        );
      })}
    </pre>
  );
}

// Step-by-step reasoning and one card per code line. Open by default.
function LineGuide({ solutionSteps, lineNotes }) {
  return (
    <section className="line-guide" aria-label="Step-by-step and line guide">
      <Disclosure title="Step-by-step & Line Guide" defaultOpen>
        <h5 className="guide-h">How to reason toward the answer</h5>
        <ol className="solution-steps">
          {solutionSteps.map(s => <li key={s}>{s}</li>)}
        </ol>
        <h5 className="guide-h">Every line, explained</h5>
        <ul className="line-cards">
          {lineNotes.map(n => (
            <li key={n.line} className="line-card">
              <code className="line-code mono">{n.line}</code>
              <div className="line-concept">{n.concept}</div>
              <p>{n.explanation}</p>
              <div className="b-row b-green">
                <span className="b-tag"><Icon name="check" size={12} /> GREEN EXAMPLE</span>
                <span className="b-val mono">{n.greenExample}</span>
              </div>
              <div className="b-row b-red">
                <span className="b-tag"><Icon name="cross" size={12} /> RED EXAMPLE</span>
                <span className="b-val mono">{n.redExample}</span>
              </div>
            </li>
          ))}
        </ul>
      </Disclosure>
    </section>
  );
}

function Editor({ step, input, setInput, onEdit }) {
  if (step.kind === 'mc') {
    return (
      <>
        <CodeView template={step.template}
          blank={() => <span className="blank">{input.answers[0] || '____'}</span>} />
        <ChoiceGroup label="Choose the missing expression" options={step.options}
          value={input.answers[0]} onChange={v => setInput({ ...input, answers: [v] })} />
      </>
    );
  }
  if (step.kind === 'free') {
    return (
      <CodeView template={step.template}
        blank={i => (
          <input className="blank-input mono" aria-label={`Blank ${i + 1}`} spellCheck="false"
            value={input.answers[i] || ''} size={Math.max(8, (input.answers[i] || '').length + 2)}
            onChange={e => {
              const answers = [...input.answers];
              onEdit(e.target.value.length - (answers[i] || '').length);
              answers[i] = e.target.value;
              setInput({ ...input, answers });
            }} />
        )} />
    );
  }
  const parts = step.kind === 'body' ? step.template.split('____') : null;
  return (
    <>
      {parts && <pre className="code-block">{parts[0]}</pre>}
      <textarea className="code-area mono" spellCheck="false" aria-label="Code editor"
        rows={step.kind === 'body' ? 6 : 10} value={input.text}
        placeholder={step.kind === 'full' ? step.template : ''}
        onChange={e => { onEdit(e.target.value.length - input.text.length); setInput({ ...input, text: e.target.value }); }} />
      {parts && <pre className="code-block">{parts[1]}</pre>}
    </>
  );
}

// Shows the current mastery, what it is worth, and exactly what the next level adds.
function MasteryPanel({ blueprint, level, mounted, tune, onTune }) {
  const info = MASTERY[level];
  const next = nextMastery(level);
  const mult = masteryMult(level) * tuneFactor(level, tune);
  return (
    <section className="mastery" aria-label="Mastery">
      <div className="mastery-head">
        <span><Icon name="build" size={14} /> Mastery: Level {level} ({info.name})</span>
        <span className="mono">effect x{mult.toFixed(2)}</span>
        {isHardened(level) && <Badge status="hardened" />}
      </div>
      <p className="mono mastery-effect">
        {describeEffect(blueprint.effect, level, tune)}
        {mounted ? '' : ' (applies once you install it)'}
      </p>
      {slotsFor(level) > 0 && <p className="mastery-line"><Icon name="shield" size={12} /> Free build coupon: earned at Level 3. It lets you place a turret, guard, barricade or firewall for $0.</p>}
      {isHardened(level) && <p className="mastery-line"><Icon name="shield" size={12} /> Faster bounce-back if raided: a breached store earns half cash for a while before it recovers. Level 4 cuts that wait.</p>}
      {next
        ? <p className="mastery-next"><Icon name="arrow" size={12} /> {next.text}</p>
        : <p className="mastery-line"><Icon name="check" size={12} /> Full code mastery reached.</p>}
      <ol className="mastery-ladder">
        {[1, 2, 3, 4].map(l => (
          <li key={l} className={l <= level ? 'done' : ''}>
            <Icon name={l <= level ? 'check' : 'lock'} size={12} />
            <span className="mono">L{l}</span> <span>{MASTERY[l].name}: {MASTERY[l].bonus}</span>
          </li>
        ))}
      </ol>
      {isHardened(level) && mounted && (
        <div className="board-row">
          <span>Power slider (0 to 5) <span className="mono muted">unlocked at Level 4, +3% income or defense per step</span></span>
          <Stepper label="Power slider" value={tune} min={0} max={TUNE_MAX} onChange={onTune} />
        </div>
      )}
      {!isHardened(level) && <p className="muted">Easy-mode retries and bonus quizzes do not boost this card's bonus. Beat the harder level cleanly to raise it.</p>}
    </section>
  );
}
function Slice({ blueprint, onBack }) {
  const dispatch = useDispatch();
  const balance = useSelector(s => s.balance.amount);
  const mounted = useSelector(s => s.features.mounted[blueprint.id]);
  const verified = useSelector(s => (s.features.verified || {})[blueprint.id]);
  const memory = useSelector(s => s.learning.memory);
  const [stepIdx, setStepIdx] = useState(0);
  const [inputs, setInputs] = useState({});
  const [mode, setMode] = useState('main');
  const [result, setResult] = useState(null);
  const [notice, setNotice] = useState('');
  const [usedStepDown, setUsedStepDown] = useState(false);
  // What was actually run, so explanations match the attempt even if the choice changes afterward.
  const [ran, setRan] = useState({ answers: [] });

  const isTransfer = mode === 'transfer';
  const step = isTransfer
    ? {
      level: 2, kind: 'free', template: blueprint.transfer.template,
      lineNotes: blueprint.transfer.lineNotes, solutionSteps: blueprint.transfer.solutionSteps,
    }
    : blueprint.steps[stepIdx];
  const entry = isTransfer ? blueprint.transfer.entry : blueprint.entry;
  const tests = isTransfer ? blueprint.transfer.tests : blueprint.tests;
  const key = `${mode}:${stepIdx}`;
  const input = inputs[key] || initialInput(step);
  const setInput = v => setInputs({ ...inputs, [key]: v });
  const head = isTransfer ? blueprint.transfer : blueprint;
  const brief = briefingFor(head, entry, tests);
  const concept = isTransfer ? `${blueprint.concept}:transfer` : blueprint.concept;
  const mercy = mercyFor(memory, concept, blueprint.hints);

  const run = () => {
    const code = composeCode(step, input);
    const r = runSuite(code, entry, tests);
    setRan({ answers: [...input.answers] });
    setResult(r);
    setNotice('');
    const pass = r.status === 'green';
    dispatch(recordResult({
      conceptId: concept, pass, level: step.level, usedReveal: false, usedStepDown,
      isDebug: !!blueprint.debug, isTransfer,
    }));
    // Mastery counts only independent passes: not after a step-down, and never on a transfer check.
    if (pass && !isTransfer && !usedStepDown) dispatch(upgradeMastery(blueprint.id, step.level));
    if (pass) sfx.pass(); else sfx.fail();
  };

  const mount = () => {
    const effect = blueprint.effect;
    let applied = effect;
    if (effect.kind === 'passive') {
      const c = clampEconomy({ cost: effect.cost, incomePerSec: effect.perSec }, 1);
      applied = { ...effect, perSec: c.incomePerSec };
    }
    if (effect.cost) dispatch(decreaseBalance(effect.cost));
    dispatch(mountFeature(blueprint.id, applied));
    sfx.pass();
  };

  const green = result && result.status === 'green';
  const ranOption = step.kind === 'mc' ? ran.answers[0] : null;
  const kindCounts = result
    ? result.results.reduce((acc, t) => ({ ...acc, [t.kind]: (acc[t.kind] || 0) + 1 }), {})
    : {};
  let mountLock = '';
  if (mounted) mountLock = 'Already installed in your game.';
  else if (!green) mountLock = 'Turn every test green to unlock installing.';
  else if (blueprint.effect.cost > balance) mountLock = `Needs $${blueprint.effect.cost} to install. You have $${Math.floor(balance)}.`;

  return (
    <div className="slice">
      <button type="button" className="link-back" onClick={onBack}><Icon name="arrow" size={12} /> All slices</button>
      <h3>{head.title}</h3>
      <p className="muted">{head.summary}</p>

      {!isTransfer && (
        <MasteryPanel blueprint={blueprint} level={mounted ? (mounted.mastery || 1) : (verified || 1)}
          mounted={!!mounted} tune={mounted ? (mounted.tune || 0) : 0}
          onTune={v => dispatch(tuneFeature(blueprint.id, v))} />
      )}

      {!blueprint.debug && !isTransfer && (
        <div className="ladder" role="tablist" aria-label="Faded repetition ladder">
          {blueprint.steps.map((s, i) => (
            <button key={s.level} type="button" role="tab" aria-selected={i === stepIdx}
              className={'ui-tab' + (i === stepIdx ? ' active' : '')}
              onClick={() => { setStepIdx(i); setResult(null); }}>
              <span className="mono">{s.level}</span> {LEVEL_NAMES[s.level]}
            </button>
          ))}
        </div>
      )}
      {blueprint.debug && <p className="debug-tag"><Icon name="wrench" size={14} /> Debug slice: the code below is Red. Fix it.</p>}
      {isTransfer && <p className="debug-tag"><Icon name="flask" size={14} /> Bonus check (same idea, new story): the same skill with new names.</p>}

      <Briefing brief={brief} signature={signatureOf(isTransfer ? head.template : (blueprint.steps.find(s => /function/.test(s.template)) || step).template)} debug={!!blueprint.debug && !isTransfer} />

      <Editor step={step} input={input} setInput={setInput}
        onEdit={d => dispatch(recordEdit(Math.abs(d)))} />

      {step.lineNotes && step.solutionSteps && (
        <LineGuide solutionSteps={step.solutionSteps} lineNotes={step.lineNotes} />
      )}

      <div className="actions">
        <Button variant="accent" onClick={run}>Run tests</Button>
        {!isTransfer && (
          <Button variant="primary" locked={!!mountLock} reason={mountLock} onBlocked={setNotice} onClick={mount}>
            {mounted ? 'Installed' : 'Install upgrade'}
          </Button>
        )}
        {!isTransfer && !mounted && <span className="muted install-hint">Turns this code on inside your live game.</span>}
        {isTransfer && <Button onClick={() => { setMode('main'); setResult(null); }}>Back to slice</Button>}
      </div>
      <div className="notice" role="status">{notice}</div>

      {result && (
        <div className={'results ' + result.status} aria-live="polite">
          <div className="results-head">
            <Badge status={result.status} />
            <span className="mono">{result.passed}/{result.total} passing</span>
          </div>
          {result.compileError && <p className="err">{result.compileError}</p>}
          {result.status === 'red' && step.optionNotes && ranOption && step.optionNotes[ranOption] && (
            <div className="why-failed" role="note">
              <h5><Icon name="cross" size={12} /> Why your choice failed</h5>
              <code className="mono why-code">{ranOption}</code>
              <p>{step.optionNotes[ranOption]}</p>
            </div>
          )}
          <ul>
            {result.results.map(t => (
              <li key={t.name} className={t.pass ? 'pass' : 'fail'}>
                <Icon name={t.pass ? 'check' : 'cross'} size={12} />
                <span className="kind mono">{t.kind}</span> {t.name}
                {!t.pass && t.message && <div className="msg">{t.message}</div>}
              </li>
            ))}
          </ul>
        </div>
      )}

      {green && step.lineNotes && (
        <section className="walkthrough" aria-label="Annotated solution walkthrough">
          <h4><Icon name="check" size={14} /> Annotated Solution Walkthrough</h4>
          <CodeView template={step.template}
            blank={i => <span className="blank solved">{ran.answers[i]}</span>} />
          {step.optionNotes && ranOption && (
            <p className="walk-note">{step.optionNotes[ranOption]}</p>
          )}
          <p className="mono walk-tally">
            Passed {result.passed} of {result.total} tests: {Object.entries(kindCounts).map(([k, n]) => `${n} ${k}`).join(', ')}.
          </p>
          {step.optionNotes && (
            <>
              <h5 className="guide-h">Why the other options fail</h5>
              <ul className="other-options">
                {step.options.filter(o => o !== ranOption).map(o => (
                  <li key={o}>
                    <code className="mono">{o}</code>
                    <p>{step.optionNotes[o]}</p>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      )}

      {mercy.hint && result && result.status === 'red' && (
        <p className="hint"><Icon name="hint" size={14} /> Hint: {mercy.hint}</p>
      )}
      {mercy.offerStepDown && result && result.status === 'red' && (
        <div className="mercy">
          {stepIdx > 0 && !isTransfer && !blueprint.debug && (
            <Button onClick={() => { setStepIdx(stepIdx - 1); setUsedStepDown(true); setResult(null); }}>
              Step down one tier (reduced credit)
            </Button>
          )}
          <Button locked={!mercy.crate} reason="Today's relief crates are used up." onBlocked={setNotice}
            onClick={() => { dispatch(increaseBalance(CRATE_CASH)); dispatch(consumeCrateAction()); sfx.cash(); }}>
            Claim relief crate (${CRATE_CASH})
          </Button>
        </div>
      )}

      {green && !isTransfer && blueprint.transfer && (
        <Button variant="accent" onClick={() => { setMode('transfer'); setResult(null); }}>
          Take the Bonus Check (same idea, new story)
        </Button>
      )}
      {isTransfer && green && <p className="ok"><Icon name="check" size={14} /> Bonus check recorded.</p>}
    </div>
  );
}

export function BuildDrawer({ initialId, onClose }) {
  const [tab, setTab] = useState('slices');
  const [selectedId, setSelectedId] = useState(initialId || null);
  const mounted = useSelector(s => s.features.mounted);
  const proof = useSelector(s => s.learning.proof);
  const selected = selectedId ? getBlueprint(selectedId) : null;
  const sorted = useMemo(() => BLUEPRINTS, []);

  return (
    <aside className="build-drawer" role="dialog" aria-label="Build drawer">
      <header>
        <h2>Build</h2>
        <button type="button" className="drawer-close" aria-label="Close build drawer" onClick={onClose}>
          <Icon name="close" />
        </button>
      </header>
      <nav className="drawer-tabs">
        <button type="button" className={'ui-tab' + (tab === 'slices' ? ' active' : '')} onClick={() => setTab('slices')}>
          <Icon name="build" size={14} /> Slices
        </button>
        <button type="button" className={'ui-tab' + (tab === 'pitch' ? ' active' : '')} onClick={() => setTab('pitch')}>
          <Icon name="flask" size={14} /> R&amp;D Pitch {proof.ticketHeld && <span className="dot" title="Ticket ready" />}
        </button>
      </nav>
      <div className="drawer-body">
        {tab === 'pitch' && <PitchSheet />}
        {tab === 'slices' && selected && (
          <Slice key={selected.id} blueprint={selected} onBack={() => setSelectedId(null)} />
        )}
        {tab === 'slices' && !selected && (
          <div>
            {UNITS.map(u => {
              const slices = sorted.filter(b => b.unit === `web103-u${u.n}`);
              const done = slices.filter(b => mounted[b.id]).length;
              return (
                <section key={u.n} className="unit-group">
                  <h3 className="unit-title">Unit {u.n}: {u.title} <span className="mono muted">{done}/{slices.length}</span></h3>
                  <p className="muted unit-work">{u.work}</p>
                  <ul className="slice-list">
                    {slices.map(b => (
                      <li key={b.id}>
                        <button type="button" onClick={() => setSelectedId(b.id)}>
                          <span className="slice-title">{b.title}</span>
                          <span className="slice-meta mono">{b.niche}{b.debug ? ' / debug' : ''}{b.effect.kind === 'security' ? ' / security' : ''}</span>
                          <Badge status={mounted[b.id] ? 'mounted' : 'idle'} />
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              );
            })}
          </div>
        )}
      </div>
    </aside>
  );
}
