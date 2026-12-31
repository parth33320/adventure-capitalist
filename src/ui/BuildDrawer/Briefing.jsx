import React from 'react';
import { Icon, Disclosure } from '../kit/ui';
import './Briefing.css';

// Question briefing: goal, terms, and Expected vs Not Expected examples. Shown before the editor.
export function Briefing({ brief, signature, debug }) {
  const { prompt, context, glossary, examples, broken, target, task } = brief;
  return (
    <section className="briefing" aria-label="Question briefing">
      <div className="b-block">
        <h4>Goal</h4>
        <p>{prompt}</p>
        {context && <p className="b-context">{context}</p>}
        {signature && <p className="b-sig mono">Function: {signature}</p>}
        {task && <p className="b-sig">Spec: {task}</p>}
      </div>

      {debug && (broken || target) && (
        <div className="b-split">
          <div className="b-red">
            <h5><Icon name="cross" size={12} /> Currently Broken (Red)</h5>
            <p>{broken}</p>
          </div>
          <div className="b-green">
            <h5><Icon name="check" size={12} /> Target Behavior (Green)</h5>
            <p>{target}</p>
          </div>
        </div>
      )}

      {glossary.length > 0 && (
        <div className="b-block">
          <Disclosure title={`Terms (${glossary.length})`} defaultOpen>
            <dl className="b-terms">
              {glossary.map(g => (
                <React.Fragment key={g.term}>
                  <dt className="mono">{g.term}</dt>
                  <dd>{g.meaning}</dd>
                </React.Fragment>
              ))}
            </dl>
          </Disclosure>
        </div>
      )}

      {examples.length > 0 && (
        <div className="b-block">
          <Disclosure title={`Examples (${examples.length})`} defaultOpen>
            <ul className="b-examples">
              {examples.map(ex => (
                <li key={ex.label + ex.input}>
                  <div className="b-label">{ex.label}</div>
                  <div className="b-call mono">{ex.input}</div>
                  <div className="b-row b-green">
                    <span className="b-tag"><Icon name="check" size={12} /> GREEN / EXPECTED</span>
                    <span className="mono b-val">{ex.expected}</span>
                  </div>
                  {ex.notExpected && (
                    <div className="b-row b-red">
                      <span className="b-tag"><Icon name="cross" size={12} /> RED / NOT EXPECTED</span>
                      <span className="mono b-val">{ex.notExpected}</span>
                    </div>
                  )}
                  {ex.why && <div className="b-why">{ex.why}</div>}
                </li>
              ))}
            </ul>
          </Disclosure>
        </div>
      )}
    </section>
  );
}
