// Track layouts. Each produces closed-loop control points [x, y, z] that are
// fed through a Catmull-Rom spline. Driving direction = increasing index.

function polar({ R, sx = 1, sz = 1, h = [], elev = [], n = 36, rot = 0 }) {
  const pts = [];
  for (let i = 0; i < n; i++) {
    const t = (i / n) * Math.PI * 2;
    let r = 1;
    for (const [k, a, p] of h) r += a * Math.sin(k * t + p);
    let y = 0;
    for (const [k, a, p] of elev) y += a * Math.sin(k * t + p);
    const x = Math.cos(t) * R * r * sx, z = Math.sin(t) * R * r * sz;
    pts.push([x * Math.cos(rot) - z * Math.sin(rot), y, x * Math.sin(rot) + z * Math.cos(rot)]);
  }
  return pts;
}

function points(list, scale = 1) {
  return list.map(([x, z, y = 0]) => [x * scale, y, z * scale]);
}

function figure8({ A, B, H, n = 48 }) {
  const pts = [];
  for (let i = 0; i < n; i++) {
    const t = (i / n) * Math.PI * 2;
    pts.push([A * Math.cos(t), (H / 2) * (1 + Math.sin(t)), (B / 2) * Math.sin(2 * t)]);
  }
  return pts;
}

export const TRACKS = [
  // ---- Sprout Cup
  { id: 'meadow', name: 'Green Meadow', theme: 'meadow', blurb: 'Rolling hills and a gentle breeze. Perfect for learning the ropes.',
    pts: polar({ R: 150, h: [[2, 0.2, 0], [3, 0.1, 0.8]], elev: [[2, 3, 0.5]] }) },
  { id: 'desert', name: 'Sunset Sands', theme: 'desert', blurb: 'Long sweeping bends across the dunes as the sun goes down.',
    pts: polar({ R: 200, sx: 1.25, sz: 0.8, h: [[3, 0.16, 0.3], [5, 0.05, 1.2]], elev: [[1, 4, 0]] }) },
  { id: 'beach', name: 'Coconut Coast', theme: 'beach', blurb: 'Palm trees, ocean views and a tricky seaside chicane.',
    pts: points([[0, 0], [120, 0], [200, 30], [230, 110], [180, 170], [110, 150], [60, 190], [-20, 200], [-100, 170], [-130, 90], [-90, 30]]) },
  { id: 'autumn', name: 'Maple Valley', theme: 'autumn', blurb: 'Crunchy leaves and twisting country lanes.',
    pts: polar({ R: 170, h: [[2, 0.25, 0.3], [4, 0.1, 0]], elev: [[2, 4, 0]] }) },

  // ---- Blaze Cup
  { id: 'forest', name: 'Pine Forest Run', theme: 'forest', blurb: 'A narrow dirt road deep through the tall pines.', width: 7,
    pts: polar({ R: 165, h: [[3, 0.22, 0], [2, 0.1, 1.0], [6, 0.03, 0]], elev: [[1, 3, 0]] }) },
  { id: 'city', name: 'Neon City', theme: 'city', blurb: 'Square corners and blazing lights in the downtown night.',
    pts: points([[0, 0], [160, 0], [200, 10], [210, 50], [210, 140], [200, 180], [160, 190], [110, 190], [90, 170], [90, 120], [70, 100], [-30, 100], [-50, 120], [-50, 190], [-70, 210], [-150, 210], [-180, 190], [-190, 150], [-190, 30], [-170, 5], [-130, 0]]) },
  { id: 'canyon', name: 'Red Rock Canyon', theme: 'canyon', blurb: 'Weave between towering mesas on a sun-baked loop.',
    pts: points([[0, 0, 0], [100, -20, 2], [180, 10, 6], [220, 80, 8], [200, 160, 6], [130, 200, 3], [60, 170, 0], [20, 110, 0], [-40, 90, 2], [-110, 130, 5], [-170, 100, 6], [-180, 20, 4], [-120, -20, 2], [-60, -20, 0]]) },
  { id: 'snow', name: 'Frosty Peaks', theme: 'snow', blurb: 'Climb the mountain, survive the hairpin, fly back down.',
    pts: points([[0, 0, 0], [140, 0, 4], [220, 40, 10], [230, 120, 16], [170, 150, 18], [100, 120, 16], [60, 160, 14], [90, 230, 10], [30, 280, 6], [-60, 250, 4], [-110, 170, 2], [-120, 80, 0], [-70, 20, 0]]) },

  // ---- Thunder Cup
  { id: 'candy', name: 'Candy Lane', theme: 'candy', blurb: 'A sugar-rush of bouncy bends among giant lollipops.',
    pts: polar({ R: 160, h: [[4, 0.15, 0], [2, 0.12, 1]], elev: [[2, 2, 0]] }) },
  { id: 'jungle', name: 'Jungle Ruins', theme: 'jungle', blurb: 'Ancient stones hide in the undergrowth. Watch the corners!',
    pts: points([[0, 0, 0], [90, -10, 0], [160, 20, 3], [175, 90, 6], [135, 125, 6], [130, 160, 5], [140, 200, 4], [90, 240, 2], [20, 225, 0], [-15, 180, 0], [-50, 165, 1], [-95, 190, 3], [-160, 150, 4], [-150, 70, 2], [-80, 40, 0]]) },
  { id: 'harbor', name: 'Harbor Bridge', theme: 'harbor', blurb: 'A figure-eight across the docks with a big bridge crossing.',
    pts: figure8({ A: 230, B: 270, H: 11 }) },
  { id: 'volcano', name: 'Volcano Rush', theme: 'volcano', blurb: 'Circle the rumbling volcano. Do not touch the lava.',
    pts: polar({ R: 175, h: [[3, 0.12, 0], [7, 0.035, 0]], elev: [[3, 6, 0.4]] }) },

  // ---- Star Cup
  { id: 'storm', name: 'Storm Circuit', theme: 'storm', blurb: 'Rain-soaked tarmac under flashes of lightning.',
    pts: polar({ R: 170, sx: 1.3, h: [[2, 0.28, 0], [3, 0.1, 0.5], [5, 0.05, 1]], elev: [[1, 2, 0]] }) },
  { id: 'crystal', name: 'Crystal Caverns', theme: 'crystal', blurb: 'Glowing gems light up a twisting underground route.',
    pts: points([[0, 0, 0], [120, 0, 0], [170, 50, 3], [160, 120, 5], [100, 120, 6], [50, 150, 8], [60, 210, 7], [20, 255, 5], [-60, 240, 3], [-70, 170, 1], [-120, 110, 0], [-150, 40, 2], [-90, 0, 1]]) },
  { id: 'moon', name: 'Lunar Base', theme: 'moon', blurb: 'Kick up moon dust beneath a big blue Earth.',
    pts: polar({ R: 190, h: [[2, 0.15, 0.2], [3, 0.12, 1.5], [5, 0.04, 0]], elev: [[2, 5, 0], [3, 3, 1]] }) },
  { id: 'space', name: 'Cosmic Rainbow', theme: 'space', blurb: 'A glowing ribbon twisting through the stars. The final test.',
    pts: polar({ R: 210, h: [[3, 0.2, 0], [2, 0.1, 1]], elev: [[2, 12, 0], [3, 6, 0.7]] }) },
];

export const CUPS = [
  { id: 'sprout', name: 'Sprout Cup', icon: '🌱', tracks: ['meadow', 'desert', 'beach', 'autumn'] },
  { id: 'blaze', name: 'Blaze Cup', icon: '🔥', tracks: ['forest', 'city', 'canyon', 'snow'] },
  { id: 'thunder', name: 'Thunder Cup', icon: '⚡', tracks: ['candy', 'jungle', 'harbor', 'volcano'] },
  { id: 'star', name: 'Star Cup', icon: '⭐', tracks: ['storm', 'crystal', 'moon', 'space'] },
];

export const trackById = (id) => TRACKS.find((t) => t.id === id);
