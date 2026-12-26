// โลก 3 มิติ: เมือง ถนน รถ แสง ฝน น้ำท่วม พลุ และจุดเกิดเหตุ
const World = (() => {
  const T = THREE, N = 6, B = 56, R = 18, P = B + R, H = N * P / 2, LIM = H + 7.2;
  const nx = i => i * P - H, V = (x, y, z) => new T.Vector3(x, y, z);
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, pick = a => a[Math.floor(rnd() * a.length)];
  let scene, cam, ren, hemi, moon, siren, head, truck, boat, player, sky, hqSign, wheel, water, rain, fw, lan, chev, beacon, props, crew, glowR, glowB, beam, stars;
  const cars = [], rects = [], W = { mood: {}, siren: false, mode: 'orbit', t: 0, N, H, P, R };

  // ---------- ตัวช่วยสร้างรูปทรง ----------
  const col = new T.Color();
  function bake(parts, basic) {
    const pos = [], nor = [], c = [];
    for (const [g0, color, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0] of parts) {
      const g = g0.index ? g0.toNonIndexed() : g0.clone();
      g.applyMatrix4(new T.Matrix4().compose(V(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)), V(1, 1, 1)));
      pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); col.set(color).convertSRGBToLinear();
      for (let i = 0; i < g.attributes.position.count; i++) c.push(col.r, col.g, col.b);
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new T.Float32BufferAttribute(c, 3));
    return basic === 'geo' ? g : new T.Mesh(g, basic ? matGlow : matBody);
  }
  const box = (w, h, d) => new T.BoxGeometry(w, h, d), cyl = (a, b, h, s = 10) => new T.CylinderGeometry(a, b, h, s);
  function ext(pts, w) { // โปรไฟล์ด้านข้าง (z,y) ยืดตามความกว้าง
    const s = new T.Shape(); pts.forEach((p, i) => i ? s.lineTo(p[0], p[1]) : s.moveTo(p[0], p[1]));
    const g = new T.ExtrudeGeometry(s, { depth: w, bevelEnabled: false }); g.translate(0, 0, -w / 2); g.rotateY(-Math.PI / 2); return g;
  }
  const matBody = new T.MeshPhongMaterial({ vertexColors: true, shininess: 40, specular: 0x333333, side: T.DoubleSide });
  const matGlow = new T.MeshBasicMaterial({ vertexColors: true });
  function tex(w, h, draw, rep) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.anisotropy = 4; if (rep) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(...rep); } return t; }
  const glowTex = c => tex(128, 128, (g) => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, c); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });
  const addMat = (map, o = {}) => new T.MeshBasicMaterial({ map, transparent: true, blending: T.AdditiveBlending, depthWrite: false, fog: false, ...o });
  function inst(geo, mat, list) { // list: [x,y,z,ry,sx,sy,sz,color]
    const m = new T.InstancedMesh(geo, mat, list.length), o = new T.Object3D();
    list.forEach((l, i) => { o.position.set(l[0], l[1], l[2]); o.rotation.y = l[3] || 0; o.scale.set(l[4] || 1, l[5] || 1, l[6] || 1); o.updateMatrix(); m.setMatrixAt(i, o.matrix); if (l[7]) m.setColorAt(i, col.set(l[7]).convertSRGBToLinear()); });
    m.frustumCulled = false; scene.add(m); return m;
  }
  function quads() { const p = [], uv = [], n = [], idx = []; let k = 0; return {
    flat(x, z, w, d, y = .03, ry = 0) { const c = Math.cos(ry), s = Math.sin(ry); for (const [a, b, u, v] of [[-1, 1, 0, 0], [1, 1, 1, 0], [1, -1, 1, 1], [-1, -1, 0, 1]]) { const X = a * w / 2, Z = b * d / 2; p.push(x + X * c + Z * s, y, z - X * s + Z * c); uv.push(u, v); n.push(0, 1, 0); } idx.push(k, k + 1, k + 2, k, k + 2, k + 3); k += 4; },
    wall(x, y, z, w, h, ry, u0, v0, u1, v1) { const c = Math.cos(ry), s = Math.sin(ry); for (const [a, b, u, v] of [[-1, -1, u0, v0], [1, -1, u1, v0], [1, 1, u1, v1], [-1, 1, u0, v1]]) { p.push(x + a * w / 2 * c, y + b * h / 2, z - a * w / 2 * s); uv.push(u, v); n.push(s, 0, c); } idx.push(k, k + 1, k + 2, k, k + 2, k + 3); k += 4; },
    mesh(mat) { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setAttribute('normal', new T.Float32BufferAttribute(n, 3)); g.setIndex(idx); const m = new T.Mesh(g, mat); scene.add(m); return m; } }; }

  // ---------- เมือง ----------
  // บล็อกพิเศษ
  const SP = { '2,2': 'hq', '4,1': 'hosp', '0,1': 'temple', '1,1': 'temple2', '3,4': 'fair', '4,4': 'park', '4,3': 'park2', '1,4': 'office', '5,5': 'gas', '0,4': 'school' };
  const closed = new Set(['v,1,1', 'h,4,4']); // ถนนที่ถูกรวมบล็อก: v,node i,ช่วง j / h,ช่วง i,node j
  const open = (a, b) => { // โหนด [i,j]
    if (a[1] === b[1]) return !closed.has(`h,${Math.min(a[0], b[0])},${a[1]}`);
    return !closed.has(`v,${a[0]},${Math.min(a[1], b[1])}`);
  };
  W.places = {};
  function facade(f, tone, shopLit) {
    const hF = 64, w = 128, h = f * hF, wall = ['#8d8478', '#7d8a8c', '#94806c', '#7c7f8a'][tone];
    const wins = []; for (let i = 0; i < f - 1; i++) wins.push([rnd() < .42, rnd() < .42, pick(['#ffd58a', '#ffe9bd', '#bfe6ff', '#ffc46b'])]);
    const draw = glow => tex(w, h, g => {
      g.fillStyle = glow ? '#000' : wall; g.fillRect(0, 0, w, h);
      if (!glow) { g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(0, 0, 4, h); g.fillRect(w - 4, 0, 4, h); }
      wins.forEach((r, i) => { const y = i * hF; if (!glow) { g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(0, y + hF - 7, w, 5); g.fillStyle = 'rgba(0,0,0,.3)'; g.fillRect(0, y + hF - 2, w, 3); }
        [14, 70].forEach((x, j) => { const lit = r[j]; g.fillStyle = lit ? r[2] : glow ? '#000' : '#1d2a33'; g.fillRect(x, y + 12, 44, 36); g.fillStyle = glow ? '#000' : '#3a3a38'; g.fillRect(x + 21, y + 12, 3, 36); g.fillRect(x, y + 28, 44, 2);
          if (!glow && !lit && i % 2) { g.fillStyle = '#b9bdb8'; g.fillRect(x + 8, y + 40, 22, 14); g.fillStyle = '#666'; g.fillRect(x + 11, y + 43, 10, 8); } }); });
      const y = (f - 1) * hF;
      if (shopLit) { const l = g.createLinearGradient(0, y, 0, h); l.addColorStop(0, '#fff2cf'); l.addColorStop(1, '#e0964a'); g.fillStyle = l; g.fillRect(8, y + 14, 112, 50); g.fillStyle = glow ? '#3a1c08' : '#5a3015'; for (let i = 0; i < 6; i++) g.fillRect(14 + i * 18, y + 34 + (i % 2) * 6, 12, 24); }
      else { g.fillStyle = glow ? '#000' : '#6f7779'; g.fillRect(8, y + 14, 112, 50); if (!glow) { g.fillStyle = 'rgba(0,0,0,.28)'; for (let i = 0; i < 8; i++) g.fillRect(8, y + 16 + i * 6, 112, 2); } }
      g.fillStyle = glow ? '#000' : ['#a33b36', '#2d6a78', '#c08a3a', '#40684a'][tone]; g.fillRect(2, y + 4, 124, 10);
    });
    return [draw(0), draw(1)];
  }
  const SIGNS = ['ข้าวต้มโต้รุ่ง', 'ร้านยาชุมชน', 'ซ่อมรถด่วน', 'ก๋วยเตี๋ยวเรือ', 'ตัดผมชาย', 'หมูกระทะ', 'คาราโอเกะ', 'ชำป้าแต๋ว', 'เสริมสวย', 'อู่ช่างเอก', 'นวดแผนไทย', 'กาแฟโบราณ', 'ร้านทองดี', 'หอพักสตรี', 'รับซักรีด', 'ค่ายมวยเด็กดี'];
  const SC = [['#d3152b', '#fff'], ['#0b7a4b', '#fff'], ['#f2c230', '#1b1b1b'], ['#fff', '#c01525'], ['#1758a8', '#fff'], ['#e2571e', '#fff6d8'], ['#a3176e', '#ffe6f6'], ['#fff', '#14508c']];

  function city() {
    // พื้นและถนน
    const asphalt = tex(256, 256, (g) => { g.fillStyle = '#2b3238'; g.fillRect(0, 0, 256, 256); for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(${rnd() < .5 ? '255,255,255' : '0,0,0'},${rnd() * .07})`; g.fillRect(rnd() * 256, rnd() * 256, 2, 2); } }, [60, 60]);
    const ground = new T.Mesh(new T.PlaneGeometry(1400, 1400), W.groundMat = new T.MeshPhongMaterial({ map: asphalt, shininess: 12, specular: 0x222a30 })); ground.rotation.x = -Math.PI / 2; scene.add(ground);
    const line = quads(), yel = quads(), lampPool = [], poles = [], wires = [];
    for (let i = 0; i <= N; i++) for (let k = 0; k < N; k++) for (const v of [0, 1]) {
      if (closed.has(v ? `v,${i},${k}` : `h,${k},${i}`)) continue;
      const c = nx(k) + P / 2, f = nx(i);
      for (let d = -B / 2 + 5; d < B / 2 - 3; d += 7) v ? yel.flat(f, c + d, .28, 3.6) : yel.flat(c + d, f, 3.6, .28);
      for (const e of [-1, 1]) { for (let s = -3; s <= 3; s++) v ? line.flat(f + s * 2.4, c + e * (B / 2 - 1.6), 1.1, 2.6) : line.flat(c + e * (B / 2 - 1.6), f + s * 2.4, 2.6, 1.1);
        const x = v ? f + e * 9.8 : c + e * 13, z = v ? c + e * 13 : f + e * 9.8, ry = v ? (e > 0 ? Math.PI : 0) : (e > 0 ? Math.PI / 2 : -Math.PI / 2);
        poles.push([x, 0, z, ry]); lampPool.push(v ? [f + e * 6.5, z] : [x, f + e * 6.5]); }
      // สายไฟพันกัน
      const a = -9.9; for (let s = 0; s < 4; s++) for (let q = 0; q < 6; q++) { const y = t => 8.6 + s * .28 - Math.sin(t * Math.PI) * (1.1 + s * .35), t0 = q / 6, t1 = (q + 1) / 6, L = P; v ? wires.push(f + a, y(t0), c - L / 2 + t0 * L, f + a, y(t1), c - L / 2 + t1 * L) : wires.push(c - L / 2 + t0 * L, y(t0), f + a, c - L / 2 + t1 * L, y(t1), f + a); }
    }
    line.mesh(new T.MeshPhongMaterial({ color: 0xb8bcb8 })); yel.mesh(new T.MeshPhongMaterial({ color: 0xc9992e }));
    const lampGeo = bake([[cyl(.1, .16, 8.6, 6), '#7b8387', 0, 4.3, 0], [box(3, .12, .12), '#7b8387', 1.5, 8.5, 0]], 'geo'); inst(lampGeo, matBody, poles);
    inst(bake([[box(1, .14, .4), '#ffe3a8', 2.8, 8.4, 0]], 'geo'), matGlow, poles);
    const pool = quads(); lampPool.forEach(([x, z]) => pool.flat(x, z, 21, 21, .06)); pool.mesh(addMat(glowTex('rgba(255,184,96,.8)')));
    const wg = new T.BufferGeometry(); wg.setAttribute('position', new T.Float32BufferAttribute(wires, 3)); scene.add(new T.LineSegments(wg, new T.LineBasicMaterial({ color: 0x0a1014 })));

    // ทางเท้าและอาคาร
    const walks = [], bays = [[], [], [], [], [], [], [], []], signs = quads(), trees = [], sideM = new T.MeshPhongMaterial({ color: 0xa39c90 }), roof = new T.MeshPhongMaterial({ color: 0x59564f });
    const types = [[3, 0, 1], [3, 1, 0], [4, 2, 1], [4, 3, 0], [2, 1, 1], [5, 0, 1], [3, 2, 1], [2, 3, 0]];
    const unit = (x, z, ry) => { const k = Math.floor(rnd() * 8), f = types[k][0]; bays[k].push([x, f * 1.75, z, ry, 7, f * 3.5, 12, pick(['#ffffff', '#ffe9d2', '#e3f0ee', '#f7dcd6', '#efeadb'])]);
      if (rnd() < .62) { const s = Math.floor(rnd() * 16), u = (s % 4) / 4, v = 1 - (Math.floor(s / 4) + 1) / 4; signs.wall(x + Math.sin(ry) * 6.25, 4.25, z + Math.cos(ry) * 6.25, 6.2, 1.5, ry, u, v, u + .25, v + .25); } };
    const treeAt = (x, z, s = 1) => trees.push([x, .2, z, rnd() * 6, s, s * (.85 + rnd() * .4), s]);
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
      const cx = nx(i) + P / 2, cz = nx(j) + P / 2, sp = SP[`${i},${j}`]; walks.push([cx, .12, cz, 0, B, .24, B]);
      rects.push([cx - B / 2 + 1, cz - B / 2 + 1, cx + B / 2 - 1, cz + B / 2 - 1]);
      if (!sp) { for (let k = 0; k < 7; k++) { const o = -21 + k * 7; rnd() < .93 ? unit(cx + o, cz - B / 2 + 10.5, Math.PI) : treeAt(cx + o, cz - B / 2 + 6); rnd() < .93 ? unit(cx + o, cz + B / 2 - 10.5, 0) : treeAt(cx + o, cz + B / 2 - 6); }
        for (let k = 0; k < 3; k++) { const o = -7 + k * 7; unit(cx - B / 2 + 10.5, cz + o, -Math.PI / 2); unit(cx + B / 2 - 10.5, cz + o, Math.PI / 2); } if (rnd() < .5) treeAt(cx - 24, cz + (rnd() - .5) * 40, .6); }
      else special(sp, cx, cz, treeAt);
    }
    rects.push([nx(1) - 11, nx(1) + 10, nx(1) + 11, nx(2) - 10], [nx(4) + 10, nx(4) - 11, nx(5) - 10, nx(4) + 11]);
    walks.push([nx(1), .12, nx(1) + P / 2, 0, R + 1, .24, B], [nx(4) + P / 2, .12, nx(4), 0, B, .24, R + 1]);
    for (let k = -H - 14; k <= H + 14; k += 7) { unit(k, -H - 21, 0); unit(k, H + 21, Math.PI); unit(-H - 21, k, Math.PI / 2); unit(H + 21, k, -Math.PI / 2); }
    inst(box(1, 1, 1), new T.MeshPhongMaterial({ color: 0x565d5c }), walks);
    const fr = types.map(t => facade(...t)); // หันหน้า +z
    bays.forEach((l, k) => { if (!l.length) return; const fm = new T.MeshPhongMaterial({ map: fr[k][0], emissiveMap: fr[k][1], emissive: 0xffffff, emissiveIntensity: .95, shininess: 8 }); inst(box(1, 1, 1), [sideM, sideM, roof, roof, fm, fm], l); });
    const atlas = tex(1024, 1024, (g) => { SIGNS.forEach((s, i) => { const x = (i % 4) * 256, y = Math.floor(i / 4) * 256, c = SC[i % 8]; g.fillStyle = c[0]; g.fillRect(x + 2, y + 2, 252, 252); g.save(); g.translate(x + 128, y + 128); g.scale(1, 4.1); g.font = '700 46px Kanit, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; const w = g.measureText(s).width; g.scale(Math.min(1, 226 / w), Math.min(1, 226 / w)); g.fillStyle = c[1]; g.fillText(s, 0, 2); g.restore(); }); });
    signs.mesh(new T.MeshBasicMaterial({ map: atlas, color: 0xd8d8d8 }));
    const leaf = new T.IcosahedronGeometry(2.3, 0), leaf2 = new T.IcosahedronGeometry(1.7, 0);
    inst(bake([[cyl(.22, .34, 3.4, 6), '#5b4433', 0, 1.7, 0], [leaf, '#2f6b45', 0, 4.8, 0], [leaf2, '#3d8052', 1.4, 4.1, .7], [leaf2, '#285c3b', -1.2, 4.3, -.8]], 'geo'), matBody, trees);
  }
  function label(txt, w, h, bg, fg, x, y, z, ry = 0) { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map: tex(1024, Math.round(1024 * h / w), (g, W1, H1) => paintLabel(g, W1, H1, txt, bg, fg)) })); m.position.set(x, y, z); m.rotation.y = ry; scene.add(m); return m; }
  function paintLabel(g, w, h, txt, bg, fg) { g.fillStyle = bg; g.fillRect(0, 0, w, h); g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; let s = h * .62; g.font = `700 ${s}px Kanit, sans-serif`; const m = g.measureText(txt).width; if (m > w * .92) { s *= w * .92 / m; g.font = `700 ${s}px Kanit, sans-serif`; } g.fillText(txt, w / 2, h * .54); }
  const pool = (x, z, s, c, y = .3) => { const q = new T.Mesh(new T.PlaneGeometry(s, s), addMat(glowTex(c))); q.rotation.x = -Math.PI / 2; q.position.set(x, y, z); scene.add(q); return q; };

  function special(k, x, z, tree) {
    const add = m => { m.position.set(x, .24, z); scene.add(m); return m; };
    if (k === 'hq') {
      add(bake([[box(44, 9, 18), '#eef0ec', 0, 4.5, -8], [box(45, .7, 19.4), '#d3152b', 0, 9.2, -8], [box(45, .5, 6), '#d9dcd8', 0, 5.2, 3.6], [box(.5, 5, .5), '#c9ccc8', -21.5, 2.5, 6], [box(.5, 5, .5), '#c9ccc8', 21.5, 2.5, 6], [box(.5, 5, .5), '#c9ccc8', 7, 2.5, 6],
        [box(24, 4.4, .3), '#3b444a', -8, 2.4, 1.1], [box(48, .1, 22), '#9ba19c', 0, .05, 14], [box(1.3, 2.1, .6), '#b32027', 17, 1, 2.6], [box(3.4, .9, 1), '#6b4a30', 13, .5, 5]]));
      add(bake([[box(23.4, 3.9, .2), '#fff0cc', -8, 2.3, 1.3], [box(7, 2.2, .2), '#dff1ff', 14, 2.6, 1.15], [box(3, 1.6, .2), '#ffe2a4', -15, 7, 1.1], [box(3, 1.6, .2), '#ffe2a4', -5, 7, 1.1], [box(3, 1.6, .2), '#dff1ff', 16, 7, 1.1]], true));
      add(bake([[cyl(.12, .12, 1.6, 6), '#5d666a', -14, 3.6, 1.6], [box(3.6, 2.4, 1.2), '#5d6b70', -14, .9, 2], [box(4, .16, 1.6), '#a77a4c', -4, 1.1, 2.2], [box(.6, 1.7, .6), '#e8641b', -8, .9, 2.4]]));
      hqSign = label('มูลนิธิกู้ภัย', 30, 3, '#fff', '#c01022', x, 11.3, z + 1.9); label('กู้ชีพ กู้ภัย บรรเทาสาธารณภัย', 22, 1.3, '#14508c', '#fff', x - 8, 5.3, z + 6.75);
      pool(x - 6, z + 14, 46, 'rgba(255,214,150,.55)'); tree(x - 25, z + 24, .8); tree(x + 25, z + 23, .8);
      W.places.hq = { x: x, z: nx(3) - 6.2, n: 'มูลนิธิ' };
    } else if (k === 'hosp') {
      add(bake([[box(46, 22, 22), '#e9eff0', 0, 11, -10], [box(18, 28, 16), '#f6f9f9', -8, 14, -10], [box(20, .8, 12), '#c7d2d4', 10, 5, 7], [box(.7, 5, .7), '#aab4b6', 1, 2.5, 12], [box(.7, 5, .7), '#aab4b6', 19, 2.5, 12], [box(50, .1, 26), '#8f9998', 0, .05, 14]]));
      const w = []; for (let f = 0; f < 6; f++) for (let i = 0; i < 13; i++) if (rnd() < .7) w.push([box(2.2, 1.7, .2), pick(['#e8f7ff', '#fff2cf', '#cfeaf5']), -20 + i * 3.3, 3.4 + f * 3.3, i > 2 && i < 7 ? -1.9 : 1.1]); w.push([box(17, 3.6, .2), '#f3fbff', 10, 2.2, 1.2]); add(bake(w, true));
      label('โรงพยาบาลเมือง', 17, 2.4, '#0c6b58', '#fff', x - 8, 25.6, z - 1.8); label('ฉุกเฉิน', 9, 1.7, '#d3152b', '#fff', x + 10, 5.6, z + 13.1); pool(x + 8, z + 16, 44, 'rgba(210,240,255,.55)'); tree(x - 24, z + 20); tree(x - 24, z + 8);
      W.places.hosp = { x: x + 8, z: nx(2) - 6.2, n: 'รพ.' };
    } else if (k === 'temple') {
      const roofs = (w, l, y) => { const s = [[-w, 0], [0, w * .95], [w, 0]]; const g = new T.Shape(); s.forEach((p, i) => i ? g.lineTo(...p) : g.moveTo(...p)); const e = new T.ExtrudeGeometry(g, { depth: l, bevelEnabled: false }); e.translate(0, y, -l / 2); return e; };
      add(bake([[box(26, 1.4, 38), '#d8d3c8', 12, .7, 0], [box(16, 7, 28), '#f4efe2', 12, 4.6, 0], [roofs(10.5, 32, 8), '#c4551d', 12, 0, 0], [roofs(8, 36, 10.4), '#2c7a4a', 12, 0, 0], [roofs(5.6, 38, 13), '#c4551d', 12, 0, 0], [cyl(.05, .3, 4, 5), '#ffcf4a', 12, 19.6, 19], [cyl(.05, .3, 4, 5), '#ffcf4a', 12, 19.6, -19]]));
      const cols = []; for (let i = 0; i < 6; i++) cols.push([cyl(.5, .5, 7, 8), '#ffe2a0', 5, 4.6, -12 + i * 4.8], [cyl(.5, .5, 7, 8), '#ffe2a0', 19, 4.6, -12 + i * 4.8]); add(bake(cols, true)); pool(x + 12, z, 60, 'rgba(255,200,90,.5)'); [-22, -10, 6, 20].forEach(o => tree(x - 18, z + o));
    } else if (k === 'temple2') {
      const prof = [[9, 0], [9, 2], [7.4, 2.2], [7.4, 4], [6, 4.4], [6.4, 6], [5.8, 9], [3.6, 12], [2.4, 13], [2.6, 14], [1.8, 15], [1.2, 19], [.5, 24], [.05, 29]].map(p => new T.Vector2(...p));
      const c = new T.Mesh(new T.LatheGeometry(prof, 20), new T.MeshPhongMaterial({ color: 0xffc23d, emissive: 0x7a4a08, shininess: 90, specular: 0xffe6a0 })); c.position.set(x, .24, z); scene.add(c); pool(x, z, 62, 'rgba(255,196,80,.7)'); [[-20, -18], [20, -20], [-19, 19], [20, 19]].forEach(p => tree(x + p[0], z + p[1]));
    } else if (k === 'fair') {
      const col5 = ['#e23b3b', '#f4c430', '#2d8fd5', '#f07ab0', '#36a567'], st = [], gl = [];
      for (let i = 0; i < 12; i++) { const a = -22 + (i % 6) * 6, b = i < 6 ? 20 : 11; st.push([box(5, .25, 4), col5[i % 5], a, 3.2, b, 0, .16], [box(4.4, 1.1, 1.6), '#a5794f', a, .55, b], [cyl(.07, .07, 3, 5), '#ccc', a - 2.3, 1.5, b + 1.8], [cyl(.07, .07, 3, 5), '#ccc', a + 2.3, 1.5, b + 1.8]); gl.push([box(4, .12, .12), '#fff3c4', a, 2.8, b], [box(1.4, .3, .8), pick(['#ffb347', '#ff7a5c', '#ffe27a']), a, 1.3, b]); }
      add(bake(st)); add(bake(gl, true)); add(bake([[cyl(.4, .7, 20, 6), '#d8dde0', 7, 9, -14, 0, 0, .35], [cyl(.4, .7, 20, 6), '#d8dde0', 15, 9, -14, 0, 0, -.35], [cyl(4, 6, 6, 8), '#f07ab0', -14, 3, -14]]));
      const wp = []; for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2, X = Math.cos(a) * 14, Y = Math.sin(a) * 14; wp.push([box(28, .16, .16), i % 2 ? '#ff5470' : '#ffd447', 0, 0, 0, 0, 0, a], [box(2, 1.7, 1.7), col5[i % 5], X, Y, 0]); for (let q = 0; q < 4; q++) { const b = a + q * Math.PI / 24; wp.push([box(3.8, .22, .22), q % 2 ? '#fff6d0' : '#6fe0ff', Math.cos(b) * 14, Math.sin(b) * 14, 0, 0, 0, b + Math.PI / 2]); } }
      wheel = bake(wp, true); wheel.position.set(x + 11, 18.6, z - 14); scene.add(wheel); pool(x, z + 12, 64, 'rgba(255,170,90,.75)'); pool(x + 11, z - 14, 44, 'rgba(255,90,140,.5)'); label('งานวัดประจำปี', 16, 2.2, '#d3152b', '#ffe36a', x, 5.4, z + 26);
    } else if (k === 'park' || k === 'park2') {
      const g = new T.Mesh(box(B - 6, .1, B - 6), new T.MeshPhongMaterial({ color: 0x2d5a3a })); g.position.set(x, .3, z); scene.add(g);
      if (k === 'park') { const p = new T.Mesh(new T.CircleGeometry(15, 28), new T.MeshPhongMaterial({ color: 0x1b4a5c, shininess: 120, specular: 0x9fd0e0 })); p.rotation.x = -Math.PI / 2; p.position.set(x, .4, z); scene.add(p); }
      for (let i = 0; i < 13; i++) { const a = i / 13 * 6.28; tree(x + Math.cos(a) * 21, z + Math.sin(a) * 21, .9 + rnd() * .5); } pool(x, z, 40, 'rgba(160,220,255,.28)', .45);
    } else if (k === 'office' || k === 'school') {
      const o = k === 'office'; add(bake([[box(40, 8, 14), o ? '#f0ead9' : '#f2d9a8', 0, 4, -8], [box(43, 1, 17), o ? '#2d5f8c' : '#a83a2b', 0, 8.5, -8], [box(14, 3, 8), o ? '#f0ead9' : '#f2d9a8', 0, 1.5, 1], [box(48, .1, 24), '#87908a', 0, .05, 14], [cyl(.1, .14, 13, 6), '#e5e8e6', 14, 6.5, 12], [box(3, .36, .05), '#d3152b', 15.6, 12.4, 12], [box(3, .36, .05), '#fff', 15.6, 12.05, 12], [box(3, .7, .05), '#22408c', 15.6, 11.5, 12], [box(3, .36, .05), '#fff', 15.6, 10.95, 12], [box(3, .36, .05), '#d3152b', 15.6, 10.6, 12]]));
      const w = []; for (let i = 0; i < 10; i++) if (rnd() < .5) w.push([box(2.4, 1.8, .2), '#ffeec2', -18 + i * 4, 6, -.95]); w.push([box(5, 2.2, .2), '#ffeec2', 0, 1.3, 5.1]); add(bake(w, true));
      label(o ? 'ที่ว่าการอำเภอ' : 'โรงเรียนวัดเมือง', 14, 1.9, o ? '#14508c' : '#8c2a1e', '#fff', x, 4.4, z + 5.2); pool(x, z + 12, 36, 'rgba(255,220,160,.4)'); tree(x - 22, z + 18); tree(x + 22, z + 20);
    } else if (k === 'gas') {
      add(bake([[box(30, 1.2, 16), '#f3f5f4', 0, 7, 8], [box(30.2, .4, 16.2), '#1f8a5b', 0, 7.5, 8], [cyl(.4, .4, 7, 8), '#ccd2d0', -9, 3.5, 8], [cyl(.4, .4, 7, 8), '#ccd2d0', 9, 3.5, 8], [box(2, 2.2, 1), '#e2571e', -9, 1.2, 11], [box(2, 2.2, 1), '#e2571e', 9, 1.2, 11], [box(30, 5, 10), '#e8ebe8', 0, 2.5, -16]])); add(bake([[box(27, .1, 13), '#ffffff', 0, 6.35, 8], [box(26, 3, .2), '#f1fbff', 0, 2.2, -10.9]], true)); pool(x, z + 8, 54, 'rgba(230,245,255,.75)'); label('ปั๊มน้ำมัน', 9, 1.2, '#1f8a5b', '#fff', x, 7, z + 16.15);
    }
  }

  // ---------- รถ ----------
  const wheels = (r, w, zs) => zs.flatMap(z => [-1, 1].flatMap(s => [[cyl(r, r, .32, 12), '#15191c', s * w, r, z, 0, 0, Math.PI / 2], [cyl(r * .55, r * .55, .34, 8), '#aab2b6', s * (w + .01), r, z, 0, 0, Math.PI / 2]]));
  function sedan(c, top) {
    const g = new T.Group(); g.add(bake([[ext([[-2.2, .4], [-2.2, .95], [-1.7, 1.02], [1.1, .98], [2.2, .8], [2.25, .4]], 1.8), c], [ext([[-1.6, 1], [-1.05, 1.5], [.35, 1.5], [1.1, .98]], 1.56), '#18232a'], [ext([[-1, 1.46], [-.9, 1.55], [.25, 1.55], [.38, 1.46]], 1.6), top || c], ...wheels(.34, .82, [-1.4, 1.4])]));
    g.add(bake([[box(.4, .16, .05), '#fff6d8', -.6, .72, 2.25], [box(.4, .16, .05), '#fff6d8', .6, .72, 2.25], [box(.4, .14, .05), '#ff2a1c', -.6, .84, -2.22], [box(.4, .14, .05), '#ff2a1c', .6, .84, -2.22]].concat(top ? [[box(.7, .22, .3), '#fff1a8', 0, 1.68, 0]] : []), true)); return g; }
  function pickup(c) { const g = new T.Group(); g.add(bake([[ext([[-2.6, .5], [-2.6, 1.15], [-.4, 1.15], [-.4, 1.08], [1.5, 1.08], [2.45, .95], [2.5, .45]], 1.85), c], [ext([[-.4, 1.08], [-.3, 1.78], [.75, 1.78], [1.5, 1.08]], 1.62), '#18232a'], [box(1.66, .08, 1.1), c, 0, 1.8, .2], [box(1.5, .12, 1.9), '#23292c', 0, 1.16, -1.5], ...wheels(.42, .85, [-1.65, 1.6])])); g.add(bake([[box(.4, .18, .05), '#fff6d8', -.62, .85, 2.5], [box(.4, .18, .05), '#fff6d8', .62, .85, 2.5], [box(.2, .4, .05), '#ff2a1c', -.8, .9, -2.62], [box(.2, .4, .05), '#ff2a1c', .8, .9, -2.62]], true)); return g; }
  function tuktuk() { const g = new T.Group(); g.add(bake([[ext([[-1.3, .4], [-1.3, 1], [.3, .9], [.9, 1], [1.4, .7], [1.4, .4]], 1.3), '#1d63b5'], [box(1.4, .1, 2.3), '#f2c230', 0, 1.85, -.2], [cyl(.05, .05, 1, 5), '#ddd', -.6, 1.4, -1.2], [cyl(.05, .05, 1, 5), '#ddd', .6, 1.4, -1.2], [cyl(.05, .05, 1, 5), '#ddd', -.6, 1.4, .8], [cyl(.05, .05, 1, 5), '#ddd', .6, 1.4, .8], ...wheels(.3, .55, [-.9]), [cyl(.3, .3, .2, 12), '#15191c', 0, .3, 1.2, 0, 0, Math.PI / 2]])); g.add(bake([[box(.3, .2, .05), '#fff6d8', 0, .85, 1.42], [box(1.2, .08, .05), '#ff5a2a', 0, .8, -1.32], [box(1.2, .06, .06), '#7dffb0', 0, 1.77, .9]], true)); return g; }
  function bikeParts(c) { return [[cyl(.32, .32, .12, 12), '#14181b', 0, .32, .65, 0, 0, Math.PI / 2], [cyl(.32, .32, .12, 12), '#14181b', 0, .32, -.65, 0, 0, Math.PI / 2], [ext([[-.8, .55], [-.75, .85], [.1, .75], [.5, 1.05], [.65, .6], [0, .35]], .3), c], [box(.7, .06, .06), '#333', 0, 1.12, .5]]; }
  function motor() { const g = new T.Group(); g.add(bake([...bikeParts(pick(['#c62a2a', '#2566b0', '#222', '#e8a21c'])), [box(.42, .6, .3), pick(['#3b7a57', '#e2571e', '#44506b']), 0, 1.3, -.15], [new T.SphereGeometry(.19, 8, 6), pick(['#fff', '#d3152b', '#f2c230']), 0, 1.78, -.1]])); g.add(bake([[box(.16, .12, .05), '#fff6d8', 0, 1, .72], [box(.16, .1, .05), '#ff2a1c', 0, .75, -.82]], true)); return g; }

  function rescue() {
    const g = new T.Group();
    g.add(bake([[ext([[-2.75, .55], [-2.75, 1.25], [-.35, 1.25], [-.35, 1.18], [1.55, 1.16], [2.5, 1], [2.6, .5]], 1.95), '#f4f6f5'], [ext([[-.4, 1.16], [-.3, 1.95], [.78, 1.95], [1.58, 1.15]], 1.7), '#141e25'], [box(1.76, .1, 1.2), '#f4f6f5', 0, 1.98, .22],
      [ext([[-2.72, 1.2], [-2.6, 2.1], [-.42, 2.1], [-.42, 1.2]], 1.86), '#f4f6f5'], [box(1.98, .2, 5.1), '#d3152b', 0, .86, -.05], [box(1.985, .06, 5.1), '#1769c0', 0, 1.02, -.05], [box(1.2, .06, 1.8), '#596468', 0, 2.2, -1.5], [box(.08, .1, 2), '#c5ccce', -.7, 2.25, -1.5], [box(.08, .1, 2), '#c5ccce', .7, 2.25, -1.5], [box(.5, .22, 1.5), '#e8641b', 0, 2.36, -1.5],
      [box(1.7, .5, .14), '#30383c', 0, .72, 2.66], [cyl(.05, .05, 1.5, 5), '#30383c', 0, 1.05, 2.72, 0, 0, Math.PI / 2], [box(1.9, .14, .2), '#30383c', 0, .5, -2.82], [cyl(.02, .02, 1.3, 4), '#111', -.75, 2.6, .5], ...wheels(.46, .9, [-1.75, 1.7])]));
    g.add(bake([[box(.44, .2, .05), '#fffbe8', -.68, .92, 2.58], [box(.44, .2, .05), '#fffbe8', .68, .92, 2.58], [box(.18, .44, .05), '#ff2a1c', -.86, 1, -2.78], [box(.18, .44, .05), '#ff2a1c', .86, 1, -2.78]], true));
    const dt = tex(512, 160, (c, w, h) => { c.clearRect(0, 0, w, h); c.fillStyle = '#c01022'; c.font = '800 104px Kanit, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('กู้ภัย', w / 2, h * .56); });
    const dm = new T.MeshPhongMaterial({ map: dt, transparent: true, emissive: 0x331111 }); for (const s of [-1, 1]) { const p = new T.Mesh(new T.PlaneGeometry(1.9, .62), dm); p.position.set(s * .945, 1.66, -1.5); p.rotation.y = s * Math.PI / 2; g.add(p); }
    const bt = tex(512, 200, (c, w, h) => { c.fillStyle = '#d3152b'; c.fillRect(0, 0, w, h); c.fillStyle = '#fff'; c.font = '800 120px Kanit, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('1669', w / 2, h * .54); }); const bp = new T.Mesh(new T.PlaneGeometry(1.35, .5), new T.MeshBasicMaterial({ map: bt })); bp.position.set(0, 1.66, -2.69); bp.rotation.set(0, Math.PI, 0); bp.rotation.order = 'YXZ'; bp.rotation.x = .13; g.add(bp);
    const lb = new T.Mesh(box(.72, .2, .34), new T.MeshBasicMaterial({ color: 0xff1a1a })), rb = new T.Mesh(box(.72, .2, .34), new T.MeshBasicMaterial({ color: 0x2a6bff })); lb.position.set(-.42, 2.15, .3); rb.position.set(.42, 2.15, .3); g.add(lb, rb); g.userData = { lb, rb }; return g;
  }
  function boatM() { const g = new T.Group(); g.add(bake([[ext([[-2.8, .1], [-2.8, .8], [2.2, .8], [3.1, 1.05], [2.3, .1]], 1.9), '#8fa3a8'], [box(1.6, .1, 4.4), '#4f5f64', 0, .82, -.3], [box(1.7, .16, .4), '#c9a06a', 0, .95, -1.2], [box(1.7, .16, .4), '#c9a06a', 0, .95, .6], [box(.5, .9, .5), '#23292c', 0, 1, -2.9], [box(1.95, .14, 5), '#d3152b', 0, .66, -.3], [box(.7, .5, .8), '#e9e4d2', .3, 1.1, 1.5], [box(.6, .4, .6), '#d8c69a', -.4, 1.05, 1.6]]));
    for (const [x, z] of [[-.3, -2], [.4, -.4]]) { const p = person('#e8641b', '#233040', 1); p.position.set(x, .55, z); g.add(p); }
    const lb = new T.Mesh(box(.3, .3, .3), new T.MeshBasicMaterial({ color: 0xff1a1a })), rb = new T.Mesh(box(.3, .3, .3), new T.MeshBasicMaterial({ color: 0x2a6bff })); lb.position.set(-.7, 1.1, 2.3); rb.position.set(.7, 1.1, 2.3); g.add(lb, rb); g.userData = { lb, rb }; return g; }
  function person(top, bot, helmet, skin = '#c98f68') { return bake([[cyl(.13, .12, .8, 6), bot, -.14, .4, 0], [cyl(.13, .12, .8, 6), bot, .14, .4, 0], [box(.54, .68, .3), top, 0, 1.12, 0], [box(.56, .08, .32), '#eef3c4', 0, 1.1, 0], [cyl(.09, .08, .62, 5), top, -.36, 1.12, .08, 0, -.25], [cyl(.09, .08, .62, 5), top, .36, 1.12, .08, 0, -.25], [new T.SphereGeometry(.19, 8, 7), skin, 0, 1.66, 0], [new T.SphereGeometry(.22, 8, 5, 0, 6.3, 0, 1.5), helmet ? '#fff' : '#2a1d18', 0, 1.7, 0]]); }
  function lying(top, skin) { const p = person(top, '#3c4658', 0, skin); p.rotation.x = -Math.PI / 2; p.position.y = .45; return p; }

  // ---------- รถบนถนน (ชิดซ้าย) ----------
  const LANE = 4.1;
  function spawnCars() { const mk = [() => sedan('#c9ced1'), () => sedan('#ef6fa6', '#ef6fa6'), () => sedan('#1f7a4a', '#f2c230'), () => pickup('#3b4a58'), () => pickup('#a9322c'), () => sedan('#24323c'), motor, motor, motor, tuktuk];
    for (let i = 0; i < 30; i++) { const m = mk[i % 10](); scene.add(m); const c = { m, a: [Math.floor(Math.random() * 7), Math.floor(Math.random() * 7)], h: 0, sp: 8 + Math.random() * 5, v: 6, off: 0, small: i % 10 > 5 && i % 10 < 9 }; c.b = step(c.a, null); const d = dir(c.a, c.b); c.x = nx(c.a[0]) + d[0] * (R / 2 + Math.random() * B); c.z = nx(c.a[1]) + d[1] * (R / 2 + Math.random() * B); c.x += d[1] * LANE; c.z -= d[0] * LANE; c.ph = 1; c.h = Math.atan2(d[0], d[1]); cars.push(c); } }
  const dir = (a, b) => [Math.sign(b[0] - a[0]), Math.sign(b[1] - a[1])];
  const nb = a => [[1, 0], [-1, 0], [0, 1], [0, -1]].map(d => [a[0] + d[0], a[1] + d[1]]).filter(b => b[0] >= 0 && b[0] <= N && b[1] >= 0 && b[1] <= N && open(a, b));
  function step(a, from) { let o = nb(a); if (from && o.length > 1) o = o.filter(b => b[0] !== from[0] || b[1] !== from[1]); return o[Math.floor(Math.random() * o.length)]; }
  function traffic(dt) {
    const pl = player;
    for (const c of cars) {
      if (W.mood.flood) { c.m.visible = false; continue; } c.m.visible = true;
      const d = dir(c.a, c.b), dist = Math.hypot(pl.x - c.x, pl.z - c.z), near = W.siren && dist < 42 && W.mode === 'drive';
      c.off += ((near ? 2.9 : 0) - c.off) * dt * 2.4;
      const L = LANE + c.off, end = c.ph; const tx = (end ? nx(c.b[0]) - d[0] * R / 2 : nx(c.a[0]) + d[0] * R / 2) + d[1] * L, tz = (end ? nx(c.b[1]) - d[1] * R / 2 : nx(c.a[1]) + d[1] * R / 2) - d[0] * L;
      let dx = tx - c.x, dz = tz - c.z, l = Math.hypot(dx, dz) || 1;
      const fx = Math.sin(c.h), fz = Math.cos(c.h); let want = near ? c.sp * .3 : c.sp;
      const rx = pl.x - c.x, rz = pl.z - c.z, ah = rx * fx + rz * fz, sd = Math.abs(rx * fz - rz * fx); if (ah > 0 && ah < 10 && sd < 2.4) want = 0;
      for (const o of cars) if (o !== c) { const ox = o.x - c.x, oz = o.z - c.z, a = ox * fx + oz * fz; if (a > 0 && a < 7.5 && Math.abs(ox * fz - oz * fx) < 1.5 && Math.cos(o.h - c.h) > .5) { want = Math.min(want, o.v * .8); break; } }
      if (c.stun > 0) { c.stun -= dt; want = 0; }
      c.v += (want - c.v) * Math.min(1, dt * 2.5); const mv = Math.min(l, c.v * dt); c.x += dx / l * mv; c.z += dz / l * mv;
      if (l < 1.2) { if (c.ph) { const n = step(c.b, c.a); c.a = c.b; c.b = n; c.ph = 0; } else c.ph = 1; }
      if (c.v > .5) { let th = Math.atan2(dx, dz), dh = Math.atan2(Math.sin(th - c.h), Math.cos(th - c.h)); c.h += dh * Math.min(1, dt * 5); }
      c.m.position.set(c.x, 0, c.z); c.m.rotation.y = c.h;
      if (W.mode === 'drive' && dist < (c.small ? 2.1 : 2.9)) { const imp = Math.abs(pl.v), k = 1 / (dist || 1); c.x -= rx * k * .9; c.z -= rz * k * .9; c.stun = 1.6; if (imp > 7 && !(pl.cd > 0)) { pl.cd = 1; W.onCrash && W.onCrash(imp, true); } pl.v *= .55; }
    }
  }

  // ---------- ขับรถ ----------
  function drive(dt, inp) {
    const p = player, f = W.mood.flood, max = (f ? (p.boat ? 23 : 11) : 31) * (p.boost ? 1.18 : 1) * (p.cond < 35 ? .75 : 1), grip = (W.mood.rain ? .72 : 1) * (p.tyre ? 1.3 : 1) * (f && p.boat ? .45 : 1);
    p.cd -= dt; const thr = inp.gas - inp.brake;
    if (thr > 0) p.v += (max - p.v) * dt * (p.v < 0 ? 3 : .72) * thr; else if (thr < 0) p.v += (p.v > 0 ? -34 : -10) * dt * Math.min(1, grip + .2); else p.v -= p.v * dt * .55;
    p.v = Math.max(-9, Math.min(max, p.v)); p.st += (inp.steer - p.st) * Math.min(1, dt * 7);
    const turn = p.st * Math.min(1, Math.abs(p.v) / 7) * (1.95 - Math.abs(p.v) / max * .85) * Math.sign(p.v || 1); p.h -= turn * dt;
    const fx = Math.sin(p.h), fz = Math.cos(p.h); p.vx += (fx * p.v - p.vx) * Math.min(1, dt * 9 * grip); p.vz += (fz * p.v - p.vz) * Math.min(1, dt * 9 * grip);
    const ox = p.x, oz = p.z; p.x += p.vx * dt; p.z += p.vz * dt; let hit = 0; const rad = 1.7;
    for (const [a, b, c, d] of rects) { if (p.x < a - rad || p.x > c + rad || p.z < b - rad || p.z > d + rad) continue; const qx = Math.max(a, Math.min(c, p.x)), qz = Math.max(b, Math.min(d, p.z)); let ex = p.x - qx, ez = p.z - qz, l = Math.hypot(ex, ez); if (l === 0) { p.x = ox; p.z = oz; hit = Math.abs(p.v); p.v *= -.2; break; } if (l < rad) { ex /= l; ez /= l; p.x = qx + ex * rad; p.z = qz + ez * rad; const vn = -(p.vx * ex + p.vz * ez); if (vn > 0) { hit = Math.max(hit, vn); p.vx += ex * vn; p.vz += ez * vn; p.v *= 1 - Math.min(.8, vn / 24); } } }
    for (const k of ['x', 'z']) if (Math.abs(p[k]) > LIM) { p[k] = Math.sign(p[k]) * LIM; const vk = Math.abs(p['v' + k]); hit = Math.max(hit, vk); p['v' + k] = 0; p.v *= 1 - Math.min(.7, vk / 28); }
    if (hit > 9 && !(p.cd > 0)) { p.cd = 1; W.onCrash && W.onCrash(hit, false); }
    p.dist += Math.hypot(p.x - ox, p.z - oz);
  }

  // ---------- เส้นทาง ----------
  function anchor(x, z) { let best = null; for (let i = 0; i <= N; i++) for (let k = 0; k < N; k++) for (const v of [0, 1]) { if (closed.has(v ? `v,${i},${k}` : `h,${k},${i}`)) continue; const f = nx(i), a = nx(k), b = a + P; const px = v ? f : Math.max(a, Math.min(b, x)), pz = v ? Math.max(a, Math.min(b, z)) : f, d = Math.hypot(px - x, pz - z); if (!best || d < best.d) best = { d, x: px, z: pz, a: v ? [i, k] : [k, i], b: v ? [i, k + 1] : [k + 1, i] }; } return best; }
  W.route = (x1, z1, x2, z2) => {
    const s = anchor(x1, z1), e = anchor(x2, z2), key = n => n[0] + n[1] * 7, d = Array(49).fill(1e9), pr = {}, D = (n, p) => Math.abs(nx(n[0]) - p.x) + Math.abs(nx(n[1]) - p.z);
    if (key(s.a) === key(e.a) && key(s.b) === key(e.b)) return [[s.x, s.z], [e.x, e.z]];
    const q = [s.a, s.b]; q.forEach(n => d[key(n)] = D(n, s)); while (q.length) { q.sort((a, b) => d[key(a)] - d[key(b)]); const n = q.shift(); for (const m of nb(n)) if (d[key(n)] + P < d[key(m)] - .01) { d[key(m)] = d[key(n)] + P; pr[key(m)] = n; q.push(m); } }
    let n = d[key(e.a)] + D(e.a, e) < d[key(e.b)] + D(e.b, e) ? e.a : e.b; const out = [[e.x, e.z]]; while (n) { out.unshift([nx(n[0]), nx(n[1])]); n = pr[key(n)]; } out.unshift([s.x, s.z]); return out; };
  W.setRoute = pts => { const o = chev, m = new T.Object3D(); let k = 0; if (pts) for (let i = 0; i < pts.length - 1 && k < 150; i++) { const [ax, az] = pts[i], [bx, bz] = pts[i + 1], l = Math.hypot(bx - ax, bz - az); for (let d = 6; d < l && k < 150; d += 7) { m.position.set(ax + (bx - ax) * d / l, W.mood.flood ? .95 : .1, az + (bz - az) * d / l); m.rotation.y = Math.atan2(bx - ax, bz - az); m.updateMatrix(); o.setMatrixAt(k++, m.matrix); } } o.count = k; o.instanceMatrix.needsUpdate = true; };

  // ---------- จุดเกิดเหตุ ----------
  W.spot = (minD) => { for (let t = 0; t < 60; t++) { const i = Math.floor(Math.random() * 7), k = Math.floor(Math.random() * 6), v = Math.random() < .5; if (closed.has(v ? `v,${i},${k}` : `h,${k},${i}`)) continue; const c = nx(k) + P / 2 + (Math.random() - .5) * 28, f = nx(i), s = i === 0 ? 1 : i === N ? -1 : Math.random() < .5 ? 1 : -1; const x = v ? f + s * 6 : c, z = v ? c : f + s * 6; if (Math.hypot(x - player.x, z - player.z) > (minD || 90) || t > 55) return { x, z, v, s }; } return { x: 0, z: nx(3) - 6, v: false, s: -1 }; };
  W.placeScene = (sp, kind) => {
    W.clearScene(); props = new T.Group(); props.position.set(sp.x, W.mood.flood ? .55 : 0, sp.z); props.rotation.y = sp.v ? (sp.s > 0 ? -Math.PI / 2 : Math.PI / 2) : (sp.s > 0 ? Math.PI : 0); // หน้าเข้าหาถนน = +z
    const add = (m, x = 0, y = 0, z = 0, ry = 0) => { m.position.set(x, y, z); m.rotation.y = ry; props.add(m); return m; };
    const cone = [[cyl(.05, .3, .8, 8), '#f0541e', 0, .4, 0], [cyl(.17, .21, .16, 8), '#fff', 0, .45, 0], [box(.7, .06, .7), '#f0541e', 0, .03, 0]]; if (!W.mood.flood) for (const x of [-6, -3, 3.4, 6.4]) add(bake(cone), x, 0, 2.6);
    if (kind === 'bike') { const b = bake(bikeParts('#c62a2a')); b.rotation.set(0, .6, 1.4); b.position.set(-2.2, .3, .6); props.add(b); const l = lying('#e9e2d0'); l.position.set(.8, .3, .2); props.add(l); add(bake([[new T.SphereGeometry(.22, 8, 6), '#f2c230', 0, .22, 0]]), 2, 0, .9); }
    else if (kind === 'crash') { const c = sedan('#3f7fb5'); add(c, 0, 0, -.6, Math.PI / 2 + .25); add(bake([[cyl(.24, .3, 9, 8), '#a7aca9', 0, 4.5, 0, 0, 0, .12], [box(2.4, .14, .14), '#a7aca9', -.5, 8.4, 0]]), 2.9, 0, -1.2); add(bake([[box(1.2, .06, 1), '#3f7fb5', 0, .9, 0, 0, .5, .3]]), 1.7, 0, -.4); for (let i = 0; i < 5; i++) { const s = new T.Sprite(new T.SpriteMaterial({ map: W.smoke, transparent: true, opacity: .3, depthWrite: false, color: 0xb9c2c6 })); s.userData.sm = i / 5; props.add(s); } }
    else if (kind === 'snake' || kind === 'lizard') { const sn = kind === 'snake', pts = []; for (let i = 0; i < 10; i++) pts.push(V(Math.sin(i * .9) * .45, .12 + (sn && i > 7 ? (i - 7) * .35 : 0), i * .32 - 1.4)); const m = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts), 30, sn ? .11 : .2, 6), new T.MeshPhongMaterial({ color: sn ? 0x6b5a35 : 0x4b5140, shininess: 60 })); m.userData.wig = 1; add(m, 0, .25, -.4, 1.2); add(bake(sn ? [[box(.5, .5, .08), '#8a7343', 0, 0, 0], [box(.2, .14, .3), '#8a7343', 0, .28, .1]] : [[box(.34, .22, .6), '#4b5140', 0, -.55, 0]]), 1.35, 1.05, -.1, 1.2); add(person('#d98aa8', '#6b5a7a'), -3, .2, -2, .8); }
    else if (kind === 'taxi') { add(sedan('#ef6fa6', '#ef6fa6'), 0, 0, 0, Math.PI / 2); const l = lying('#f0b5c6'); l.position.set(2.8, .3, -1.6); props.add(l); }
    else if (kind === 'pit') { add(bake([[cyl(1.5, 1.5, .7, 16), '#9a958a', 0, .5, -.6], [cyl(1.2, 1.2, .72, 16), '#0a0d0f', 0, .52, -.6], [cyl(.06, .06, 3.6, 6), '#d8a21c', -.9, 1.9, -.6, 0, 0, -.5], [cyl(.06, .06, 3.6, 6), '#d8a21c', .9, 1.9, -.6, 0, 0, .5], [cyl(.06, .06, 3.6, 6), '#d8a21c', 0, 1.9, -1.4, 0, .45], [cyl(.02, .02, 2.6, 4), '#eee', 0, 2.1, -.6], [box(.7, .5, .5), '#d3152b', 2.4, .5, -.4]])); }
    else if (kind === 'fire') { add(bake([[box(9, 8, 5), '#4a3a34', 0, 4, -8], [box(9.4, .5, 5.4), '#2a211e', 0, 8.2, -8]])); add(bake([[box(1.8, 1.6, .2), '#ff8a2a', -2.4, 5.4, -5.45], [box(1.8, 1.6, .2), '#ffb347', 1.6, 5.4, -5.45], [box(3, 2.6, .2), '#ff6a1f', 0, 1.7, -5.45]], true)); for (let i = 0; i < 9; i++) { const f = i < 6, s = new T.Sprite(new T.SpriteMaterial({ map: f ? W.lamp : W.smoke, transparent: true, depthWrite: false, blending: f ? T.AdditiveBlending : T.NormalBlending, color: f ? 0xffffff : 0x3a3d40 })); s.userData.fl = [i / 9, (i % 3 - 1) * 2.3, f]; props.add(s); } const l = lying('#c7a7a0'); l.position.set(0, .35, .2); props.add(l); }
    else if (kind === 'van') { const v = bake([[ext([[-2.7, .4], [-2.7, 2.1], [1.5, 2.1], [2.4, 1.2], [2.7, .9], [2.7, .4]], 1.9), '#e6e9ea'], [ext([[-2.4, 1.3], [-2.4, 1.9], [1.4, 1.9], [2.05, 1.3]], 1.94), '#18232a'], ...wheels(.36, .86, [-1.8, 1.8])]); v.rotation.set(0, 1.35, 1.52, 'YXZ'); v.position.set(-.6, 1, -1.4); props.add(v); [[2.6, .4, '#7da0b8'], [-3.4, .6, '#d9c27a']].forEach(([x, z, c]) => { const l = lying(c); l.position.set(x, .3, z); props.add(l); }); add(person('#c06a55', '#3a4250'), 4.2, 0, 1, -.8); }
    else if (kind === 'bags') { const g = []; for (let i = 0; i < 6; i++) g.push([box(.7, .6, .6), i % 2 ? '#f3f0e4' : '#d3152b', -1 + (i % 3) * .9, .4 + Math.floor(i / 3) * .62, -2]); add(bake(g), 0, 0, 0); for (let i = 0; i < 3; i++) add(person(pick(['#6f9fc0', '#c9a24a', '#a86a80']), '#46505c'), -2 + i * 1.6, .6, -3, .2); }
    else { const l = lying('#9fc3d6'); l.position.set(0, .4, -.4); props.add(l); }
    if (kind !== 'snake' && kind !== 'lizard') for (let i = 0; i < 3; i++) add(person(pick(['#7da0b8', '#c06a55', '#d9c27a', '#7a8f6a']), '#3a4250'), -4.4 + i * 1.3, .22, -3 - (i % 2) * .5, .5 - i * .2);
    crew = new T.Group(); [[1.9, 1.3, -2.3], [-1.3, 1.2, 2.5]].forEach(([x, z, r]) => { const p = person('#e8641b', '#1f2b3a', 1); p.position.set(x, 0, z); p.rotation.y = r; crew.add(p); }); crew.visible = false; props.add(crew); scene.add(props);
    beacon.visible = true; beacon.position.set(sp.x, 0, sp.z);
  };
  W.parkAt = sp => { const p = player, o = sp.v ? p.z - sp.z : p.x - sp.x, s = o >= 0 ? 1 : -1; if (sp.v) { p.x = sp.x - sp.s * 1.2; p.z = sp.z + s * 9.6; p.h = s > 0 ? Math.PI : 0; } else { p.z = sp.z - sp.s * 1.2; p.x = sp.x + s * 9.6; p.h = s > 0 ? -Math.PI / 2 : Math.PI / 2; } p.v = p.vx = p.vz = p.st = 0; W.snap(); };
  W.target = (x, z) => { beacon.visible = x != null; if (x != null) beacon.position.set(x, 0, z); };
  W.showCrew = b => { if (crew) crew.visible = b; }; W.clearScene = () => { if (props) { scene.remove(props); props.traverse(o => o.geometry && o.geometry.dispose()); props = crew = null; } beacon.visible = false; };

  // ---------- บรรยากาศ ----------
  function skyDome() { const g = new T.SphereGeometry(620, 24, 12), c = [], p = g.attributes.position, a = new T.Color('#0a2430'), b = new T.Color('#4b5a62'), d = new T.Color('#b0714e'); for (let i = 0; i < p.count; i++) { const h = Math.max(0, p.getY(i) / 620); const k = h < .16 ? d.clone().lerp(b, h / .16) : b.clone().lerp(a, Math.min(1, (h - .16) / .4)); k.convertSRGBToLinear(); c.push(k.r, k.g, k.b); } g.setAttribute('color', new T.Float32BufferAttribute(c, 3)); sky = new T.Mesh(g, new T.MeshBasicMaterial({ vertexColors: true, side: T.BackSide, fog: false, depthWrite: false })); scene.add(sky);
    const s = []; for (let i = 0; i < 420; i++) { const u = Math.random() * 6.28, v = .25 + Math.random() * 1.2; s.push(Math.cos(u) * Math.cos(v) * 580, Math.sin(v) * 580, Math.sin(u) * Math.cos(v) * 580); } const sg = new T.BufferGeometry(); sg.setAttribute('position', new T.Float32BufferAttribute(s, 3)); stars = new T.Points(sg, new T.PointsMaterial({ color: 0xdfeaf0, size: 1.7, sizeAttenuation: false, fog: false, transparent: true, opacity: .75 })); sky.add(stars);
    const mo = new T.Mesh(new T.CircleGeometry(20, 32), new T.MeshBasicMaterial({ color: 0xfff1cf, fog: false })); mo.position.set(-260, 260, -430); mo.lookAt(0, 0, 0); sky.add(mo); const hg = new T.Mesh(new T.PlaneGeometry(190, 190), addMat(glowTex('rgba(255,225,170,.4)'))); hg.position.copy(mo.position).multiplyScalar(.99); hg.lookAt(0, 0, 0); sky.add(hg); }
  function particles() {
    const rg = new T.BufferGeometry(); W.rp = new Float32Array(700 * 6); for (let i = 0; i < 700; i++) { const x = (Math.random() - .5) * 70, y = Math.random() * 26, z = (Math.random() - .5) * 70; W.rp.set([x, y, z, x + .12, y + 1.1, z], i * 6); } rg.setAttribute('position', new T.BufferAttribute(W.rp, 3)); rain = new T.LineSegments(rg, new T.LineBasicMaterial({ color: 0xa9c6d2, transparent: true, opacity: .4 })); rain.frustumCulled = false; scene.add(rain);
    fw = []; for (let i = 0; i < 5; i++) { const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(80 * 3), 3)); const p = new T.Points(g, new T.PointsMaterial({ size: 3.4, map: glowTex('#fff'), transparent: true, blending: T.AdditiveBlending, depthWrite: false, fog: false })); p.frustumCulled = false; p.userData = { t: -i * .7, d: Array.from({ length: 80 }, () => { const u = Math.random() * 6.28, v = Math.acos(2 * Math.random() - 1), r = 20 + Math.random() * 8; return [Math.sin(v) * Math.cos(u) * r, Math.cos(v) * r, Math.sin(v) * Math.sin(u) * r]; }) }; scene.add(p); fw.push(p); }
    lan = new T.Group(); for (let i = 0; i < 46; i++) { const s = new T.Sprite(new T.SpriteMaterial({ map: W.lamp, transparent: true, blending: T.AdditiveBlending, depthWrite: false, fog: false })); s.scale.set(5, 6.5, 1); s.position.set((Math.random() - .5) * 460, 20 + Math.random() * 130, (Math.random() - .5) * 460); lan.add(s); } scene.add(lan);
  }
  W.setMood = m => { W.mood = m || {}; const f = !!W.mood.flood; rain.visible = !!W.mood.rain; fw.forEach(p => p.visible = !!W.mood.fireworks); lan.visible = !!W.mood.lanterns; water.visible = f; truck.visible = !f || !player.boat; boat.visible = f && player.boat; stars.visible = !W.mood.rain; W.groundMat.shininess = W.mood.rain ? 110 : 12; W.groundMat.specular.set(W.mood.rain ? 0x8fa2aa : 0x222a30); scene.fog.far = W.mood.rain ? 200 : 300; scene.fog.color.set(W.mood.rain ? 0x2c3d45 : 0x33454d).convertSRGBToLinear(); };
  W.park = () => { const h = W.places.hq; Object.assign(player, { x: h.x - 4, z: h.z, h: Math.PI / 2, v: 0, vx: 0, vz: 0, st: 0 }); };
  W.sign = name => { hqSign.material.map = tex(1024, 102, (g, w, h) => paintLabel(g, w, h, name, '#fff', '#c01022')); hqSign.material.needsUpdate = true; };

  // ---------- เริ่มและวาด ----------
  W.init = canvas => {
    ren = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); ren.outputEncoding = T.sRGBEncoding; ren.toneMapping = T.ACESFilmicToneMapping; ren.toneMappingExposure = 1.25;
    scene = new T.Scene(); scene.fog = new T.Fog(0x33454d, 40, 300); cam = new T.PerspectiveCamera(58, 1, .3, 900); scene.add(hemi = new T.HemisphereLight(0x9cc0d2, 0x4b3a30, .62)); moon = new T.DirectionalLight(0xbcd6ea, .5); moon.position.set(-60, 90, -50); scene.add(moon); const warm = new T.DirectionalLight(0xffc68a, .34); warm.position.set(40, 40, 80); scene.add(warm);
    siren = new T.PointLight(0xff2020, 0, 46, 1.6); scene.add(siren); head = new T.SpotLight(0xfff0d0, 1.7, 60, .5, .7, 1.1); scene.add(head, head.target);
    W.smoke = glowTex('rgba(200,205,208,.6)'); W.lamp = tex(64, 80, g => { const r = g.createRadialGradient(32, 46, 2, 32, 40, 32); r.addColorStop(0, '#fff3c0'); r.addColorStop(.35, '#ff9a34'); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 80); });
    player = W.player = { x: 0, z: 0, h: 0, v: 0, vx: 0, vz: 0, st: 0, cd: 0, dist: 0, cond: 100 }; skyDome(); city(); particles();
    water = new T.Mesh(new T.PlaneGeometry(1200, 1200), new T.MeshPhongMaterial({ color: 0x2c3a36, transparent: true, opacity: .92, shininess: 140, specular: 0xc8d8d8 })); water.rotation.x = -Math.PI / 2; water.position.y = .62; scene.add(water);
    truck = rescue(); boat = boatM(); scene.add(truck, boat); const sh = new T.Mesh(new T.PlaneGeometry(4, 7.4), new T.MeshBasicMaterial({ map: tex(64, 64, g => { const r = g.createRadialGradient(32, 32, 6, 32, 32, 32); r.addColorStop(0, 'rgba(0,0,0,.75)'); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); }), transparent: true, depthWrite: false })); sh.rotation.x = -Math.PI / 2; sh.position.y = .05; truck.add(sh);
    glowR = new T.Mesh(new T.PlaneGeometry(30, 30), addMat(glowTex('rgba(255,30,30,.34)'))); glowB = new T.Mesh(new T.PlaneGeometry(30, 30), addMat(glowTex('rgba(40,90,255,.38)'))); beam = new T.Mesh(new T.PlaneGeometry(11, 24), addMat(tex(128, 256, g => { for (const x of [40, 88]) { g.save(); g.translate(x, 150); g.scale(.36, 1); const r = g.createRadialGradient(0, 20, 4, 0, 0, 104); r.addColorStop(0, 'rgba(255,238,200,.4)'); r.addColorStop(1, 'rgba(255,238,200,0)'); g.fillStyle = r; g.globalCompositeOperation = 'lighter'; g.fillRect(-110, -110, 220, 220); g.restore(); } }))); for (const m of [glowR, glowB, beam]) { m.rotation.order = 'YXZ'; m.rotation.x = -Math.PI / 2; scene.add(m); }
    const cs = new T.Shape(); [[0, 1.5], [1.1, .1], [1.1, -.9], [0, .5], [-1.1, -.9], [-1.1, .1]].forEach((p, i) => i ? cs.lineTo(...p) : cs.moveTo(...p)); const cg = new T.ShapeGeometry(cs); cg.rotateX(Math.PI / 2); chev = new T.InstancedMesh(cg, new T.MeshBasicMaterial({ color: 0x46d8ff, transparent: true, opacity: .8, side: T.DoubleSide, depthWrite: false }), 150); chev.count = 0; chev.frustumCulled = false; scene.add(chev);
    beacon = new T.Group(); const bt = tex(8, 128, g => { const l = g.createLinearGradient(0, 0, 0, 128); l.addColorStop(0, 'rgba(0,0,0,0)'); l.addColorStop(1, 'rgba(70,216,255,.3)'); g.fillStyle = l; g.fillRect(0, 0, 8, 128); }); const cy = new T.Mesh(new T.CylinderGeometry(3.4, 3.4, 34, 20, 1, true), addMat(bt, { side: T.DoubleSide })); cy.position.y = 17; const ring = new T.Mesh(new T.RingGeometry(6.4, 7.2, 36), new T.MeshBasicMaterial({ color: 0x46d8ff, transparent: true, opacity: .85, side: T.DoubleSide })); ring.rotation.x = -Math.PI / 2; ring.position.y = .74; beacon.add(cy, ring); beacon.visible = false; scene.add(beacon);
    spawnCars(); W.park(); W.setMood({}); W.resize(); };
  let cp, cl;
  W.pad = { r: 0, b: 0 }; // พื้นที่ที่แผงบังอยู่
  W.resize = () => { const w = innerWidth, h = innerHeight; ren.setPixelRatio(Math.min(devicePixelRatio || 1, W.low ? 1 : w < 800 ? 1.5 : 1.75)); ren.setSize(w, h, false); cam.aspect = w / h; cam.fov = w < h ? 70 : 58; W.pad.r || W.pad.b ? cam.setViewOffset(w, h, W.pad.r / 2, W.pad.b / 2, w, h) : cam.clearViewOffset(); cam.updateProjectionMatrix(); };
  W.snap = () => { cp = null; };
  W.update = (dt, inp) => {
    W.t += dt; const p = player, t = W.t; if (W.mode === 'drive') drive(dt, inp); else { p.v *= Math.exp(-dt * 5); p.vx = p.vz = 0; } traffic(dt);
    const f = W.mood.flood, v = f && p.boat ? boat : truck; v.position.set(p.x, f ? (p.boat ? .35 + Math.sin(t * 1.7) * .07 : 0) : 0, p.z); v.rotation.set(0, p.h, 0); v.rotation.order = 'YXZ'; v.rotation.z = (p.st * Math.abs(p.v) / 30) * .06; v.rotation.x = f && p.boat ? Math.sin(t * 1.3) * .025 - Math.abs(p.v) * .004 : 0;
    const on = W.siren, ph = Math.sin(t * 13) > 0, u = v.userData; u.lb.material.color.set(on ? (ph ? 0xff4a40 : 0x300505) : 0x7a1414); u.rb.material.color.set(on ? (ph ? 0x050a30 : 0x5a90ff) : 0x142a70);
    siren.position.set(p.x, 3.4, p.z); siren.color.set(ph ? 0xff2a20 : 0x2a60ff); siren.intensity = on ? 1.5 : 0; const gy = f ? .7 : .09; glowR.visible = on && ph; glowB.visible = on && !ph; glowR.position.set(p.x - 2, gy, p.z); glowB.position.set(p.x + 2, gy, p.z);
    const fx = Math.sin(p.h), fz = Math.cos(p.h); head.position.set(p.x + fx * 2.4, 1.6, p.z + fz * 2.4); head.target.position.set(p.x + fx * 20, .2, p.z + fz * 20); beam.position.set(p.x + fx * 14.6, gy + .02, p.z + fz * 14.6); beam.rotation.y = p.h + Math.PI;
    if (wheel) wheel.rotation.z += dt * .16; beacon.rotation.y += dt; const bs = 1 + Math.sin(t * 4) * .05; beacon.scale.set(bs, 1, bs); chev.material.opacity = .55 + Math.sin(t * 5) * .22;
    if (props) props.children.forEach(o => { if (o.userData.sm != null) { const q = (o.userData.sm + t * .22) % 1; o.position.set(1.6 + q * .8, 1 + q * 5, -.4); o.scale.setScalar(1.4 + q * 4); o.material.opacity = .34 * (1 - q); } if (o.userData.fl) { const [a, x, f] = o.userData.fl, q = (a + t * (f ? .8 : .18)) % 1; o.position.set(x + Math.sin(t * 3 + a * 9) * .2, f ? 2 + a * 5 + q * 1.6 : 8 + q * 9, -5.2); o.scale.setScalar(f ? 2.6 * (1 - q * .6) : 3 + q * 6); o.material.opacity = f ? .95 * (1 - q) : .5 * (1 - q); } if (o.userData.wig) o.rotation.y = 1.2 + Math.sin(t * 2) * .12; });
    if (rain.visible) { const a = W.rp; for (let i = 0; i < 700; i++) { const k = i * 6; let y = a[k + 1] - 34 * dt; if (y < 0) y += 26; a[k + 1] = y; a[k + 4] = y + 1.1; } rain.geometry.attributes.position.needsUpdate = true; rain.position.set(cam.position.x, 0, cam.position.z); }
    if (W.mood.fireworks) fw.forEach(q => { const d = q.userData; d.t += dt; if (d.t > 2.4 || !d.c) { if (d.c) d.t = -Math.random() * 1.4; const a = Math.random() * 6.28, r = 130 + Math.random() * 90; d.c = [p.x + Math.cos(a) * r, 80 + Math.random() * 45, p.z + Math.sin(a) * r]; q.material.color.setHSL(Math.random(), .9, .65); } const k = Math.max(0, d.t), e = 1 - Math.exp(-k * 2.2), A = q.geometry.attributes.position; d.d.forEach((o, i) => A.setXYZ(i, d.c[0] + o[0] * e, d.c[1] + o[1] * e - k * k * 4, d.c[2] + o[2] * e)); A.needsUpdate = true; q.material.opacity = d.t < 0 ? 0 : Math.max(0, 1 - k / 2.3); });
    if (lan.visible) lan.children.forEach((s, i) => { s.position.y += dt * (2 + i % 3); s.position.x += Math.sin(t * .4 + i) * dt; if (s.position.y > 170) s.position.y = 14; });
    if (f) water.position.y = .62 + Math.sin(t * .8) * .03;
    // กล้อง
    let np, nl; const nar = innerWidth < innerHeight ? 1.3 : 1;
    if (W.mode === 'drive') { const b = (9.2 + Math.abs(p.v) * .09) * nar; np = V(p.x - fx * b, 4.3 * nar + .3, p.z - fz * b); nl = V(p.x + fx * 7, 1.5, p.z + fz * 7);
      for (let k = 1; k > .3; k -= .12) { const x = p.x - fx * b * k, z = p.z - fz * b * k; if (!rects.some(q => x > q[0] + 2.2 && x < q[2] - 2.2 && z > q[1] + 2.2 && z < q[3] - 2.2) && Math.abs(x) < H + 13 && Math.abs(z) < H + 13) { np.set(x, 4.3 * nar + .3 + (1 - k) * 3, z); break; } } }
    else if (W.mode === 'scene' && props) { const q = props.position, a = props.rotation.y + Math.sin(t * .16) * .55, r = 10.5 * nar; np = V(q.x + Math.sin(a) * r, 4.6, q.z + Math.cos(a) * r); nl = V(q.x, .9, q.z); }
    else { const h = W.places.hq, a = Math.sin(t * .09) * .5 + .42; np = V(h.x - 4 + Math.sin(a) * 15.5 * nar, 3.1 + Math.sin(t * .13) * .5, h.z + Math.cos(a) * 15.5 * nar); nl = V(h.x - 4, 3.1, h.z - 3); }
    if (!cp) { cp = np; cl = nl; } else { const k = 1 - Math.exp(-dt * (W.mode === 'drive' ? 5.5 : 2.2)); cp.lerp(np, k); cl.lerp(nl, 1 - Math.exp(-dt * (W.mode === 'drive' ? 9 : 2.6))); }
    if (W.mode === 'drive') { cp.x = Math.max(-H - 12, Math.min(H + 12, cp.x)); cp.z = Math.max(-H - 12, Math.min(H + 12, cp.z)); }
    cam.position.copy(cp); if (W.shake > 0) { W.shake -= dt; cam.position.x += (Math.random() - .5) * W.shake; cam.position.y += (Math.random() - .5) * W.shake; } cam.lookAt(cl); sky.position.set(cam.position.x, 0, cam.position.z);
  };
  W.render = () => ren.render(scene, cam);
  W.map = { blocks: () => rects, nx, SP, cars };
  return W;
})();
