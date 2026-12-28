// Field solver for a portal with two round mouths of radius 1.
//
// Field(L, nt, np) builds a solver. Its method now(mouths, G, cut) takes the positions, velocities and
// accelerations of the mouths and solves for the fields at that instant. Its method field(S, x) evaluates the
// result at a point x. The compiled core works with the same basis functions, and gets the tables of the door from door,
// curlTable and charge.
//
// Equations, per unit mass of the ball:
//   L = v.v/2 + A.v - phi, equal on both sides of the door
//   div A = 0,  curl curl A = 0,  lap phi = -2 w.w  with  w = curl A / 2
//   far away: A -> 0 and phi -> 0; now() adds uniform gravity G by working in a freely falling frame
//   at the rims: the weakest singularity
//   the potential of A grows by X on a trip through the portal (see flow). Only its rate of change acts on a ball, and phi contains it
//   acceleration of the ball: x'' = g + 2 x' x w  with  g = -dA/dt - grad phi
// In THEORY.md the growth X is part of A, and phi stands for what is phi + A.A/2 here.
//
// A mouth is an object {c, Q, V, O, a, dO}:
//   c    centre
//   Q    rotation matrix with columns u, v and n, n being the normal of the disc
//   V, O velocity and angular velocity
//   a, dO their time derivatives
//
// angle(y) returns the angle of a point around the rim: 0 in the plane outside the rim, pi inside it. It equals
// minus the phase of (x - p)^2 for the complex point p = c + i n. The door is the surface with angle pi + cut. It
// is a flat disc for cut = 0 and a dome for other values. The fields are independent of cut.

const TAU = 2 * Math.PI,
  wrap = a => a - TAU * Math.round(a / TAU);
const angle = y => Math.atan2(2 * y[2], y[0] * y[0] + y[1] * y[1] + y[2] * y[2] - 1); // y is given in the axes of the mouth

// Vectors are arrays of 3 numbers, rotation matrices arrays of 9 numbers in row order.
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const add = (a, b, k = 1) => [a[0] + k * b[0], a[1] + k * b[1], a[2] + k * b[2]];
const sc = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const mv = (M, v) => [
  M[0] * v[0] + M[1] * v[1] + M[2] * v[2],
  M[3] * v[0] + M[4] * v[1] + M[5] * v[2],
  M[6] * v[0] + M[7] * v[1] + M[8] * v[2]
];
const tv = (M, v) => [
  M[0] * v[0] + M[3] * v[1] + M[6] * v[2],
  M[1] * v[0] + M[4] * v[1] + M[7] * v[2],
  M[2] * v[0] + M[5] * v[1] + M[8] * v[2]
];
const mul = (A, B) => {
  const C = Array(9);
  for (let i = 0; i < 3; i++)
    for (let j = 0; j < 3; j++) C[3 * i + j] = A[3 * i] * B[j] + A[3 * i + 1] * B[3 + j] + A[3 * i + 2] * B[6 + j];
  return C;
};
// returns A B^T
const mt = (A, B) => {
  const C = Array(9);
  for (let i = 0; i < 3; i++)
    for (let j = 0; j < 3; j++)
      C[3 * i + j] = A[3 * i] * B[3 * j] + A[3 * i + 1] * B[3 * j + 1] + A[3 * i + 2] * B[3 * j + 2];
  return C;
};
const turn = (o, f) => {
  // returns the rotation matrix for a rotation at angular velocity o during time f
  const n = Math.hypot(...o);
  if (n < 1e-12) return [1, 0, 0, 0, 1, 0, 0, 0, 1];
  const [x, y, z] = o.map(v => v / n),
    c = Math.cos(n * f),
    s = Math.sin(n * f),
    d = 1 - c;
  return [
    c + x * x * d,
    x * y * d - z * s,
    x * z * d + y * s,
    y * x * d + z * s,
    c + y * y * d,
    y * z * d - x * s,
    z * x * d - y * s,
    z * y * d + x * s,
    c + z * z * d
  ];
};

// thru maps a point at mouth k to the same point at the other mouth. thruV maps its velocity as well.
const rel = (g, x) => tv(g.Q, add(x, g.c, -1)),
  lab = (g, y) => add(mv(g.Q, y), g.c);
const vat = (g, x) => add(g.V, cr(g.O, add(x, g.c, -1))); // velocity of mouth g at the point x
const thru = (g, k, x) => lab(g[k ^ 1], rel(g[k], x));
const thruV = (g, k, x, v) => {
  const y = thru(g, k, x);
  return [y, add(mv(g[k ^ 1].Q, tv(g[k].Q, add(v, vat(g[k], x), -1))), vat(g[k ^ 1], y))];
};

// L sets the number of basis functions, (L+1)^2 per mouth. The two sides of the door are compared at nt x np
// points.
const Field = (L = 5, nt = 7, np = 14) => {
  const PI = Math.PI,
    L1 = L + 1; // the vector potentials need functions of one order more
  const N = (L + 1) ** 2,
    M = nt * np;

  // Basis functions H = P_l^m(mu) q_l^m(ze) {cos, sin}(m az) in oblate coordinates. They are harmonic and have a
  // period of two trips around the rim.
  const idx = [],
    at = {};
  for (let l = 0; l <= L1; l++)
    for (let m = 0; m <= l; m++)
      for (let s = 0; s < (m ? 2 : 1); s++) {
        at[l + ',' + m + ',' + s] = idx.length;
        idx.push([l, m, s]);
      }
  const NN = idx.length,
    K = L1 + 1,
    tab = () => Array.from({ length: K + 1 }, () => new Float64Array(K + 2)),
    P = tab(),
    dP = tab(),
    q = tab(),
    dq = tab();
  const norm = (l, m) => {
    let f = 1;
    for (let i = l - m + 1; i <= l + m; i++) f *= i;
    return 1 / Math.sqrt(f);
  };
  const iL = Int32Array.from(idx, v => v[0]),
    iM = Int32Array.from(idx, v => v[1]),
    iS = Int32Array.from(idx, v => v[2]),
    iN = Float64Array.from(idx, v => norm(v[0], v[1]));
  const IM = new Float64Array(L1 + 2),
    CO = new Float64Array(L1 + 1),
    SI = new Float64Array(L1 + 1),
    SAFE = 0.5 * Math.pow(10, 9 / (2 * K));

  // Computes the values H[o..] and the gradients G[3o..] of all basis functions at p, given in the axes of the
  // mouth. ang is the angle of p around the rim, continued past pi. The functions belong to the rim, not to a door.
  const basis = (p, ang, H, G, o = 0) => {
    // closer to the axis than 1e-5 rounding errors would spoil the gradient, so the point moves out to this distance
    const off = Math.hypot(p[0], p[1]),
      x = off < 1e-5 ? (off ? (p[0] / off) * 1e-5 : 1e-5) : p[0],
      y = off < 1e-5 ? (off ? (p[1] / off) * 1e-5 : 0) : p[1],
      rho = Math.max(Math.sqrt(x * x + y * y), 1e-9);
    let z = p[2];
    // oblate coordinates: ze + i mu = sqrt((x-p)^2) up to a factor i, with ze < 0 beyond the door
    const past = Math.abs(ang) > PI;
    if (Math.abs(z) < 1e-9) z = ang < 0 != past ? -1e-9 : 1e-9;
    const r2 = rho * rho,
      sg = (z < 0 ? -1 : 1) * (past ? -1 : 1),
      u = r2 + z * z - 1,
      S = Math.sqrt(u * u + 4 * z * z),
      b = u > 0 ? (u + S) / 2 : (2 * z * z) / (S - u),
      Z = Math.sqrt(b),
      ze = past ? -Z : Z,
      mu = u > 0 ? z / ze : sg * Math.sqrt((S - u) / 2);
    const mm = Math.max(1 - mu * mu, 1e-18),
      zz1 = 1 + ze * ze,
      h2 = ze * ze + mu * mu,
      zr = (ze * rho) / h2,
      zz = (mu * zz1) / h2,
      mr = (-mu * rho) / h2,
      mz = (ze * mm) / h2,
      s1 = Math.sqrt(mm),
      c1 = Math.sqrt(zz1),
      th = PI / 2 - Math.atan(ze),
      si = 1 / c1,
      co = ze / c1;
    let I = th,
      sp = 1,
      pm = 1,
      cm = 1; // I = int_0^th sin^2m, sp = sin^(2m-1), cm = c1^m
    if (ze > 1) {
      // compute small integrals downwards from high m to avoid cancellation
      const T = L1 + Math.ceil(18 / Math.log(zz1));
      let v = 0,
        r = Math.pow(si, 2 * T - 1);
      for (let m = T; m > 0; m--) {
        v = (2 * m * v + r * co) / (2 * m - 1);
        r *= zz1;
        if (m - 1 <= L1) IM[m - 1] = v;
      }
    }
    for (let m = 0; m <= L1; m++) {
      if (m) {
        sp = m == 1 ? si : sp * si * si;
        I = ze > 1 ? IM[m] : ((2 * m - 1) * I - sp * co) / (2 * m);
        pm *= (2 * m - 1) * s1;
        cm *= c1;
      }
      P[m][m] = pm;
      P[m + 1][m] = mu * (2 * m + 1) * pm;
      for (let l = m + 2; l <= K; l++) P[l][m] = ((2 * l - 1) * mu * P[l - 1][m] - (l + m - 1) * P[l - 2][m]) / (l - m);
      for (let l = m; l <= L1; l++) dP[l][m] = ((l + 1) * mu * P[l][m] - (l - m + 1) * P[l + 1][m]) / mm;
      const q0 = cm * I;
      if (ze < SAFE) {
        q[m][m] = q0;
        q[m + 1][m] = 1 / cm - (2 * m + 1) * ze * q0;
        for (let l = m + 1; l < K; l++)
          q[l + 1][m] = (-(2 * l + 1) * ze * q[l][m] + (l + m) * q[l - 1][m]) / (l - m + 1);
      } else {
        // far from the mouth, recur downwards and rescale to the known first value
        let a = 0,
          b2 = 1e-280;
        const T = K + Math.ceil(22 / Math.asinh(ze));
        for (let l = T; l > m; l--) {
          const c = ((l - m + 1) * a + (2 * l + 1) * ze * b2) / (l + m);
          a = b2;
          b2 = c;
          if (l - 1 <= K) q[l - 1][m] = b2;
          if (l <= K) q[l][m] = a;
          if (b2 > 1e200) {
            a *= 1e-200;
            b2 *= 1e-200;
            for (let j = l - 1; j <= K; j++) q[j][m] *= 1e-200;
          }
        }
        const f = q0 / q[m][m];
        for (let l = m; l <= K; l++) q[l][m] *= f;
      }
      for (let l = m; l <= L1; l++) dq[l][m] = -((l - m + 1) * q[l + 1][m] + (l + 1) * ze * q[l][m]) / zz1;
    }
    const cp = x / rho,
      sn = y / rho;
    CO[0] = 1;
    SI[0] = 0;
    for (let m = 1; m <= L1; m++) {
      CO[m] = CO[m - 1] * cp - SI[m - 1] * sn;
      SI[m] = SI[m - 1] * cp + CO[m - 1] * sn;
    }
    for (let i = 0; i < NN; i++) {
      const l = iL[i],
        m = iM[i],
        s = iS[i],
        n = iN[i],
        Pl = P[l][m],
        ql = q[l][m],
        A = Pl * ql * n,
        az = Pl * dq[l][m] * n,
        am = dP[l][m] * ql * n,
        dr = az * zr + am * mr,
        dz = az * zz + am * mz,
        t = s ? SI[m] : CO[m],
        dt = s ? m * CO[m] : -m * SI[m];
      const e = (A * dt) / rho,
        k = 3 * (o + i);
      H[o + i] = A * t;
      G[k] = dr * t * cp - e * sn;
      G[k + 1] = dr * t * sn + e * cp;
      G[k + 2] = dz * t;
    }
  };
  const memo = make => {
    const m = new Map();
    return cut => {
      const k = Math.round(cut * 1e4);
      let v = m.get(k);
      if (!v) m.set(k, (v = make(cut)));
      return v;
    };
  };
  // Linear algebra.
  const pinv = (A, m, n) => {
    // returns the pseudoinverse of the m x n matrix A by orthogonalising its columns
    const Q = A.slice(),
      R = new Float64Array(n * n);
    for (let k = 0; k < n; k++) {
      for (let r = 0; r < 2; r++)
        for (let j = 0; j < k; j++) {
          let s = 0;
          for (let i = 0; i < m; i++) s += Q[j * m + i] * Q[k * m + i];
          R[j * n + k] += s;
          for (let i = 0; i < m; i++) Q[k * m + i] -= s * Q[j * m + i];
        }
      let s = 0;
      for (let i = 0; i < m; i++) s += Q[k * m + i] ** 2;
      s = Math.sqrt(s);
      R[k * n + k] = s;
      for (let i = 0; i < m; i++) Q[k * m + i] /= s;
    }
    for (let k = n - 1; k >= 0; k--) {
      for (let j = k + 1; j < n; j++) {
        const c = R[k * n + j];
        for (let i = 0; i < m; i++) Q[k * m + i] -= c * Q[j * m + i];
      }
      for (let i = 0; i < m; i++) Q[k * m + i] /= R[k * n + k];
    }
    return Q;
  };
  const lu = (A, n) => {
    const p = new Int32Array(n);
    for (let k = 0; k < n; k++) {
      let q = k;
      for (let i = k + 1; i < n; i++) if (Math.abs(A[i * n + k]) > Math.abs(A[q * n + k])) q = i;
      p[k] = q;
      if (q != k)
        for (let j = 0; j < n; j++) {
          const t = A[k * n + j];
          A[k * n + j] = A[q * n + j];
          A[q * n + j] = t;
        }
      for (let i = k + 1; i < n; i++) {
        const f = (A[i * n + k] /= A[k * n + k]);
        if (f) for (let j = k + 1; j < n; j++) A[i * n + j] -= f * A[k * n + j];
      }
    }
    return { A, n, p };
  };
  const solve = ({ A, n, p }, b) => {
    for (let k = 0; k < n; k++) {
      const q = p[k];
      if (q != k) {
        const t = b[k];
        b[k] = b[q];
        b[q] = t;
      }
    } // apply all row swaps first, because the factors are stored in their final order
    for (let k = 0; k < n; k++) for (let i = k + 1; i < n; i++) b[i] -= A[i * n + k] * b[k];
    for (let k = n - 1; k >= 0; k--) {
      let s = b[k];
      for (let j = k + 1; j < n; j++) s -= A[k * n + j] * b[j];
      b[k] = s / A[k * n + k];
    }
    return b;
  };

  // Vector potentials of the basis functions, with curl V_j = grad H_j. Writing H = d/dz K gives V = -z x grad K.
  // For l = m, H is written with in-plane derivatives of K. The coefficients of K come from a least-squares fit at
  // 60 points. Two functions reproduce H up to rounding.
  const FIT = [];
  {
    let a = 0.3;
    for (let i = 0; i < 60; i++) {
      a = (a * 1.618034 + 0.377) % 1;
      const b = (i + 0.5) / 60,
        f = TAU * a,
        r = 0.25 + 1.5 * b;
      FIT.push([r * Math.cos(f), r * Math.sin(f), (i & 1 ? 1 : -1) * (0.12 + 0.9 * ((i * 0.7548777) % 1))]);
    }
  }
  const curlTable = (() => {
    const vj = [],
      vi = [],
      vf = [],
      n = FIT.length;
    const pts = FIT.map(y => {
      const h = new Float64Array(NN),
        g = new Float64Array(3 * NN);
      basis(y, angle(y), h, g);
      return [h, g];
    });
    const put = (j, e, k, f) => {
      if (k >= 0 && Math.abs(f) > 1e-13) {
        vj.push(j);
        vi.push(3 * k + e);
        vf.push(f);
      }
    };
    const fit = (cols, rhs) => {
      const m = cols.length,
        A = new Float64Array(n * m);
      cols.forEach((c, j) => A.set(c, j * n));
      const P = pinv(A, n, m);
      return cols.map((_, j) => {
        let s = 0;
        for (let i = 0; i < n; i++) s += P[j * n + i] * rhs[i];
        return s;
      });
    };
    for (let l = 1; l <= L; l++)
      for (let m = 0; m <= l; m++) {
        const j0 = at[l + ',' + m + ',0'],
          rhs = pts.map(([h]) => h[j0]),
          ls = [];
        if (m == 0 || l > m) {
          for (let q = m; q <= L1; q++) if (Math.abs(q - l) == 1) ls.push(q);
          const c = fit(
            ls.map(q => pts.map(([, g]) => g[3 * at[q + ',' + m + ',0'] + 2])),
            rhs
          );
          for (let s = 0; s < (m ? 2 : 1); s++)
            ls.forEach((q, i) => put(at[l + ',' + m + ',' + s], 2, at[q + ',' + m + ',' + s], c[i]));
          continue;
        }
        const n1 = m - 1,
          A = (q, s) => (n1 == 0 && s ? -1 : at[q + ',' + n1 + ',' + s]),
          dv = (g, k, d) => (k < 0 ? 0 : g[3 * k + d]); // H_c = dx K_c - dy K_s, H_s = dx K_s + dy K_c
        for (let q = n1; q <= L1; q++) if (q == n1 || q == n1 + 2) ls.push(q);
        const c = fit(
          ls.map(q => pts.map(([, g]) => dv(g, A(q, 0), 0) - dv(g, A(q, 1), 1))),
          rhs
        );
        ls.forEach((q, i) => {
          const k = c[i],
            jc = j0,
            js = at[l + ',' + m + ',1'];
          put(jc, 0, A(q, 0), k);
          put(jc, 1, A(q, 1), -k);
          put(js, 0, A(q, 1), k);
          put(js, 1, A(q, 0), k);
        });
      }
    return { vj: Int32Array.from(vj), vi: Int32Array.from(vi), vf: Float64Array.from(vf), ne: NN };
  })();
  const curlOf = co => {
    const { vj, vi, vf, ne } = curlTable,
      K = new Float64Array(3 * ne);
    for (let n = 0; n < vj.length; n++) K[vi[n]] += co[vj[n]] * vf[n];
    return K;
  };
  const curlAt = (G, o, K, t) => {
    let a = 0,
      b = 0,
      c = 0;
    for (let k = 0, g = 3 * o, n = K.length; k < n; k += 3, g += 3) {
      const p = K[k],
        q = K[k + 1],
        r = K[k + 2],
        x = G[g],
        y = G[g + 1],
        z = G[g + 2];
      a += r * y - q * z;
      b += p * z - r * x;
      c += q * x - p * y;
    }
    t[0] = a;
    t[1] = b;
    t[2] = c;
  };

  // Points t in (0, 1) and weights of the Gauss rule
  const gauss = n =>
    Array.from({ length: n }, (_, i) => {
      let z = Math.cos((PI * (i + 0.75)) / (n + 0.5)),
        d;
      for (let k = 0; k < 50; k++) {
        let a = 1,
          b = 0;
        for (let j = 0; j < n; j++) {
          const c = b;
          b = a;
          a = ((2 * j + 1) * z * b - j * c) / (j + 1);
        }
        d = (n * (z * a - b)) / (z * z - 1);
        z -= a / d;
      }
      return [(1 + z) / 2, 1 / ((1 - z * z) * d * d)];
    });
  // The sample points of a door in rows from the centre to the rim, t = 0 at the rim. In a flat door every second row is turned
  // by half a step. In a bulging one opposite points lie on one line through the centre.
  const grid = (nt, np, turned) => {
    const TT = [],
      AZ = [],
      WT = [];
    for (const [t, w] of gauss(nt))
      for (let k = 0; k < np; k++) {
        AZ.push((TAU * (k + 0.5 * (turned * (TT.length / np) % 2))) / np);
        TT.push(t);
        WT.push((w * TAU) / np);
      }
    return { nt, np, TT, AZ, WT };
  };
  const FLAT = grid(nt, np, 1),
    BENT = grid(8, 16, 0),
    MOST = Math.max(M, BENT.TT.length);
  // How the fields of both mouths are joined on a door. At the door the sum S_j of a basis function on both faces has no edge at
  // the rim, and the difference D_j vanishes there. For harmonic functions F without an edge, Green's formula says that
  //   int (F dD_l/dn - D_l dF/dn)
  // is the same for every surface on the rim. It gives the shares c_j in F = sum c_j S_j from the values and slopes of F on the
  // surface in use. Shares of higher orders do not enter. The same holds with S and D exchanged.
  const inverse = (A, n) => {
    const f = lu(A, n),
      o = new Float64Array(n * n);
    for (let j = 0; j < n; j++) {
      const e = new Float64Array(n);
      e[j] = 1;
      solve(f, e);
      for (let i = 0; i < n; i++) o[i * n + j] = e[i];
    }
    return o;
  };
  const green = (F, G, area, M) => {
    // F and G: values and slopes of the functions to fit and of those to multiply with, one row of 2 M numbers for each
    const A = new Float64Array(N * N),
      P = new Float64Array(2 * M * N),
      o = new Float64Array(2 * M * N);
    for (let l = 0; l < N; l++)
      for (let i = 0; i < M; i++) {
        P[l * 2 * M + i] = area[i] * G[l * 2 * M + M + i];
        P[l * 2 * M + M + i] = -area[i] * G[l * 2 * M + i];
      }
    for (let l = 0; l < N; l++) for (let j = 0; j < N; j++) A[l * N + j] = line(P, l * 2 * M, F, j * 2 * M, 2 * M);
    const B = inverse(A, N);
    for (let l = 0; l < N; l++)
      for (let j = 0; j < N; j++) for (let i = 0; i < 2 * M; i++) o[l * 2 * M + i] += B[l * N + j] * P[j * 2 * M + i];
    return o;
  };
  // Integrals from the centre to the points s of a line through it, for a function given at these points
  const primitive = s => {
    const n = s.length,
      g = gauss(n).map(([t, w]) => [t, w]);
    return s.map(b =>
      s.map((p, j) => g.reduce((q, [t, w]) => q + w * b * s.reduce((v, r, k) => (k == j ? v : (v * (t * b - r)) / (p - r)), 1), 0))
    );
  };

  // For each angle of the door: the sample points, the basis functions on both of its faces, and the tables that join the fields.
  const door = memo(cut => {
    const { nt, np, TT, AZ, WT } = cut ? BENT : FLAT,
      M = TT.length,
      a = Math.tan(cut / 2),
      Y = [],
      nn = [],
      F = [[], []],
      on = (r1, f) => {
        const d = 1 + a * a * r1 * r1,
          r = (r1 * (1 + a * a)) / d;
        return [r * Math.cos(f), r * Math.sin(f), (a * (r1 * r1 - 1)) / d];
      };
    // Points along the door from the rim inwards. Following the angle around the other rim along this path
    // determines on which side of the other door each sample point lies.
    const way = [],
      SUB = 4;
    for (let q = 0; q < np; q++)
      for (let e = nt - 1, r0 = 1, f0 = AZ[e * np + q]; e >= 0; e--) {
        const i = e * np + q,
          r1 = Math.sqrt(1 - TT[i] * TT[i]),
          df = AZ[i] - f0;
        for (let j = e == nt - 1 ? 0 : 1; j <= SUB; j++)
          way.push([j == SUB ? i : -1, e == nt - 1 && j == 0, on(r0 + ((r1 - r0) * j) / SUB, f0 + (df * j) / SUB)]);
        r0 = r1;
        f0 = AZ[i];
      }
    for (let i = 0; i < M; i++) {
      const r1 = Math.sqrt(1 - TT[i] * TT[i]),
        d = 1 + a * a * r1 * r1,
        y = on(r1, AZ[i]),
        nr = (-2 * a * r1) / d,
        nz = (1 - a * a * r1 * r1) / d;
      Y.push(y);
      nn.push([nr * Math.cos(AZ[i]), nr * Math.sin(AZ[i]), nz]);
      for (const f of [0, 1]) {
        const h = new Float64Array(NN),
          g = new Float64Array(3 * NN);
        basis(y, cut + (f ? -PI : PI), h, g);
        F[f].push([h, g]);
      }
    }
    const n = N - 1,
      A = new Float64Array(3 * M * n),
      B = new Float64Array(2 * M * N),
      C = new Float64Array(2 * M * N);
    for (let i = 0; i < M; i++) {
      const t = TT[i],
        rt = Math.sqrt(t),
        [hf, gf] = F[0][i],
        [hb, gb] = F[1][i],
        m = nn[i];
      for (let j = 0; j < N; j++) {
        const a = [0, 1, 2].map(d => gf[3 * j + d]),
          b = [0, 1, 2].map(d => gb[3 * j + d]);
        if (j) for (let d = 0; d < 3; d++) A[(j - 1) * 3 * M + 3 * i + d] = t * (a[d] + b[d]);
        B[j * 2 * M + i] = rt * (hf[j] + hb[j]);
        B[j * 2 * M + M + i] = t * 0.5 * dot(m, add(a, b));
        C[j * 2 * M + i] = rt * (hf[j] - hb[j]);
        C[j * 2 * M + M + i] = t * 0.5 * dot(m, add(a, b, -1));
      }
    }
    // PG fits gradients. PS and PD fit value and slope, for the sum and the difference of the two faces. mean, wt and wn give the
    // constant part of a function from its values and slopes, less that of every basis function.
    const G = new Float64Array(3 * M * NN),
      // the first function has the same sum S0 on both faces everywhere, so its share is the constant part of a function
      S0 = F[0][0][0][0] + F[1][0][0][0],
      tables = (PG, PS, PD) => ({
        cut,
        Y,
        nn,
        F,
        PG,
        PS,
        PD,
        M,
        G,
        ne: NN,
        way,
        mean: Float64Array.from({ length: N }, (_, j) => (j ? 0 : S0)),
        wt: PS.slice(0, M).map(v => v * S0),
        wn: PS.slice(M, 2 * M).map(v => v * S0)
      });
    for (const f of [0, 1]) F[f].forEach(([, g], i) => g.forEach((v, j) => (G[3 * i * NN + j] += v)));
    if (cut) {
      const area = TT.map((t, i) => (WT[i] * t * (1 + a * a) ** 2) / (1 + a * a * (1 - t * t)) ** 2);
      for (let j = 0; j < N; j++)
        for (let i = 0; i < M; i++)
          for (const T of [B, C]) {
            T[j * 2 * M + i] /= Math.sqrt(TT[i]);
            T[j * 2 * M + M + i] /= TT[i] * 0.5;
          }
      const PS = green(B, C, area, M),
        PD = green(C, B, area, M),
        PG = new Float64Array(3 * M * n),
        // the change of the potential from the centre to every point follows from the gradient along the lines through the centre
        rows = Array.from({ length: nt }, (_, e) => Math.sqrt(1 - TT[e * np] ** 2)),
        I = primitive([...rows, ...rows.map(v => -v)]);
      for (let l = 0; l < n; l++)
        for (let e = 0; e < nt; e++)
          for (let q = 0; q < np; q++) {
            const i = e * np + q,
              f = PS[(l + 1) * 2 * M + i],
              m = PS[(l + 1) * 2 * M + M + i];
            for (let d = 0; d < 3; d++) PG[l * 3 * M + 3 * i + d] += m * nn[i][d];
            for (let c = 0; c < 2 * nt; c++) {
              const o = (c % nt) * np + ((q + (c < nt ? 0 : np / 2)) % np), // the point on the line, seen in the direction of i
                r = rows[c % nt],
                b = 1 + a * a * r * r,
                k = (f * I[e][c] * (1 + a * a)) / b / b,
                s = c < nt ? 1 : -1;
              const T = [
                (1 - a * a * r * r) * Math.cos(AZ[i]),
                (1 - a * a * r * r) * Math.sin(AZ[i]),
                2 * a * r * s
              ];
              for (let d = 0; d < 3; d++) PG[l * 3 * M + 3 * o + d] += k * T[d];
            }
          }
      return tables(PG, PS, PD);
    }
    const PG = pinv(A, 3 * M, n),
      PS = pinv(B, 2 * M, N),
      PD = pinv(C, 2 * M, N);
    for (let j = 0; j < N; j++)
      for (let i = 0; i < M; i++) {
        const t = TT[i],
          rt = Math.sqrt(t);
        if (j) for (let d = 0; d < 3; d++) PG[(j - 1) * 3 * M + 3 * i + d] *= t;
        for (const P of [PS, PD]) {
          P[j * 2 * M + i] *= rt;
          P[j * 2 * M + M + i] *= t * 0.5;
        }
      }
    return tables(PG, PS, PD);
  });

  // Sets up two linear systems for a given position of the mouths and factors them. Each motion of the mouths then
  // takes a single back substitution.
  // buffers for two positions of the mouths: the current one and one a moment later
  const pool = [0, 1].map(() =>
    [0, 1].map(() => ({
      H: new Float64Array(MOST * NN),
      G: new Float64Array(3 * MOST * NN),
      R: new Float64Array(3 * MOST * NN)
    }))
  );
  // Scalar product of A from a and B from b. Four sums side by side are much faster than one.
  const line = (A, a, B, b, n) => {
    let p = 0,
      q = 0,
      r = 0,
      s = 0,
      i = 0;
    for (; i + 3 < n; i += 4) {
      p += A[a + i] * B[b + i];
      q += A[a + i + 1] * B[b + i + 1];
      r += A[a + i + 2] * B[b + i + 2];
      s += A[a + i + 3] * B[b + i + 3];
    }
    for (; i < n; i++) p += A[a + i] * B[b + i];
    return p + q + r + s;
  };
  const place = (g, cut, w = 0, base) => {
    const D = door(cut),
      M = D.M,
      pts = g.map(q => D.Y.map(y => lab(q, y))),
      n = N - 1,
      W = 3 * M,
      V = 2 * M;
    // X[k] holds the basis functions of the other mouth at the door points of mouth k. R holds their gradients in
    // the axes of mouth k.
    // For the moment after (w = 1) only these are needed: the equations are solved with the factors of the moment before.
    const near = cut && Math.hypot(...add(g[0].c, g[1].c, -1)) < 3,
      X = g.map((q, k) => {
        const o = g[k ^ 1],
          B = pool[w][k],
          { H, G, R } = B,
          b = (B.B = mul(
            [0, 3, 6, 1, 4, 7, 2, 5, 8].map(i => q.Q[i]),
            o.Q
          )),
          AN = near && new Float64Array(M);
        if (near) {
          let an = 0;
          for (const [i, rim, y] of D.way) {
            const t = angle(rel(o, i < 0 ? lab(q, y) : pts[k][i]));
            an = rim ? wrap(t - cut) + cut : an + wrap(t - an);
            if (i >= 0) AN[i] = an;
          }
        }
        for (let i = 0; i < M; i++) {
          const y = rel(o, pts[k][i]);
          basis(y, near ? AN[i] : wrap(angle(y) - cut) + cut, H, G, i * NN);
          for (let j = 0, c = 3 * i * NN; j < N; j++, c += 3) {
            const x = G[c],
              y = G[c + 1],
              z = G[c + 2];
            R[c] = b[0] * x + b[1] * y + b[2] * z;
            R[c + 1] = b[3] * x + b[4] * y + b[5] * z;
            R[c + 2] = b[6] * x + b[7] * y + b[8] * z;
          }
        }
        return B;
      });
    if (w) return { g, cut, D, blocks: X, pts, near: base };
    // System for fields with a given jump in gradient. Mouth 1 has coefficients c, mouth 2 has -c.
    const A = new Float64Array(n * n),
      J = new Float64Array(W * n),
      PG = D.PG;
    for (let k = 0; k < 2; k++) {
      const R = X[k].R;
      for (let i = 0; i < M; i++)
        for (let j = 1, c = 3 * (i * NN + 1), d = 3 * i; j < N; j++, c += 3, d += W) {
          J[d] += R[c];
          J[d + 1] += R[c + 1];
          J[d + 2] += R[c + 2];
        }
    }
    for (let l = 0; l < n; l++)
      for (let j = 0; j < n; j++) A[l * n + j] = (l == j ? 1 : 0) - line(PG, l * W, J, j * W, W);
    // System for fields with a given jump in value and slope.
    const B = new Float64Array(N * N),
      I = new Float64Array(V * N),
      PS = D.PS;
    for (let k = 0; k < 2; k++) {
      const { H, R } = X[k];
      for (let i = 0; i < M; i++) {
        const [a, b, c] = D.nn[i];
        for (let j = 0, o = i * NN, t = 3 * o, d = i; j < N; j++, o++, t += 3, d += V) {
          I[d] += H[o];
          I[d + M] += a * R[t] + b * R[t + 1] + c * R[t + 2];
        }
      }
    }
    for (let l = 0; l < N; l++)
      for (let j = 0; j < N; j++) B[l * N + j] = (l == j ? 1 : 0) - line(PS, l * V, I, j * V, V);
    return { g, cut, D, blocks: X, pts, byGrad: lu(A, n), byValue: lu(B, N) };
  };
  const byGrad = (S, b) => {
    const { PG, M } = S.D,
      W = 3 * M,
      o = new Float64Array(N - 1),
      c = new Float64Array(N);
    for (let l = 0; l < N - 1; l++) o[l] = line(PG, l * W, b, 0, W);
    if (!S.near) {
      c.set(solve(S.byGrad, o), 1);
      return c;
    }
    // A moment after S.near its factors are almost right. Every round puts what is still missing into the equations again.
    c.set(solve(S.near.byGrad, o), 1);
    const s = new Float64Array(W);
    for (let round = 0; round < 2; round++) {
      s.set(b);
      for (let k = 0; k < 2; k++) {
        const R = S.blocks[k].R;
        for (let i = 0; i < M; i++) {
          let x = 0,
            y = 0,
            z = 0;
          for (let j = 1, e = 3 * (i * NN + 1); j < N; j++, e += 3) {
            const q = c[j];
            x += q * R[e];
            y += q * R[e + 1];
            z += q * R[e + 2];
          }
          s[3 * i] += x;
          s[3 * i + 1] += y;
          s[3 * i + 2] += z;
        }
      }
      for (let l = 0; l < N - 1; l++) o[l] = line(PG, l * W, s, 0, W) - c[l + 1];
      solve(S.near.byGrad, o);
      for (let l = 0; l < N - 1; l++) c[l + 1] += o[l];
    }
    return c;
  };
  const sum1 = (H, o, c) => {
    let s = 0;
    for (let j = 1; j < N; j++) s += H[o + j] * c[j];
    return s;
  };

  // The constant in the jump of A for the relative velocity e of the mouths, with the coefficients c belonging to it.
  const constant = (S, e, c) => {
    const { D, blocks: X } = S;
    let s = -sum1(D.mean, 0, c);
    for (let i = 0; i < D.M; i++) {
      s += D.wt[i] * (dot(e, D.Y[i]) + sum1(X[0].H, i * NN, c) + sum1(X[1].H, i * NN, c));
      let g = e;
      for (const { R } of X) for (let j = 1, t = 3 * (i * NN + 1); j < N; j++, t += 3) g = add(g, [R[t], R[t + 1], R[t + 2]], c[j]);
      s += D.wn[i] * dot(g, D.nn[i]);
    }
    return s;
  };
  // The jump of the gradient part of A at the door for the relative angular velocity e. K belongs to its vector potential.
  const spun = (S, e, K, b) => {
    const { D, blocks: X } = S,
      t = [0, 0, 0];
    for (let i = 0; i < D.M; i++) {
      const w = cr(e, D.Y[i]);
      curlAt(D.G, i * D.ne, K, t);
      for (let d = 0; d < 3; d++) w[d] -= 2 * t[d];
      for (let k = 0; k < 2; k++) {
        const B = X[k].B;
        curlAt(X[k].G, i * NN, K, t);
        for (let d = 0; d < 3; d++) w[d] += 2 * (B[3 * d] * t[0] + B[3 * d + 1] * t[1] + B[3 * d + 2] * t[2]);
      }
      b[3 * i] = w[0];
      b[3 * i + 1] = w[1];
      b[3 * i + 2] = w[2];
    }
    return b;
  };

  // The field A for a motion of the mouths: A = 2 sum a V_j + grad sum al H_j, w = grad psi, psi = sum a H_j. A is linear in the
  // jumps of velocity (dV) and angular velocity (Om) across the door, both in the axes of the mouths. X is the change of the
  // potential of A per trip through the centres of the doors: U.(c2 - c1) for a common velocity U of both mouths and 0 for their
  // relative velocity. A steady motion without turning then has no effect on a ball, for tilted mouths as well.
  const flow = (S, g) => {
    const [p, q] = g,
      { M } = S.D,
      Om = add(tv(q.Q, q.O), tv(p.Q, p.O), -1),
      dV = add(tv(q.Q, q.V), tv(p.Q, p.V), -1),
      b = new Float64Array(3 * M),
      same = e => b.map((_, i) => e[i % 3]),
      a = byGrad(S, same(Om)),
      K = curlOf(a);
    spun(S, Om, K, b);
    for (let i = 0; i < 3 * M; i++) b[i] += dV[i % 3];
    return {
      a,
      al: byGrad(S, b),
      K,
      X: constant(S, dV, byGrad(S, same(dV))) + dot(add(p.V, q.V), add(q.c, p.c, -1)) / 2
    };
  };

  // Sums the contributions of both mouths at a point: psi, w, A and the parts of g and phi available without
  // another solve.
  const ks = { psi: 0, sp: 0, va: 0, da: 0, w: [0, 0, 0], A: [0, 0, 0], k: [0, 0, 0] },
    v1 = [0, 0, 0],
    v2 = [0, 0, 0];
  const start = () => {
    ks.psi = ks.sp = ks.va = ks.da = 0;
    for (let d = 0; d < 3; d++) ks.w[d] = ks.A[d] = ks.k[d] = 0;
  };
  const gather = (S, k, x, H, G, o) => {
    // time derivatives of A and phi are taken in the frame moving with the mouth, where they stay finite at the
    // rim
    const g = S.g[k],
      c = S.co,
      e = S.dco,
      Q = g.Q,
      f = k ? -1 : 1,
      ca = c.a,
      cl = c.al,
      dl = e.al;
    let pk = 0,
      ha = 0,
      wx = 0,
      wy = 0,
      wz = 0,
      ax = 0,
      ay = 0,
      az = 0,
      dx = 0,
      dy = 0,
      dz = 0;
    for (let j = 0, i = 3 * o; j < N; j++, i += 3) {
      const a = f * ca[j],
        l = f * cl[j],
        m = f * dl[j],
        X = G[i],
        Y = G[i + 1],
        Z = G[i + 2];
      pk += H[o + j] * a;
      ha += H[o + j] * m;
      wx += a * X;
      wy += a * Y;
      wz += a * Z;
      ax += l * X;
      ay += l * Y;
      az += l * Z;
      dx += m * X;
      dy += m * Y;
      dz += m * Z;
    }
    curlAt(G, o, c.K, v1);
    curlAt(G, o, e.K, v2);
    ax += 2 * f * v1[0];
    ay += 2 * f * v1[1];
    az += 2 * f * v1[2];
    dx += 2 * f * v2[0];
    dy += 2 * f * v2[1];
    dz += 2 * f * v2[2];
    const r0 = x[0] - g.c[0],
      r1 = x[1] - g.c[1],
      r2 = x[2] - g.c[2],
      O = g.O,
      V = g.V,
      u0 = V[0] + O[1] * r2 - O[2] * r1,
      u1 = V[1] + O[2] * r0 - O[0] * r2,
      u2 = V[2] + O[0] * r1 - O[1] * r0,
      Oy = O[0] * r0 + O[1] * r1 + O[2] * r2;
    const W0 = Q[0] * wx + Q[1] * wy + Q[2] * wz,
      W1 = Q[3] * wx + Q[4] * wy + Q[5] * wz,
      W2 = Q[6] * wx + Q[7] * wy + Q[8] * wz,
      A0 = Q[0] * ax + Q[1] * ay + Q[2] * az,
      A1 = Q[3] * ax + Q[4] * ay + Q[5] * az,
      A2 = Q[6] * ax + Q[7] * ay + Q[8] * az,
      { w, A, k: E } = ks;
    ks.psi += pk;
    ks.da += ha;
    ks.sp += 2 * Oy * pk;
    ks.va += u0 * A0 + u1 * A1 + u2 * A2;
    w[0] += W0;
    w[1] += W1;
    w[2] += W2;
    A[0] += A0;
    A[1] += A1;
    A[2] += A2;
    E[0] += 2 * (O[0] * pk + Oy * W0) - 2 * (u1 * W2 - u2 * W1) - (Q[0] * dx + Q[1] * dy + Q[2] * dz);
    E[1] += 2 * (O[1] * pk + Oy * W1) - 2 * (u2 * W0 - u0 * W2) - (Q[3] * dx + Q[4] * dy + Q[5] * dz);
    E[2] += 2 * (O[2] * pk + Oy * W2) - 2 * (u0 * W1 - u1 * W0) - (Q[6] * dx + Q[7] * dy + Q[8] * dz);
  };
  const gathered = () => {
    const p = ks.psi,
      w = ks.w;
    return { w: w.slice(), A: ks.A.slice(), g: add(ks.k, w, 2 * p), phi: -p * p - ks.sp + ks.va };
  };

  // The harmonic function E with E1 - E2 = -j at the door, in value and in slope. j[f] lists both for the points of the face f.
  const mend = (S, j) => {
    const { D } = S,
      { M } = D,
      V = 2 * M;
    // u is the difference and v the sum of the coefficients of the two mouths
    const u = new Float64Array(N),
      v = new Float64Array(N),
      I = new Float64Array(V);
    for (let l = 0; l < N; l++) {
      let s = 0,
        t = 0;
      for (let i = 0, o = l * V; i < V; i++) {
        s += D.PD[o + i] * (j[0][i] - j[1][i]);
        t += D.PS[o + i] * (j[0][i] + j[1][i]);
      }
      u[l] = -s;
      v[l] = t;
    }
    for (const k of [0, 1]) {
      const { H, R } = S.blocks[k],
        f = k ? 0.5 : -0.5;
      for (let i = 0; i < M; i++) {
        const [n0, n1, n2] = D.nn[i];
        let a = 0,
          c = 0;
        for (let l = 0, o = i * NN, t = 3 * o; l < N; l++, o++, t += 3) {
          a += u[l] * H[o];
          c += u[l] * (n0 * R[t] + n1 * R[t + 1] + n2 * R[t + 2]);
        }
        I[i] += f * a;
        I[M + i] += f * c;
      }
    }
    for (let l = 0; l < N; l++) {
      let s = 0;
      for (let i = 0, o = l * V; i < V; i++) s += D.PS[o + i] * I[i];
      v[l] -= 2 * s;
    }
    solve(S.byValue, v);
    return [u.map((s, l) => (s - v[l]) / 2), u.map((s, l) => (s + v[l]) / 2)];
  };

  // Solves for the fields at an instant from the positions, velocities and accelerations of the mouths. Uniform
  // gravity G is included by working in a freely falling frame, momentarily at rest.
  const now = (mouths, G, cut = 0, h = 1e-4) => {
    const g = mouths.map(q => ({ ...q, a: add(q.a, G, -1) })),
      later = g.map(q => ({
        ...q,
        c: add(add(q.c, q.V, h), q.a, (h * h) / 2),
        V: add(q.V, q.a, h),
        O: add(q.O, q.dO, h),
        Q: mul(turn(add(q.O, q.dO, h / 2), h), q.Q)
      }));
    const S = place(g, cut, 0),
      T = place(later, cut, 1, S),
      co = (S.co = flow(S, g)),
      c2 = flow(T, later),
      rate = (a, b) => a.map((v, j) => (b[j] - v) / h),
      da = rate(co.a, c2.a);
    S.dco = { al: rate(co.al, c2.al), K: curlOf(da) };
    S.X = co.X;
    S.dX = (c2.X - co.X) / h;
    // The remaining part E of phi is harmonic. Its jump in value makes L equal on both sides of the door, and its
    // jump in slope makes the acceleration equal.
    const { D } = S,
      { M } = D,
      [p, q] = g,
      R = mt(q.Q, p.Q),
      Rt = v => tv(R, v),
      Om = add(Rt(q.O), p.O, -1),
      w0 = add(Rt(q.V), p.V, -1),
      [p2, q2] = later,
      dOm = sc(add(add(tv(mt(q2.Q, p2.Q), q2.O), p2.O, -1), Om, -1), 1 / h),
      T0 = add(add(Rt(q.a), p.a, -1), cr(Om, p.V), -2),
      V = 2 * M,
      j = [new Float64Array(V), new Float64Array(V)];
    for (let i = 0; i < M; i++) {
      const x1 = S.pts[0][i],
        x2 = S.pts[1][i],
        y = add(x1, p.c, -1),
        oy = cr(Om, y),
        W = add(w0, oy),
        T1 = add(add(T0, cr(Om, oy)), cr(dOm, y));
      for (let f = 0; f < 2; f++) {
        const at = (k, x) => {
            start();
            const F = D.F[k ? 1 - f : f][i],
              B = S.blocks[k];
            gather(S, k, x, F[0], F[1], 0);
            gather(S, k ^ 1, x, B.H, B.G, i * NN);
            return gathered();
          },
          a = at(0, x1),
          c = at(1, x2);
        const gj = tv(p.Q, add(add(a.g, Rt(c.g), -1), add(T1, cr(W, add(a.w, Om, -1)), -2)));
        j[f][i] = a.phi - c.phi + dot(a.A, W) - dot(W, W) / 2 - S.dX;
        j[f][M + i] = -dot(gj, D.nn[i]);
      }
    }
    S.E = mend(S, j);
    S.blocks = S.pts = null;
    return S;
  };

  // Angles of the point x around both rims. A caller tracking a path can continue them past the door.
  const angles = (S, x) => S.g.map(g => wrap(angle(rel(g, x)) - S.cut) + S.cut),
    bH = new Float64Array(NN),
    bG = new Float64Array(3 * NN);
  // Evaluates w, g, A and phi at x. pot is the potential energy per unit mass with the mouths at rest.
  const field = (S, x, ang) => {
    let e = [0, 0, 0],
      ph = 0;
    start();
    for (let k = 0; k < 2; k++) {
      const g = S.g[k],
        y = rel(g, x),
        t = angle(y),
        c = S.cut,
        E = S.E[k];
      basis(y, ang ? ang[k] + wrap(t - ang[k]) : wrap(t - c) + c, bH, bG);
      gather(S, k, x, bH, bG, 0);
      let a = 0,
        b = 0,
        d = 0;
      for (let j = 0; j < N; j++) {
        const v = E[j];
        ph += v * bH[j];
        a += v * bG[3 * j];
        b += v * bG[3 * j + 1];
        d += v * bG[3 * j + 2];
      }
      e = add(e, mv(g.Q, [a, b, d]));
    }
    const s = gathered();
    return { w: s.w, g: add(s.g, e, -1), A: s.A, phi: ph + s.phi, pot: ph + ks.da };
  };
  return { L, N, curlTable, door, now, field, angles };
};
Object.assign(Field, { angle, wrap, dot, cr, add, sc, mv, tv, mul, mt, turn, rel, lab, vat, thru, thruV });
if (typeof module != 'undefined') module.exports = Field;
