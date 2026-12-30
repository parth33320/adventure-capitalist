import React, { useState, useEffect } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { Business } from './components/Business';
import { Managers } from './components/Managers';
import { AwayEarningModal } from './components/AwayEarningModal';
import { GuideModal } from './components/GuideModal';
import { BuildDrawer } from './components/BuildDrawer/BuildDrawer';
import { Button, Icon, Toggle, Stepper } from './components/ui/ui';
import { objectToList } from './utils/game';
import { getMultiplier, getPassivePerSec } from './redux/reducers/features';
import { increaseBalance, accrueAction } from './redux/actions';
import { CommandSheet } from './components/Command/CommandSheet';
import { TerritoryMap } from './components/Command/TerritoryMap';
import { rankPerk } from './engine/career';
import { BLUEPRINTS } from './engine/blueprints';
import { nextNudge } from './engine/director';
import { getAudioSettings, setAudioSettings } from './utils/audio';
import './App.css';

function App() {
  const dispatch = useDispatch();
  const balance = useSelector(state => state.balance);
  const businesses = useSelector(state => state.businesses);
  const awayEarning = useSelector(state => state.awayEarning);
  const features = useSelector(state => state.features);
  const empire = useSelector(state => state.empire);
  const [awayEarningShow, setAwayEarningShow] = useState(false);
  const [guideModalShow, setGuideModalShow] = useState(false);
  const [drawer, setDrawer] = useState({ open: false, id: null });
  const [commandOpen, setCommandOpen] = useState(false);
  const [audio, setAudio] = useState(getAudioSettings());

  const passive = getPassivePerSec(features);
  const mountedIds = Object.keys(features.mounted);
  const unbuilt = BLUEPRINTS.filter(b => !mountedIds.includes(b.id)).map(b => b.id);
  const nudge = nextNudge({ unbuiltBaseline: unbuilt });

  useEffect(() => {
    if (awayEarning && awayEarning.amount) {
      setAwayEarningShow(true);
    }
  }, [awayEarning]);

  useEffect(() => {
    if (!balance.amount) {
      setGuideModalShow(true);
    }
  }, [balance]);

  // Passive income from mounted features, once per second.
  useEffect(() => {
    if (!passive) return undefined;
    const t = setInterval(() => dispatch(increaseBalance(passive)), 1000);
    return () => clearInterval(t);
  }, [passive, dispatch]);

  // Debt interest compounds every 10 seconds.
  useEffect(() => {
    if (empire.debt <= 0) return undefined;
    const t = setInterval(() => dispatch(accrueAction(10)), 10000);
    return () => clearInterval(t);
  }, [empire.debt > 0, dispatch]); // eslint-disable-line

  // Pending raids open the command sheet so the player can defend.
  useEffect(() => { if (empire.pendingRaid) setCommandOpen(true); }, [empire.pendingRaid]);

  const incomeShare = (empire.equityOwned / 100) * rankPerk(empire.rank) * (empire.burstUntil > Date.now() ? 1.5 : 1);

  const updateAudio = patch => {
    setAudioSettings(patch);
    setAudio(getAudioSettings());
  };

  return (
    <>
      <div className="App">
        <div className="side-bar">
          <img src={process.env.PUBLIC_URL + '/images/capitalist.png'} alt="Capitalist"/>
          <Managers/>
          <div className="side-actions">
            <Button variant="accent" onClick={() => setDrawer({ open: true, id: null })}>
              <Icon name="build" /> Build
            </Button>
            <Button variant="accent" onClick={() => setCommandOpen(true)}>
              <Icon name="flask" /> Command
            </Button>
          </div>
          <div className="audio-controls">
            <Icon name={audio.muted ? 'mute' : 'speaker'} />
            <Toggle label="Sound" checked={!audio.muted} onChange={on => updateAudio({ muted: !on })} />
            <Stepper label="Volume" value={Math.round(audio.volume * 10)} onChange={v => updateAudio({ volume: v / 10 })} />
          </div>
        </div>
        <div className="main">
          <div className="balance">
            <span>${balance.amount.toLocaleString()}</span>
            {!!passive && <span className="passive mono">+${passive}/s</span>}
          </div>
          <TerritoryMap />
          {nudge.kind !== 'none' && (
            <div className="nudge" role="status">
              <Icon name="hint" />
              <span>{nudge.text}</span>
              <Button variant="accent" onClick={() => setDrawer({ open: true, id: nudge.id })}>Open slice</Button>
            </div>
          )}
          <div className="businesses">
            {objectToList(businesses).map(item =>
              <Business {...item} profit={item.profit * getMultiplier(features, item.id) * incomeShare}
                timeTaken={item.timeTaken*1000} key={item.id} />
            )}
          </div>
        </div>
      </div>
      {awayEarningShow &&
        <AwayEarningModal onClose={() => setAwayEarningShow(false)}/>
      }
      {guideModalShow &&
        <GuideModal onClose={() => setGuideModalShow(false)}/>
      }
      {commandOpen &&
        <CommandSheet withDrawer={drawer.open} onClose={() => setCommandOpen(false)} />
      }
      {drawer.open &&
        <BuildDrawer key={drawer.id || 'list'} initialId={drawer.id} onClose={() => setDrawer({ open: false, id: null })} />
      }
    </>
  );
}

export default App;
