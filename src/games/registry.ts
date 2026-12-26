// Games list. Add an entry here to add a card. Every 9 entries make one page in the Games House.

export type LiveGamePanel = "claw" | "slots";

export interface GameCard {
  id: string;
  title: string;
  blurb: string;
  icon: string;
  accent: string;
  status: "live" | "soon";
  panel?: LiveGamePanel;
}

export const PAGE_SIZE = 9;

export const GAMES: GameCard[] = [
  {
    id: "claw",
    title: "Claw Machine 3D",
    blurb: "Grab prizes in a real 3D claw machine. Three machine settings: Easy, Medium, Hard.",
    icon: "🕹️",
    accent: "#e0a419",
    status: "live",
    panel: "claw",
  },
  {
    id: "slots",
    title: "Gold Rush Slots",
    blurb: "5 reels, 20 paylines, wilds, scatters and free spins. Win up to $250,000.",
    icon: "🎰",
    accent: "#c0392b",
    status: "live",
    panel: "slots",
  },
  { id: "dice", title: "Lucky Dice", blurb: "Roll the bones. Coming soon.", icon: "🎲", accent: "#5b6b8c", status: "soon" },
  { id: "wheel", title: "Spin Wheel", blurb: "One spin, one prize. Coming soon.", icon: "🎡", accent: "#7d5ba6", status: "soon" },
  { id: "cards", title: "Card Corner", blurb: "Quick card games. Coming soon.", icon: "🃏", accent: "#2f7d6b", status: "soon" },
  { id: "roulette", title: "Golden Roulette", blurb: "Place your bets. Coming soon.", icon: "🎯", accent: "#a33b3b", status: "soon" },
  { id: "chest", title: "Treasure Chest", blurb: "Pick a chest, win a prize. Coming soon.", icon: "🧰", accent: "#8a5a2b", status: "soon" },
  { id: "bingo", title: "Bingo Hall", blurb: "Daub the numbers. Coming soon.", icon: "🎱", accent: "#3b6ea5", status: "soon" },
  { id: "highlow", title: "High or Low", blurb: "Guess the next card. Coming soon.", icon: "🂡", accent: "#6a7b3a", status: "soon" },
];
