import { useEffect } from "react";
import { setSoundEnabled } from "./audio";
import { ClawGame } from "./games/claw/ClawGame";
import { SlotsGame } from "./games/slots/SlotsGame";
import { useGame } from "./state/store";
import { BankPanel } from "./ui/BankPanel";
import { CodesPanel } from "./ui/CodesPanel";
import { GamesHouse } from "./ui/GamesHouse";
import { Hud } from "./ui/Hud";
import { SettingsPanel } from "./ui/SettingsPanel";
import { ToastView } from "./ui/Toast";
import { WorldView } from "./world/WorldView";

export default function App() {
  const ready = useGame((s) => s.ready);
  const panel = useGame((s) => s.activePanel);
  const sound = useGame((s) => s.settings.sound);

  useEffect(() => {
    useGame.getState().init();
  }, []);

  useEffect(() => {
    setSoundEnabled(sound);
  }, [sound]);

  if (!ready) {
    return (
      <div className="loading">
        <div className="loading-card">Loading the gold fields…</div>
      </div>
    );
  }

  return (
    <div className="app">
      <WorldView />
      <Hud />
      <ToastView />
      {panel === "bank" && <BankPanel />}
      {panel === "codes" && <CodesPanel />}
      {panel === "settings" && <SettingsPanel />}
      {panel === "games" && <GamesHouse />}
      {panel === "claw" && <ClawGame />}
      {panel === "slots" && <SlotsGame />}
    </div>
  );
}
