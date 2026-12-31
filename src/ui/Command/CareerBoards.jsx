import React, { useState } from 'react';
import {
  SPRINT, RELEASE, ROADMAP, CAPITAL, CAREER_BRIEFS, checkSprint, checkRelease, checkRoadmap, checkCapital, checkPitch,
} from '../../engine/career';
import { Button, ChoiceGroup, Stepper, Icon, Disclosure } from '../kit/ui';

function Result({ r }) {
  if (!r) return <div className="notice" role="status" />;
  return (
    <div className={'notice ' + (r.pass ? 'ok' : 'bad')} role="status">
      <Icon name={r.pass ? 'check' : 'cross'} size={14} /> {r.message}
    </div>
  );
}

// Goal, how it is checked, terms, and one passing and one failing example.
export function BoardBrief({ rank }) {
  const b = CAREER_BRIEFS[rank];
  if (!b) return null;
  return (
    <section className="briefing" aria-label="Board briefing">
      <div className="b-block"><h4>Goal</h4><p>{b.goal}</p>
        <h4>How it is checked</h4><p>{b.rule}</p></div>
      <div className="b-block"><Disclosure title={`Terms (${b.glossary.length})`}>
        <dl className="b-terms">{b.glossary.map(g => (<React.Fragment key={g.term}><dt className="mono">{g.term}</dt><dd>{g.meaning}</dd></React.Fragment>))}</dl>
      </Disclosure></div>
      <div className="b-block"><ul className="b-examples">
        <li><div className="b-row b-green"><span className="b-tag"><Icon name="check" size={12} /> PASS EXAMPLE</span><span className="b-val">{b.pass.text}</span></div>
          <div className="b-row b-red"><span className="b-tag"><Icon name="cross" size={12} /> FAIL EXAMPLE</span><span className="b-val">{b.fail.text}</span></div></li>
      </ul></div>
    </section>
  );
}

function Sprint({ onCheck, result }) {
  const [picks, setPicks] = useState([]);
  const toggle = id => setPicks(p => (p.includes(id) ? p.filter(x => x !== id) : [...p, id]));
  const effort = SPRINT.tasks.filter(t => picks.includes(t.id)).reduce((s, t) => s + t.effort, 0);
  return (
    <>
      <p className="mono">Capacity {effort} / {SPRINT.capacity}</p>
      <div className="ui-choices">
        {SPRINT.tasks.map(t => (
          <button key={t.id} type="button" aria-pressed={picks.includes(t.id)}
            className={'ui-choice' + (picks.includes(t.id) ? ' selected' : '')} onClick={() => toggle(t.id)}>
            <span className="ui-choice-mark">{picks.includes(t.id) ? <Icon name="check" size={12} /> : null}</span>
            <span>{t.name} <span className="mono muted">value {t.value}, effort {t.effort}</span></span>
          </button>
        ))}
      </div>
      <Button variant="accent" onClick={() => onCheck(checkSprint(picks))}>Commit sprint</Button>
      <Result r={result} />
    </>
  );
}

function Release({ onCheck, result }) {
  const [order, setOrder] = useState([]);
  return (
    <>
      <p className="muted">Click items in the order they should ship.</p>
      <div className="ui-choices">
        {RELEASE.items.map(i => (
          <button key={i.id} type="button" disabled={order.includes(i.id)} className="ui-choice"
            onClick={() => setOrder([...order, i.id])}>
            <span className="mono">{order.includes(i.id) ? order.indexOf(i.id) + 1 : '-'}</span>
            <span>{i.name} <span className="mono muted">needs: {i.deps.length ? i.deps.map(d => RELEASE.items.find(x => x.id === d).name).join(', ') : 'nothing'}</span></span>
          </button>
        ))}
      </div>
      <div className="actions">
        <Button onClick={() => setOrder([])}>Reset order</Button>
        <Button variant="accent" onClick={() => onCheck(checkRelease(order))}>Cut the release</Button>
      </div>
      <Result r={result} />
    </>
  );
}

function Roadmap({ onCheck, result }) {
  const [assign, setAssign] = useState({});
  const check = checkRoadmap(assign);
  return (
    <>
      {ROADMAP.projects.map(p => (
        <div key={p.id} className="board-row">
          <span>{p.name} <span className="mono muted">effort {p.effort}</span></span>
          <ChoiceGroup label={`Team for ${p.name}`} options={ROADMAP.teams.map(t => ({ value: t.id, label: `${t.name} (capacity ${t.capacity})` }))}
            value={assign[p.id]} onChange={v => setAssign({ ...assign, [p.id]: v })} />
        </div>
      ))}
      <p className="mono">{ROADMAP.teams.map(t => `${t.name} ${check.load[t.id]}/${t.capacity}`).join('  |  ')}</p>
      <Button variant="accent" onClick={() => onCheck(check)}>Lock roadmap</Button>
      <Result r={result} />
    </>
  );
}

function Capital({ onCheck, result }) {
  const [alloc, setAlloc] = useState({});
  const total = CAPITAL.options.reduce((s, o) => s + (alloc[o.id] || 0), 0);
  return (
    <>
      <p className="mono">Allocated {total} / {CAPITAL.budget}. Target return {CAPITAL.minReturn * 100}%, risk cap {CAPITAL.maxRisk}.</p>
      {CAPITAL.options.map(o => (
        <div key={o.id} className="board-row">
          <span>{o.name} <span className="mono muted">return {o.ret * 100}%, risk {o.risk}</span></span>
          <Stepper label={o.name} value={(alloc[o.id] || 0) / 10} max={10}
            onChange={v => setAlloc({ ...alloc, [o.id]: v * 10 })} />
        </div>
      ))}
      <Button variant="accent" onClick={() => onCheck(checkCapital(alloc))}>Submit allocation</Button>
      <Result r={result} />
    </>
  );
}

function Pitch({ onCheck, result }) {
  const [ask, setAsk] = useState(4);
  const [equity, setEquity] = useState(4);
  const a = ask * 100000;
  const e = equity * 5;
  return (
    <>
      <div className="board-row"><span>Ask <span className="mono">${a.toLocaleString()}</span></span>
        <Stepper label="Ask in hundred thousands" value={ask} min={0} max={40} onChange={setAsk} /></div>
      <div className="board-row"><span>Equity <span className="mono">{e}%</span></span>
        <Stepper label="Equity in 5 percent steps" value={equity} min={0} max={14} onChange={setEquity} /></div>
      <Button variant="accent" onClick={() => onCheck(checkPitch({ ask: a, equityPct: e }))}>Pitch the board</Button>
      <Result r={result} />
    </>
  );
}

const WITH_BRIEF = [null, Sprint, Release, Roadmap, Capital, Pitch].map((Board, rank) => (Board ? function Briefed(props) {
  return (<><BoardBrief rank={rank} /><Board {...props} /></>);
} : null));

export const BOARDS = WITH_BRIEF;
