import React, { useState, useEffect } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { Business } from './components/Business';
import { Managers } from './components/Managers';
import { AwayEarningModal } from './components/AwayEarningModal';
import { GuideModal } from './components/GuideModal';
import { BuildDrawer } from './components/BuildDrawer/BuildDrawer';
import { Button, Icon } from './components/ui/ui';
import { SettingsPanel } from './components/Settings/SettingsPanel';
import { objectToList } from './utils/game';
import { getMultiplier, getPassivePerSec } from './redux/reducers/features';
import { increaseBalance, accrueAction } from './redux/actions';
import { CommandSheet } from './components/Command/CommandSheet';
import { TerritoryMap } from './components/Command/TerritoryMap';
import { ThreatBanner } from './components/Command/ThreatBanner';
import { useWaveLoop } from './components/Command/useWaveLoop';
import { storeFactor } from './engine/waves';
import { rankPerk } from './engine/career';
import { BLUEPRINTS } from './engine/blueprints';
import { nextNudge } from './engine/director';
import { getAudioSettings, setAudioSettings } from './utils/audio';
import { loadGraphics, saveGraphics } from './utils/graphics';
import { useMedia } from './utils/useMedia';
import './App.css';

// Side-by-side overlays only fit on wide desktops. Below this, only the newest overlay is shown.
export const SIDE_BY_SIDE_QUERY = '(min-width: 1140px)';

function App() {
  const dispatch = useDispatch();
  const balance = useSelector(state => state.balance);
  const businesses = useSelector(state => state.businesses);
  const awayEarning = useSelector(state => state.awayEarning);
  const features = useSelector(state => state.features);
  const empire = useSelector(state => state.empire);
  const town = useSelector(state => state.town);
  const [awayEarningShow, setAwayEarningShow] = useState(false);
  const [guideModalShow, setGuideModalShow] = useState(false);
  const [drawer, setDrawer] = useState({ open: false, id: null });
  const [commandOpen, setCommandOpen] = useState(false);
  const [commandTab, setCommandTab] = useState('quarter');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [audio, setAudio] = useState(getAudioSettings());
  const [graphics, setGraphics] = useState(loadGraphics);
  const wide = useMedia(SIDE_BY_SIDE_QUERY, true);
  useWaveLoop();

  // Opening an overlay on a narrow screen closes the others, so nothing is pushed off-screen.
  const openBuild = id => {
    setDrawer({ open: true, id: id || null });
    if (!wide) { setCommandOpen(false); }
    setSettingsOpen(false);
  };
  const openCommand = tab => {
    if (tab) setCommandTab(tab);
    setCommandOpen(true);
    if (!wide) setDrawer({ open: false, id: null });
    setSettingsOpen(false);
  };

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

  // The graphics preference lives on the root element so CSS can key off it.
  useEffect(() => {
    document.documentElement.setAttribute('data-graphics', graphics);
  }, [graphics]);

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
  useEffect(() => { if (empire.pendingRaid) openCommand(); }, [empire.pendingRaid]); // eslint-disable-line

  const incomeShare = (empire.equityOwned / 100) * rankPerk(empire.rank) * (empire.burstUntil > Date.now() ? 1.5 : 1);

  const updateAudio = patch => {
    setAudioSettings(patch);
    setAudio(getAudioSettings());
  };
  const updateGraphics = value => { setGraphics(value); saveGraphics(value); };

  const settingsProps = { audio, onAudio: updateAudio, graphics, onGraphics: updateGraphics };

  return (
    <>
      <div className="App">
        <header className="top-bar">
          <img className="top-emblem" src={process.env.PUBLIC_URL + '/images/capitalist.png'} alt="" aria-hidden="true" />
          <div className="balance">
            <span className="amount">${balance.amount.toLocaleString()}</span>
            {!!passive && <span className="passive mono">+${Number(passive.toFixed(2))}/s</span>}
          </div>
        </header>

        <nav className="side-bar" aria-label="Game menu">
          <img className="side-mascot" src={process.env.PUBLIC_URL + '/images/capitalist.png'} alt="Capitalist" />
          <Managers onOpenBuild={id => openBuild(id)} />
          <div className="side-actions">
            <Button variant="accent" onClick={() => openBuild(null)}>
              <Icon name="build" /> Build
            </Button>
            <Button variant="accent" onClick={() => openCommand('quarter')}>
              <Icon name="flask" /> Command
            </Button>
          </div>
          <Button variant="accent" className="nav-sound" aria-expanded={settingsOpen} onClick={() => setSettingsOpen(!settingsOpen)}>
            <Icon name={audio.muted ? 'mute' : 'speaker'} /> Sound
          </Button>
          <div className="side-inline">
            <SettingsPanel {...settingsProps} idPrefix="Sidebar" />
          </div>
        </nav>

        <div className="main">
          <ThreatBanner onViewMap={() => { const el = document.getElementById('territory-map'); if (el && el.scrollIntoView) el.scrollIntoView(); }}
            onDefend={() => openCommand('raids')} />
          <TerritoryMap graphics={graphics} onOpenBuild={() => openBuild(null)} />
          {nudge.kind !== 'none' && (
            <div className="nudge" role="status">
              <Icon name="hint" />
              <span>{nudge.text}</span>
              <Button variant="accent" onClick={() => openBuild(nudge.id)}>Open slice</Button>
            </div>
          )}
          <div className="businesses">
            {objectToList(businesses).map(item =>
              <Business {...item} profit={item.profit * getMultiplier(features, item.id) * incomeShare * storeFactor(town.stores[item.id], Date.now())}
                contested={storeFactor(town.stores[item.id], Date.now()) < 1}
                timeTaken={item.timeTaken*1000} key={item.id} />
            )}
          </div>
        </div>
      </div>

      {settingsOpen && (
        <aside className="settings-sheet" role="dialog" aria-label="Sound and graphics settings">
          <header>
            <h2>Sound and graphics</h2>
            <button type="button" className="drawer-close" aria-label="Close settings" onClick={() => setSettingsOpen(false)}>
              <Icon name="close" />
            </button>
          </header>
          <SettingsPanel {...settingsProps} idPrefix="Sheet" />
        </aside>
      )}
      {awayEarningShow &&
        <AwayEarningModal onClose={() => setAwayEarningShow(false)}/>
      }
      {guideModalShow &&
        <GuideModal onClose={() => setGuideModalShow(false)}/>
      }
      {commandOpen &&
        <CommandSheet key={commandTab} initialTab={commandTab} withDrawer={drawer.open} onClose={() => setCommandOpen(false)} />
      }
      {drawer.open &&
        <BuildDrawer key={drawer.id || 'list'} initialId={drawer.id} onClose={() => setDrawer({ open: false, id: null })} />
      }
    </>
  );
}

export default App;
