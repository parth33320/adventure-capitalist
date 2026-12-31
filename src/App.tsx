import { useEffect, useState } from 'react';
import { useDispatch, useSelector } from './state/StoreProvider';
import { Business } from './ui/Business';
import { Managers } from './ui/Managers';
import { AwayEarningModal } from './ui/AwayEarningModal';
import { GuideModal } from './ui/GuideModal';
import { BuildDrawer } from './ui/BuildDrawer/BuildDrawer';
import { Button, Icon } from './ui/kit/ui';
import { SettingsPanel } from './ui/Settings/SettingsPanel';
import { CommandSheet } from './ui/Command/CommandSheet';
import { TerritoryMap } from './ui/Command/TerritoryMap';
import { ThreatBanner } from './ui/Command/ThreatBanner';
import { useWaveLoop } from './ui/Command/useWaveLoop';
import { objectToList } from './utils/game';
import { getMultiplier, getPassivePerSec } from './state/reducers/features';
import { increaseBalance, accrueAction } from './state/actions';
import { storeFactor } from './engine/waves';
import { rankPerk } from './engine/career';
import { BLUEPRINTS } from './engine/blueprints';
import { nextNudge } from './engine/director';
import { getAudioSettings, setAudioSettings } from './utils/audio';
import { loadGraphics, saveGraphics } from './utils/graphics';
import { useMedia } from './utils/useMedia';
import { useNow } from './utils/useNow';
import './ui/theme.css';
import './ui/shell.css';

// Side-by-side overlays only fit on wide desktops. Below this, only the newest overlay is shown.
export const SIDE_BY_SIDE_QUERY = '(min-width: 1140px)';

// Short text for the header threat badge. Text and icon carry the meaning, not color alone.
function ThreatBadge({ onClick }: { onClick: () => void }) {
  const town = useSelector(s => s.town);
  const now = useNow(1000);
  const wave = town.activeWave;
  let text = 'CLEAR';
  let cls = 'quiet';
  if (town.paused) { text = 'SAFE MODE'; cls = 'safe'; }
  else if (wave) { text = `THREAT ${Math.max(0, Math.ceil((wave.arrivesAt - now) / 1000))}s`; cls = 'alert'; }
  return (
    <button type="button" className={'threat-badge ' + cls} onClick={onClick} aria-label={`Threat status: ${text}`}>
      <Icon name={cls === 'alert' ? 'alert' : cls === 'safe' ? 'lock' : 'shield'} size={14} /> {text}
    </button>
  );
}

function App() {
  const dispatch = useDispatch();
  const balance = useSelector(s => s.balance);
  const businesses = useSelector(s => s.businesses);
  const awayEarning = useSelector(s => s.awayEarning);
  const features = useSelector(s => s.features);
  const empire = useSelector(s => s.empire);
  const town = useSelector(s => s.town);
  const [awayEarningShow, setAwayEarningShow] = useState(false);
  const [guideModalShow, setGuideModalShow] = useState(false);
  const [drawer, setDrawer] = useState<{ open: boolean; id: string | null }>({ open: false, id: null });
  const [commandOpen, setCommandOpen] = useState(false);
  const [commandTab, setCommandTab] = useState('quarter');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [audio, setAudio] = useState(getAudioSettings());
  const [graphics, setGraphics] = useState(loadGraphics);
  const wide = useMedia(SIDE_BY_SIDE_QUERY, true);
  useWaveLoop();

  // Opening an overlay on a narrow screen closes the others, so nothing is pushed off-screen.
  const openBuild = (id?: string | null) => {
    setDrawer({ open: true, id: id || null });
    if (!wide) setCommandOpen(false);
    setSettingsOpen(false);
  };
  const openCommand = (tab?: string) => {
    if (tab) setCommandTab(tab);
    setCommandOpen(true);
    if (!wide) setDrawer({ open: false, id: null });
    setSettingsOpen(false);
  };
  const goTown = () => {
    setDrawer({ open: false, id: null });
    setCommandOpen(false);
    setSettingsOpen(false);
    const el = document.getElementById('territory-map');
    if (el && el.scrollIntoView) el.scrollIntoView();
  };

  const passive = getPassivePerSec(features);
  const mountedIds = Object.keys(features.mounted);
  const unbuilt = BLUEPRINTS.filter((b: { id: string }) => !mountedIds.includes(b.id)).map((b: { id: string }) => b.id);
  const nudge = nextNudge({ unbuiltBaseline: unbuilt as never[] });

  useEffect(() => { if (awayEarning && awayEarning.amount) setAwayEarningShow(true); }, [awayEarning]);
  useEffect(() => { if (!balance.amount) setGuideModalShow(true); }, [balance]);
  // The graphics preference lives on the root element so CSS can key off it.
  useEffect(() => { document.documentElement.setAttribute('data-graphics', graphics); }, [graphics]);
  // Passive income from mounted features, once per second.
  useEffect(() => {
    if (!passive) return undefined;
    const t = setInterval(() => dispatch(increaseBalance(passive)), 1000);
    return () => clearInterval(t);
  }, [passive, dispatch]);
  // Debt interest compounds every 10 seconds.
  const indebted = empire.debt > 0;
  useEffect(() => {
    if (!indebted) return undefined;
    const t = setInterval(() => dispatch(accrueAction(10)), 10000);
    return () => clearInterval(t);
  }, [indebted, dispatch]);
  // Pending raids open the command sheet so the player can defend.
  useEffect(() => { if (empire.pendingRaid) openCommand(); }, [empire.pendingRaid]); // eslint-disable-line

  const incomeShare = (empire.equityOwned / 100) * rankPerk(empire.rank) * (empire.burstUntil > Date.now() ? 1.5 : 1);
  const updateAudio = (patch: object) => { setAudioSettings(patch); setAudio(getAudioSettings()); };
  const updateGraphics = (value: string) => { setGraphics(value); saveGraphics(value); };
  const settingsProps = { audio, onAudio: updateAudio, graphics, onGraphics: updateGraphics };

  return (
    <>
      <div className="App">
        <header className="top-bar">
          <div className="balance">
            <span className="amount">${balance.amount.toLocaleString()}</span>
            {!!passive && <span className="passive mono">+${Number(passive.toFixed(2))}/s</span>}
          </div>
          <div className="top-actions">
            <ThreatBadge onClick={() => openCommand('raids')} />
            <button type="button" className="settings-trigger" aria-label="Open settings" aria-expanded={settingsOpen}
              onClick={() => setSettingsOpen(!settingsOpen)}>
              <Icon name="wrench" size={18} />
            </button>
          </div>
        </header>
        <nav className="side-bar" aria-label="Game menu">
          <div className="side-brand">EMPIRE.TDD</div>
          <Button variant="accent" onClick={goTown}><Icon name="shield" /> Town</Button>
          <Button variant="accent" onClick={() => openBuild(null)}><Icon name="build" /> Build</Button>
          <Button variant="accent" onClick={() => openCommand('raids')}><Icon name="alert" /> Skirmish</Button>
          <Button variant="accent" onClick={() => openCommand('quarter')}><Icon name="flask" /> Command</Button>
          <Button variant="accent" className="nav-sound" aria-expanded={settingsOpen} onClick={() => setSettingsOpen(!settingsOpen)}>
            <Icon name={audio.muted ? 'mute' : 'speaker'} /> Sound
          </Button>
          <div className="side-inline">
            <SettingsPanel {...settingsProps} idPrefix="Sidebar" />
          </div>
        </nav>
        <div className="main">
          <ThreatBanner onViewMap={goTown} onDefend={() => openCommand('raids')} />
          <TerritoryMap graphics={graphics} onOpenBuild={() => openBuild(null)} />
          <div className="main-tools">
            <Managers onOpenBuild={(id: string) => openBuild(id)} />
          </div>
          {nudge.kind !== 'none' && (
            <div className="nudge" role="status">
              <Icon name="hint" />
              <span>{nudge.text}</span>
              <Button variant="accent" onClick={() => openBuild(nudge.id)}>Open slice</Button>
            </div>
          )}
          <div className="businesses">
            {objectToList(businesses).map((item: any) => {
              const factor = storeFactor(town.stores[item.id], Date.now());
              return (
                <Business {...item} profit={item.profit * getMultiplier(features, item.id) * incomeShare * factor}
                  contested={factor < 1} timeTaken={item.timeTaken * 1000} key={item.id} />
              );
            })}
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
      {awayEarningShow && <AwayEarningModal onClose={() => setAwayEarningShow(false)} />}
      {guideModalShow && <GuideModal onClose={() => setGuideModalShow(false)} />}
      {commandOpen && (
        <CommandSheet key={commandTab} initialTab={commandTab} withDrawer={drawer.open} onClose={() => setCommandOpen(false)} />
      )}
      {drawer.open && (
        <BuildDrawer key={drawer.id || 'list'} initialId={drawer.id} onClose={() => setDrawer({ open: false, id: null })} />
      )}
    </>
  );
}

export default App;
