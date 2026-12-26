// Drawn gem-style slot symbols (inline SVG so they stay crisp at any size).

import type { SymbolId } from "./math";

export const SYMBOL_NAME: Record<SymbolId, string> = {
  TEN: "Blue Gem",
  JACK: "Emerald",
  QUEEN: "Amethyst",
  KING: "Ruby",
  ACE: "Topaz",
  PICK: "Miner's Pick",
  NUGGET: "Gold Nugget",
  BAR: "Gold Bar",
  WILD: "Golden Miner (Wild)",
  SCATTER: "Gold Crown (Bonus)",
};

/** Shared gradients. Render this once near the slot screen. */
export function SlotDefs() {
  return (
    <svg className="slot-defs" width="0" height="0" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="sgBlue" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#a8ecff" />
          <stop offset="0.45" stopColor="#3aa5ef" />
          <stop offset="1" stopColor="#0d3f9c" />
        </linearGradient>
        <linearGradient id="sgBlueLight" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#e6fbff" />
          <stop offset="1" stopColor="#5cc0f5" />
        </linearGradient>
        <linearGradient id="sgGreen" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#b8ffb0" />
          <stop offset="0.45" stopColor="#35c94f" />
          <stop offset="1" stopColor="#0c5f25" />
        </linearGradient>
        <linearGradient id="sgGreenLight" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#e9ffe3" />
          <stop offset="1" stopColor="#63e07c" />
        </linearGradient>
        <linearGradient id="sgPurple" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f0c2ff" />
          <stop offset="0.45" stopColor="#a43df0" />
          <stop offset="1" stopColor="#4a0d8a" />
        </linearGradient>
        <linearGradient id="sgPurpleLight" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fbe8ff" />
          <stop offset="1" stopColor="#c77bf7" />
        </linearGradient>
        <linearGradient id="sgRed" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffb3ac" />
          <stop offset="0.45" stopColor="#e2333c" />
          <stop offset="1" stopColor="#7a0b14" />
        </linearGradient>
        <linearGradient id="sgRedLight" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffd9d4" />
          <stop offset="1" stopColor="#f2606a" />
        </linearGradient>
        <linearGradient id="sgGold" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff2a8" />
          <stop offset="0.4" stopColor="#f7bd21" />
          <stop offset="1" stopColor="#9a6206" />
        </linearGradient>
        <linearGradient id="sgGoldLight" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fffbe0" />
          <stop offset="1" stopColor="#f9cf4d" />
        </linearGradient>
      </defs>
    </svg>
  );
}

function shape(sym: SymbolId) {
  switch (sym) {
    case "TEN":
      return (
        <>
          <polygon points="32,5 57,32 32,59 7,32" fill="url(#sgBlue)" stroke="#082a5c" strokeWidth="2.5" strokeLinejoin="round" />
          <polygon points="32,5 57,32 32,32" fill="#d6f7ff" opacity="0.5" />
          <polygon points="32,59 7,32 32,32" fill="#061e4a" opacity="0.35" />
          <polygon points="32,14 46,32 32,50 18,32" fill="url(#sgBlueLight)" opacity="0.85" />
          <polygon points="26,22 32,15 32,26" fill="#ffffff" opacity="0.8" />
        </>
      );
    case "JACK":
      return (
        <>
          <polygon points="32,7 58,55 6,55" fill="url(#sgGreen)" stroke="#093d18" strokeWidth="2.5" strokeLinejoin="round" />
          <polygon points="32,7 32,55 6,55" fill="#ffffff" opacity="0.16" />
          <polygon points="32,22 45,46 19,46" fill="url(#sgGreenLight)" opacity="0.85" />
          <polygon points="26,28 32,21 32,34" fill="#ffffff" opacity="0.75" />
        </>
      );
    case "QUEEN":
      return (
        <>
          <polygon points="6,9 58,9 32,57" fill="url(#sgPurple)" stroke="#35095e" strokeWidth="2.5" strokeLinejoin="round" />
          <polygon points="6,9 32,9 32,57" fill="#ffffff" opacity="0.15" />
          <polygon points="20,17 44,17 32,42" fill="url(#sgPurpleLight)" opacity="0.85" />
          <polygon points="26,21 32,17 32,30" fill="#ffffff" opacity="0.75" />
        </>
      );
    case "KING":
      return (
        <>
          <polygon points="16,8 48,8 60,32 48,56 16,56 4,32" fill="url(#sgRed)" stroke="#5c060d" strokeWidth="2.5" strokeLinejoin="round" />
          <polygon points="16,8 48,8 32,32" fill="#ffe3df" opacity="0.24" />
          <polygon points="16,56 48,56 32,32" fill="#3d0207" opacity="0.3" />
          <polygon points="32,16 44,32 32,48 20,32" fill="url(#sgRedLight)" opacity="0.9" />
          <polygon points="27,23 32,17 32,30" fill="#ffffff" opacity="0.8" />
        </>
      );
    case "ACE":
      return (
        <>
          <polygon points="20,6 44,6 58,20 58,44 44,58 20,58 6,44 6,20" fill="url(#sgGold)" stroke="#6b4505" strokeWidth="2.5" strokeLinejoin="round" />
          <polygon points="20,6 44,6 44,20 20,20" fill="#fff6c2" opacity="0.45" />
          <polygon points="20,44 44,44 44,58 20,58" fill="#6b4505" opacity="0.3" />
          <polygon points="32,15 47,32 32,49 17,32" fill="url(#sgGoldLight)" opacity="0.9" />
          <polygon points="26,24 32,17 32,30" fill="#ffffff" opacity="0.8" />
        </>
      );
    case "PICK":
      return (
        <>
          <g transform="rotate(38 32 32)">
            <rect x="28.5" y="16" width="7" height="42" rx="3.5" fill="#a2703c" stroke="#4d2f12" strokeWidth="2.2" />
            <rect x="30.5" y="19" width="2.2" height="36" rx="1" fill="#d2a066" opacity="0.85" />
          </g>
          <path d="M6 26 Q18 7 32 13 Q46 7 58 26 Q44 18 32 20 Q20 18 6 26 Z" fill="url(#sgGoldLight)" stroke="#4d2f12" strokeWidth="2.5" strokeLinejoin="round" />
          <path d="M12 22 Q22 12 31 15" fill="none" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" opacity="0.7" />
        </>
      );
    case "NUGGET":
      return (
        <>
          <polygon points="11,38 19,17 37,9 54,21 57,42 43,57 20,55" fill="url(#sgGold)" stroke="#624004" strokeWidth="2.5" strokeLinejoin="round" />
          <polygon points="19,17 37,9 43,26 26,31" fill="#fff3b5" opacity="0.7" />
          <polygon points="43,57 57,42 41,36 34,49" fill="#6b4505" opacity="0.4" />
          <circle cx="31" cy="39" r="7" fill="url(#sgGoldLight)" opacity="0.95" />
          <circle cx="29" cy="36" r="2.4" fill="#ffffff" opacity="0.8" />
        </>
      );
    case "BAR":
      return (
        <>
          <polygon points="24,13 44,13 56,28 12,28" fill="url(#sgGoldLight)" stroke="#624004" strokeWidth="2.5" strokeLinejoin="round" />
          <polygon points="12,28 56,28 50,53 18,53" fill="url(#sgGold)" stroke="#624004" strokeWidth="2.5" strokeLinejoin="round" />
          <polygon points="18,34 50,34 48,45 20,45" fill="#6b4505" opacity="0.45" />
          <polygon points="20,15 42,15 49,24 16,24" fill="#fffbe0" opacity="0.6" />
        </>
      );
    case "WILD":
      return (
        <>
          <circle cx="32" cy="32" r="26" fill="url(#sgGold)" stroke="#5c3c04" strokeWidth="3" />
          <circle cx="32" cy="32" r="20" fill="#3a1708" stroke="#ffe680" strokeWidth="2" />
          <polygon points="32,14 38,27 52,28 41,38 45,52 32,44 19,52 23,38 12,28 26,27" fill="#ffd23f" stroke="#f59e0b" strokeWidth="1.2" strokeLinejoin="round" />
          <circle cx="24" cy="21" r="2.5" fill="#ffffff" opacity="0.8" />
        </>
      );
    case "SCATTER":
      return (
        <>
          <path d="M9 45 L6 20 L20 32 L32 11 L44 32 L58 20 L55 45 Z" fill="url(#sgGold)" stroke="#5c3c04" strokeWidth="2.5" strokeLinejoin="round" />
          <rect x="8" y="45" width="48" height="9" rx="3" fill="url(#sgGoldLight)" stroke="#5c3c04" strokeWidth="2.5" />
          <circle cx="32" cy="12" r="4.5" fill="#e5484d" stroke="#5c3c04" strokeWidth="1.5" />
          <circle cx="20" cy="32" r="3.4" fill="#3b82f6" stroke="#5c3c04" strokeWidth="1.2" />
          <circle cx="44" cy="32" r="3.4" fill="#34d399" stroke="#5c3c04" strokeWidth="1.2" />
          <path d="M14 24 L20 29" stroke="#fff" strokeWidth="2" strokeLinecap="round" opacity="0.7" />
        </>
      );
  }
}

export function SlotSymbol({ sym, className }: { sym: SymbolId; className?: string }) {
  return (
    <svg className={`slot-glyph slot-glyph-${sym} ${className ?? ""}`} viewBox="0 0 64 64" role="img" aria-label={SYMBOL_NAME[sym]}>
      {shape(sym)}
    </svg>
  );
}
