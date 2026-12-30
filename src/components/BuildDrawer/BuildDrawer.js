import React, { useState, useMemo } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { BLUEPRINTS, getBlueprint } from '../../engine/blueprints';
import { UNITS } from '../../engine/curriculum';
import { runSuite, fillTemplate } from '../../engine/tddRunner';
import { mercyFor, clampEconomy } from '../../engine/director';
import { decreaseBalance, increaseBalance, mountFeature, recordResult, recordEdit, consumeCrateAction } from '../../redux/actions';
import { sfx } from '../../utils/audio';
import { Button, Icon, Badge, ChoiceGroup } from '../ui/ui';
import { PitchSheet } from './PitchSheet';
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

function Editor({ step, input, setInput, onEdit }) {
  if (step.kind === 'mc') {
    const parts = step.template.split('____');
    return (
      <>
        <pre className="code-block">{parts[0]}<span className="blank">{input.answers[0] || '____'}</span>{parts[1]}</pre>
        <ChoiceGroup label="Choose the missing expression" options={step.options}
          value={input.answers[0]} onChange={v => setInput({ ...input, answers: [v] })} />
      </>
    );
  }
  if (step.kind === 'free') {
    const parts = step.template.split('____');
    return (
      <pre className="code-block">
        {parts.map((p, i) => (
          <React.Fragment key={i}>
            {p}
            {i < parts.length - 1 && (
              <input className="blank-input mono" aria-label={`Blank ${i + 1}`} spellCheck="false"
                value={input.answers[i] || ''} size={Math.max(8, (input.answers[i] || '').length + 2)}
                onChange={e => {
                  const answers = [...input.answers];
                  onEdit(e.target.value.length - (answers[i] || '').length);
                  answers[i] = e.target.value;
                  setInput({ ...input, answers });
                }} />
            )}
          </React.Fragment>
        ))}
      </pre>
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

function Slice({ blueprint, onBack }) {
  const dispatch = useDispatch();
  const balance = useSelector(s => s.balance.amount);
  const mounted = useSelector(s => s.features.mounted[blueprint.id]);
  const memory = useSelector(s => s.learning.memory);
  const [stepIdx, setStepIdx] = useState(0);
  const [inputs, setInputs] = useState({});
  const [mode, setMode] = useState('main');
  const [result, setResult] = useState(null);
  const [notice, setNotice] = useState('');
  const [usedStepDown, setUsedStepDown] = useState(false);

  const isTransfer = mode === 'transfer';
  const step = isTransfer
    ? { level: 2, kind: 'free', template: blueprint.transfer.template }
    : blueprint.steps[stepIdx];
  const entry = isTransfer ? blueprint.transfer.entry : blueprint.entry;
  const tests = isTransfer ? blueprint.transfer.tests : blueprint.tests;
  const key = `${mode}:${stepIdx}`;
  const input = inputs[key] || initialInput(step);
  const setInput = v => setInputs({ ...inputs, [key]: v });
  const concept = isTransfer ? `${blueprint.concept}:transfer` : blueprint.concept;
  const mercy = mercyFor(memory, concept, blueprint.hints);

  const run = () => {
    const code = composeCode(step, input);
    const r = runSuite(code, entry, tests);
    setResult(r);
    setNotice('');
    const pass = r.status === 'green';
    dispatch(recordResult({
      conceptId: concept, pass, level: step.level, usedReveal: false, usedStepDown,
      isDebug: !!blueprint.debug, isTransfer,
    }));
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
  let mountLock = '';
  if (mounted) mountLock = 'Already mounted on your map.';
  else if (!green) mountLock = 'Turn every test green to unlock mounting.';
  else if (blueprint.effect.cost > balance) mountLock = `Needs $${blueprint.effect.cost} to mount. You have $${Math.floor(balance)}.`;

  return (
    <div className="slice">
      <button type="button" className="link-back" onClick={onBack}><Icon name="arrow" size={12} /> All slices</button>
      <h3>{blueprint.title}</h3>
      <p className="muted">{blueprint.summary}</p>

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
      {isTransfer && <p className="debug-tag"><Icon name="flask" size={14} /> Transfer check: same idea, new names.</p>}

      <Editor step={step} input={input} setInput={setInput}
        onEdit={d => dispatch(recordEdit(Math.abs(d)))} />

      <div className="actions">
        <Button variant="accent" onClick={run}>Run tests</Button>
        {!isTransfer && (
          <Button variant="primary" locked={!!mountLock} reason={mountLock} onBlocked={setNotice} onClick={mount}>
            {mounted ? 'Mounted' : 'Live mount'}
          </Button>
        )}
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
          Take the Transfer Check
        </Button>
      )}
      {isTransfer && green && <p className="ok"><Icon name="check" size={14} /> Transfer check recorded.</p>}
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
