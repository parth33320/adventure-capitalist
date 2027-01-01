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
import { SkirmishSheet } from './ui/Skirmish/SkirmishSheet';
import { TownPanel } from './ui/Town/TownPanel';
import { ObjectiveCard, type ObjectiveAction } from './ui/Objective/ObjectiveCard';
import { ThreatBanner } from './ui/Command/ThreatBanner';
import { useWaveLoop } from './ui/Command/useWaveLoop';
import { objectToList } from './utils/game';
import { getPassivePerSec } from './state/reducers/features';
import { increaseBalance, accrueAction, startWaveNowAction } from './state/actions';
import { storeIncome } from './state/income';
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

// A fogged store opens the coded slice that powers it, or the slice list when it has none.
const sliceForStore = (businessId: string): string | null => {
  const b = BLUEPRINTS.find((x: { effect?: { business?: string } }) => x.effect && x.effect.business === businessId);
  return b ? b.id : null;
};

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
  const state = useSelector(s => s);
  const [awayEarningShow, setAwayEarningShow] = useState(false);
  const [guideModalShow, setGuideModalShow] = useState(false);
  const [drawer, setDrawer] = useState<{ open: boolean; id: string | null }>({ open: false, id: null });
  const [commandOpen, setCommandOpen] = useState(false);
  const [skirmishOpen, setSkirmishOpen] = useState(false);
  const [skirmishFocus, setSkirmishFocus] = useState<string | null>(null);
  const [commandTab, setCommandTab] = useState('quarter');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [audio, setAudio] = useState(getAudioSettings());
  const [graphics, setGraphics] = useState(loadGraphics);
  const [requestedTool, setRequestedTool] = useState<{ tool: string; n: number } | null>(null);
  const wide = useMedia(SIDE_BY_SIDE_QUERY, true);
  useWaveLoop();

  // Opening an overlay on a narrow screen closes the others, so nothing is pushed off-screen.
  const openBuild = (id?: string | null) => {
    setDrawer({ open: true, id: id || null });
    if (!wide) { setCommandOpen(false); setSkirmishOpen(false); }
    setSettingsOpen(false);
  };
  const openCommand = (tab?: string) => {
    if (tab) setCommandTab(tab);
    setCommandOpen(true);
    setSkirmishOpen(false);
    if (!wide) setDrawer({ open: false, id: null });
    setSettingsOpen(false);
  };
  // Command and Skirmish share one slot, so only one of them is open at a time.
  const openSkirmish = () => {
    setSkirmishOpen(true);
    setCommandOpen(false);
    if (!wide) setDrawer({ open: false, id: null });
    setSettingsOpen(false);
  };
  const goTown = () => {
    setDrawer({ open: false, id: null });
    setCommandOpen(false);
    setSkirmishOpen(false);
    setSettingsOpen(false);
    const el = document.getElementById('territory-map');
    if (el && el.scrollIntoView) el.scrollIntoView();
  };

  // One handler for every Next Objective button.
  const onObjective = (a: ObjectiveAction) => {
    if (a.kind === 'build') openBuild(a.id);
    else if (a.kind === 'skirmish') openSkirmish();
    else if (a.kind === 'wave') dispatch(startWaveNowAction(Date.now()));
    else if (a.kind === 'tool') { setRequestedTool(r => ({ tool: a.tool, n: (r ? r.n : 0) + 1 })); goTown(); }
    else if (a.kind === 'stores') { const el = document.querySelector('.businesses'); if (el && el.scrollIntoView) el.scrollIntoView(); }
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
          <Button variant="accent" aria-expanded={skirmishOpen} onClick={openSkirmish}><Icon name="alert" /> Skirmish</Button>
          <Button variant="accent" onClick={() => openCommand('quarter')}><Icon name="flask" /> Command</Button>
          <Button variant="accent" className="nav-sound" aria-expanded={settingsOpen} onClick={() => setSettingsOpen(!settingsOpen)}>
            <Icon name={audio.muted ? 'mute' : 'speaker'} /> Sound
          </Button>
          <div className="side-inline">
            <SettingsPanel {...settingsProps} idPrefix="Sidebar" />
          </div>
        </nav>
        <div className="main">
          <ObjectiveCard onAction={onObjective} />
          <ThreatBanner onViewMap={goTown} onDefend={() => openCommand('raids')} />
          <ObjectiveCard compact onAction={onObjective} />
          <TownPanel graphics={graphics} requestedTool={requestedTool} onSkirmish={id => { setSkirmishFocus(id); openSkirmish(); }} onOpenBuild={info => openBuild(info && info.businessId ? sliceForStore(info.businessId) : null)} />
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
              const inc = storeIncome(state, item.id, Date.now());
              return (
                <Business {...item} profit={inc.perCycle}
                  contested={inc.factor < 1} timeTaken={item.timeTaken * 1000} key={item.id} />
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
      {skirmishOpen && (
        <SkirmishSheet withDrawer={drawer.open} graphics={graphics} focusRivalId={skirmishFocus} onClose={() => { setSkirmishOpen(false); setSkirmishFocus(null); }} />
      )}
      {drawer.open && (
        <BuildDrawer key={drawer.id || 'list'} initialId={drawer.id} onClose={() => setDrawer({ open: false, id: null })} />
      )}
    </>
  );
}

export default App;
