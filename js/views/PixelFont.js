/* Borgmästaren – bitmap-pixeltypsnitt för titeln (View) */
(function () {
  'use strict';
  const BM = (window.BM = window.BM || {});

  // 5×7 glyfer. Två extra rader ovanför för å/ä/ö-prickar.
  const G = {
    A: ['.###.', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
    B: ['####.', '#...#', '#...#', '####.', '#...#', '#...#', '####.'],
    C: ['.###.', '#...#', '#....', '#....', '#....', '#...#', '.###.'],
    D: ['####.', '#...#', '#...#', '#...#', '#...#', '#...#', '####.'],
    E: ['#####', '#....', '#....', '####.', '#....', '#....', '#####'],
    F: ['#####', '#....', '#....', '####.', '#....', '#....', '#....'],
    G: ['.###.', '#...#', '#....', '#.###', '#...#', '#...#', '.###.'],
    H: ['#...#', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
    I: ['.###.', '..#..', '..#..', '..#..', '..#..', '..#..', '.###.'],
    J: ['..###', '...#.', '...#.', '...#.', '#..#.', '#..#.', '.##..'],
    K: ['#...#', '#..#.', '#.#..', '##...', '#.#..', '#..#.', '#...#'],
    L: ['#....', '#....', '#....', '#....', '#....', '#....', '#####'],
    M: ['#...#', '##.##', '#.#.#', '#.#.#', '#...#', '#...#', '#...#'],
    N: ['#...#', '#...#', '##..#', '#.#.#', '#..##', '#...#', '#...#'],
    O: ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
    P: ['####.', '#...#', '#...#', '####.', '#....', '#....', '#....'],
    Q: ['.###.', '#...#', '#...#', '#...#', '#.#.#', '#..#.', '.##.#'],
    R: ['####.', '#...#', '#...#', '####.', '#.#..', '#..#.', '#...#'],
    S: ['.####', '#....', '#....', '.###.', '....#', '....#', '####.'],
    T: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..'],
    U: ['#...#', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
    V: ['#...#', '#...#', '#...#', '#...#', '#...#', '.#.#.', '..#..'],
    W: ['#...#', '#...#', '#...#', '#.#.#', '#.#.#', '##.##', '#...#'],
    X: ['#...#', '#...#', '.#.#.', '..#..', '.#.#.', '#...#', '#...#'],
    Y: ['#...#', '#...#', '.#.#.', '..#..', '..#..', '..#..', '..#..'],
    Z: ['#####', '....#', '...#.', '..#..', '.#...', '#....', '#####'],
    0: ['.###.', '#...#', '#..##', '#.#.#', '##..#', '#...#', '.###.'],
    1: ['..#..', '.##..', '..#..', '..#..', '..#..', '..#..', '.###.'],
    2: ['.###.', '#...#', '....#', '...#.', '..#..', '.#...', '#####'],
    3: ['####.', '....#', '....#', '.###.', '....#', '....#', '####.'],
    4: ['#...#', '#...#', '#...#', '#####', '....#', '....#', '....#'],
    5: ['#####', '#....', '####.', '....#', '....#', '#...#', '.###.'],
    6: ['.###.', '#....', '#....', '####.', '#...#', '#...#', '.###.'],
    7: ['#####', '....#', '...#.', '..#..', '.#...', '.#...', '.#...'],
    8: ['.###.', '#...#', '#...#', '.###.', '#...#', '#...#', '.###.'],
    9: ['.###.', '#...#', '#...#', '.####', '....#', '....#', '.###.'],
    '&': ['.##..', '#..#.', '#.#..', '.#...', '#.#.#', '#..#.', '.##.#'],
    '-': ['.....', '.....', '.....', '#####', '.....', '.....', '.....'],
    '.': ['.....', '.....', '.....', '.....', '.....', '.....', '..#..'],
    ' ': ['...', '...', '...', '...', '...', '...', '...']
  };
  const MARKS = {
    Ä: { base: 'A', top: ['.#.#.', '.....'] },
    Ö: { base: 'O', top: ['.#.#.', '.....'] },
    Å: { base: 'A', top: ['..#..', '.#.#.'] }
  };

  function glyph(ch) {
    const up = ch.toUpperCase();
    if (MARKS[up]) {
      const m = MARKS[up];
      return m.top.concat(G[m.base]);
    }
    const g = G[up] || G[' '];
    return ['.'.repeat(g[0].length), '.'.repeat(g[0].length)].concat(g);
  }

  /**
   * Renderar text i pixeltypsnittet med guldgradient, kontur och skugga.
   * cell = konstpixlar per glyfpixel. Returnerar canvas.
   */
  BM.renderPixelTitle = function (text, opts) {
    const o = Object.assign({ cell: 3, top: '#fff3b0', mid: '#f5c443', bottom: '#d9822b', outline: '#2a1608', shadow: '#120804', spacing: 1 }, opts || {});
    const glyphs = Array.from(text).map(glyph);
    const rows = 9;
    let wGlyph = 0;
    for (const g of glyphs) wGlyph += g[0].length + o.spacing;
    wGlyph -= o.spacing;
    const cell = o.cell;
    const pad = 3;
    const W = wGlyph * cell + pad * 2 + 2;
    const H = rows * cell + pad * 2 + 3;
    const buf = new BM.PixelBuffer(W, H);
    const Px = BM.Px;
    const top = Px.hex(o.top);
    const mid = Px.hex(o.mid);
    const bot = Px.hex(o.bottom);
    const mask = new Uint8Array(W * H);
    let gx = pad;
    for (const g of glyphs) {
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < g[r].length; c++) {
          if (g[r][c] !== '#') continue;
          for (let j = 0; j < cell; j++)
            for (let i = 0; i < cell; i++) {
              const x = gx + c * cell + i;
              const y = pad + r * cell + j;
              mask[y * W + x] = 1;
            }
        }
      }
      gx += (g[0].length + o.spacing) * cell;
    }
    // Skugga (förskjuten 2 px ned/höger)
    const sh = Px.col(o.shadow);
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        if (mask[y * W + x]) {
          buf.set(x + 2, y + 2, sh);
          buf.set(x + 1, y + 2, sh);
        }
      }
    // Fyllning med vertikal gradient och dithering
    const yTop = pad;
    const yBot = pad + rows * cell;
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        if (!mask[y * W + x]) continue;
        const t = (y - yTop) / (yBot - yTop);
        const c = t < 0.5 ? Px.mix(top, mid, t * 2) : Px.mix(mid, bot, (t - 0.5) * 2);
        let f = 1;
        // Fasad kant: ljus överkant, mörk underkant
        if (!mask[(y - 1) * W + x]) f = 1.22;
        else if (!mask[(y + 1) * W + x]) f = 0.78;
        buf.set(x, y, Px.shadeD(c, f, x, y));
      }
    buf.outline(0.25);
    // Ytterligare mörk kontur för tydlighet
    const out = Px.col(o.outline);
    const src = buf.data.slice();
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        if (src[y * W + x] >>> 24) continue;
        const n = (xx, yy) => xx >= 0 && yy >= 0 && xx < W && yy < H && src[yy * W + xx] >>> 24 === 255;
        if (n(x - 1, y) || n(x + 1, y) || n(x, y - 1) || n(x, y + 1)) buf.data[y * W + x] = out;
      }
    return buf.toCanvas();
  };
})();
