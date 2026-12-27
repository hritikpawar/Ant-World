globalThis.__SHOT = 1;
const { Stage } = await import('../engine/stage.js'); const { buildWorld } = await import('../world/layout.js'); const THREE = await import('three'); const { G } = await import('../engine/shading.js');
const q = new URLSearchParams(location.search), num = (k, d) => (q.has(k) ? +q.get(k) : d); const t0 = performance.now(); const w = buildWorld(); w.home.bake(); w.rival.bake(); console.log('world', performance.now() - t0 | 0);
const st = new Stage(document.getElementById('c'), q.get('q') || 'high'); await st.load(w); st.resize(innerWidth, innerHeight); console.log('load', performance.now() - t0 | 0);
if (q.has('dig')) { for (const p of w.home.prims) p.grow = 1; w.home.bake(); }
while (w.home.dirty.size + w.rival.dirty.size) st.terrain.update(null, 1e9);
const c = st.cam, p = q.get('p').split(',').map(Number), t = q.get('t').split(',').map(Number); const rel = q.has('abs') ? 0 : 1; c.fov = num('fov', 46); c.updateProjectionMatrix(); c.position.set(p[0], p[1] + rel * w.H(p[0], p[2]), p[2]); c.lookAt(t[0], t[1] + rel * w.H(t[0], t[2]), t[2]); c.updateMatrixWorld();
st.post.foc = num('foc', 8); st.post.aperture = num('ap', 1); if (q.has('saz')) st.setSun(num('saz', 2), num('sel', 0.6));
const under = w.H(p[0], p[2]) - c.position.y > 0.5; G.uUnder.value = under ? 1 : 0; st.setCave(Object.entries(w.home.nodes).filter(([, n]) => n.room && n.room.grow > 0.5).map(([k, n]) => ({ p: [n.room.c[0], n.room.c[1] + 1.5, n.room.c[2]], r: 20, c: [5.6, 4.7, 3.7] })));
if (q.has('cut')) { st.terrain.setCut(1); st.shadowR = 70; } st.post.final.uniforms.uExp.value = num('exp', 1.45);
st.flora.update(c.position); const f = new THREE.Vector3(t[0], t[1] + rel * w.H(t[0], t[2]), t[2]); st.render(0.016, f); st.render(0.016, f); console.log('tris', st.post.info.tris, 'calls', st.post.info.calls, 'ms', performance.now() - t0 | 0); window.READY = 1;
{ const rows = []; st.scene.traverse((o) => { if (o.isMesh && o.visible) { const g = o.geometry, n = (g.index ? g.index.count : g.attributes.position.count) / 3 * (o.isInstancedMesh ? o.count : g.instanceCount !== undefined && g.isInstancedBufferGeometry ? g.instanceCount : 1); rows.push([o.material.customProgramCacheKey?.(), Math.round(n), o.castShadow]); } }); rows.sort((a, b) => b[1] - a[1]); console.log(rows.slice(0, 16).map((r) => r.join(':')).join(' | ')); }
