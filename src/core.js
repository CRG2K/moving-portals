// Loads the compiled core (core/) and hands it the tables of the door computed by field.js.
// Takes the bytes of core.wasm, the compiled module, or the same program as plain JavaScript (core/core.plain.js, a function).
const Core = wasm => {
  const fns = 'sin cos tan atan atan2 log pow asinh asin exp',
    env = {
      ...Object.fromEntries(fns.split(' ').map(n => [n, Math[n]])),
      __powidf2: Math.pow,
      memcpy: (to, from, n) => (new Uint8Array(ex.memory.buffer).copyWithin(to, from, from + n), to),
      memset: (to, v, n) => (new Uint8Array(ex.memory.buffer).fill(v, to, to + n), to)
    },
    ex =
      typeof wasm == 'function'
        ? wasm({ env })
        : new WebAssembly.Instance(wasm instanceof WebAssembly.Module ? wasm : new WebAssembly.Module(wasm), { env })
            .exports,
    f64 = (p, n) => new Float64Array(ex.memory.buffer, p, n),
    i32 = (p, n) => new Int32Array(ex.memory.buffer, p, n),
    sets = new Map();
  // Tables for the solver F and the door angle cut. They are handed over once. There is room for eight angles per solver, and the
  // one not used for the longest time makes place for a new one.
  const door = (F, cut) => {
    const key = Math.round(cut * 1e4),
      L = sets.get(F.L) || sets.set(F.L, []).get(F.L),
      old = L.findIndex(s => s.key == key);
    if (old >= 0) {
      const s = L.splice(old, 1)[0];
      L.push(s);
      return s.id;
    }
    const D = F.door(cut),
      T = F.curlTable(cut),
      { M, N } = F,
      id = L.length < 8 ? ex.door_new(F.L, M, D.way.length, 2 * N * (F.L + 5)) : L.shift().id;
    if (id < 0) throw Error('no room for more doors');
    ex.door_set(id, cut, T.vj.length, T.ne);
    L.push({ key, id });
    let w = 0;
    const put = v => {
        f64(ex.door_at(id, w++), v.length).set(v);
      },
      ints = v => {
        i32(ex.door_at(id, w++), v.length).set(v);
      };
    put(D.Y.flat());
    put(D.nn.flat());
    put(D.wt);
    put(D.PG);
    put(D.PS);
    put(D.mean);
    put(D.G);
    put(T.vf);
    put(D.way.flatMap(v => v[2]));
    put(cut ? F.charge(cut) : new Float64Array(F.L + 5));
    ints(T.vj);
    ints(T.vi);
    ints(D.way.map(v => v[0]));
    ints(D.way.map(v => +v[1]));
    return id;
  };
  return { ex, f64, i32, door };
};
if (typeof module != 'undefined') module.exports = Core;
