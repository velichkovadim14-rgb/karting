// Every kart: body style, colours and stats (1-10).
// speed = top speed, accel = acceleration, handling = turning & grip,
// weight = how hard you shove (and get shoved by) other karts.
export const KARTS = [
  { id: 'blaze',      name: 'Blaze',        style: 'classic', color: 0xe8312f, accent: 0xffffff, helmet: 0xffd23f, stats: { speed: 6, accel: 6, handling: 6, weight: 5 } },
  { id: 'minty',      name: 'Minty',        style: 'classic', color: 0x4fe3b5, accent: 0xff7eb6, helmet: 0xffffff, stats: { speed: 5, accel: 7, handling: 7, weight: 3 } },
  { id: 'goldrush',   name: 'Goldrush',     style: 'classic', color: 0xf2b632, accent: 0x2b2b2b, helmet: 0xd8342b, stats: { speed: 7, accel: 5, handling: 6, weight: 6 } },
  { id: 'vortex',     name: 'Vortex',       style: 'formula', color: 0x2f6bff, accent: 0xffffff, helmet: 0xff3355, stats: { speed: 9, accel: 4, handling: 5, weight: 5 } },
  { id: 'scarlet',    name: 'Scarlet Arrow',style: 'formula', color: 0xc4102e, accent: 0xffc93c, helmet: 0xffffff, stats: { speed: 8, accel: 5, handling: 6, weight: 4 } },
  { id: 'viper',      name: 'Viper',        style: 'formula', color: 0x2fbf4a, accent: 0x111111, helmet: 0xf5ff3b, stats: { speed: 9, accel: 5, handling: 4, weight: 4 } },
  { id: 'dunehopper', name: 'Dune Hopper',  style: 'buggy',   color: 0xff8a1e, accent: 0x222222, helmet: 0x2fa6ff, stats: { speed: 5, accel: 8, handling: 6, weight: 5 } },
  { id: 'mudslinger', name: 'Mudslinger',   style: 'buggy',   color: 0x7d8b3a, accent: 0xd9c48a, helmet: 0xff6b2b, stats: { speed: 4, accel: 8, handling: 7, weight: 6 } },
  { id: 'sandstorm',  name: 'Sandstorm',    style: 'buggy',   color: 0xd9b877, accent: 0x8a3b12, helmet: 0x3b3b3b, stats: { speed: 6, accel: 7, handling: 5, weight: 6 } },
  { id: 'bertha',     name: 'Big Bertha',   style: 'monster', color: 0x7b3fe4, accent: 0xb6ff3b, helmet: 0xb6ff3b, stats: { speed: 7, accel: 4, handling: 3, weight: 10 } },
  { id: 'crusher',    name: 'Crusher',      style: 'monster', color: 0xffd60a, accent: 0x111111, helmet: 0x111111, stats: { speed: 8, accel: 3, handling: 3, weight: 10 } },
  { id: 'phantom',    name: 'Phantom',      style: 'hover',   color: 0x1fe0ff, accent: 0x1a1f3a, helmet: 0xffffff, stats: { speed: 7, accel: 6, handling: 8, weight: 2 } },
  { id: 'nebula',     name: 'Nebula',       style: 'hover',   color: 0xff3fd2, accent: 0xffffff, helmet: 0x7b3fe4, stats: { speed: 6, accel: 7, handling: 8, weight: 2 } },
  { id: 'glitch',     name: 'Glitch',       style: 'hover',   color: 0x39ff88, accent: 0x111111, helmet: 0xff3fd2, stats: { speed: 8, accel: 5, handling: 7, weight: 3 } },
  { id: 'cherrypop',  name: 'Cherry Pop',   style: 'retro',   color: 0xff6f91, accent: 0xfff2d6, helmet: 0xfff2d6, stats: { speed: 5, accel: 6, handling: 8, weight: 4 } },
  { id: 'faithful',   name: 'Old Faithful', style: 'retro',   color: 0x1f9e9a, accent: 0xfff2d6, helmet: 0xc4102e, stats: { speed: 6, accel: 6, handling: 7, weight: 6 } },
  { id: 'comet',      name: 'Comet',        style: 'rocket',  color: 0xf4f4f4, accent: 0xe8312f, helmet: 0x2f6bff, stats: { speed: 10, accel: 3, handling: 4, weight: 6 } },
  { id: 'starburst',  name: 'Starburst',    style: 'rocket',  color: 0xffc93c, accent: 0x1b2a6b, helmet: 0x1b2a6b, stats: { speed: 9, accel: 4, handling: 4, weight: 6 } },
  { id: 'bulldog',    name: 'Bulldog',      style: 'muscle',  color: 0x1c1c1c, accent: 0xff8a1e, helmet: 0xff8a1e, stats: { speed: 8, accel: 5, handling: 4, weight: 8 } },
  { id: 'stingray',   name: 'Stingray',     style: 'muscle',  color: 0x1b2a6b, accent: 0xd6dde6, helmet: 0xd6dde6, stats: { speed: 7, accel: 5, handling: 5, weight: 7 } },
  { id: 'bubbles',    name: 'Bubbles',      style: 'bubble',  color: 0x8fd3ff, accent: 0xfff04f, helmet: 0xff6f91, stats: { speed: 4, accel: 9, handling: 9, weight: 2 } },
  { id: 'jellybean',  name: 'Jellybean',    style: 'bubble',  color: 0xa6ff3b, accent: 0x9b3fe4, helmet: 0xffffff, stats: { speed: 5, accel: 9, handling: 8, weight: 2 } },
  { id: 'finfury',    name: 'Fin Fury',     style: 'shark',   color: 0x8796a8, accent: 0xffffff, helmet: 0xe8312f, stats: { speed: 8, accel: 6, handling: 5, weight: 6 } },
  { id: 'reefracer',  name: 'Reef Racer',   style: 'shark',   color: 0xff7a5c, accent: 0x1f9e9a, helmet: 0xfff04f, stats: { speed: 7, accel: 6, handling: 6, weight: 5 } },
];

export const STYLE_NAMES = {
  classic: 'Classic Kart', formula: 'Formula', buggy: 'Dune Buggy', monster: 'Monster',
  hover: 'Hover Sled', retro: 'Retro Roadster', rocket: 'Rocket', muscle: 'Muscle',
  bubble: 'Bubble Car', shark: 'Shark Fin',
};
