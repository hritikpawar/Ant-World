// Visual + rig options per animal (colours are linear albedo).
export const CRITTERS = {
  ant: { headPitch: 0.62, sss: 0.4, hairColor: [0.42, 0.335, 0.215], clearcoat: 0.24, coatRough: 0.36, matte: 0.07, pile: [0.42, 0.33, 0.21], ant: [0.80, 0.62, 0.40, -0.42], colA: [0.020, 0.012, 0.009], colB: [0.235, 0.060, 0.019] },
  queen: { headPitch: 0.62, bend: 0.6, sss: 0.4, hairColor: [0.66, 0.49, 0.28], clearcoat: 0.42, coatRough: 0.26, matte: 0.02, pile: [0.42, 0.33, 0.21], ranges: [20, 60, 1e9], ant: [0.80, 0.62, 0.40, -0.42], colA: [0.030, 0.014, 0.009], colB: [0.38, 0.10, 0.03] },
};
export const PALETTE = {
  rufa: { colA: [0.020, 0.012, 0.009], colB: [0.235, 0.060, 0.019] },      // player: red wood ant
  niger: { colA: [0.012, 0.011, 0.013], colB: [0.030, 0.024, 0.026] },     // rival: black ant
};
Object.assign(CRITTERS, {
  spider: { nleg: 8, headPitch: 0, sss: 0.15, clearcoat: 0.15, rough: 0.1, bend: 0.5, hairColor: [0.36, 0.29, 0.21], ant: [0.35, -0.10, 0.12, -0.75], ranges: [30, 70, 1e9], colA: [0.030, 0.022, 0.016], colB: [0.24, 0.17, 0.10] },
  ladybird: { headPitch: 0.35, sss: 0.04, clearcoat: 0.55, coatRough: 0.16, hairColor: [0.2, 0.17, 0.12], ant: [0.8, 0.1, 0.5, 0.1], ranges: [16, 45, 1e9], colA: [0.006, 0.006, 0.006], colB: [0.52, 0.036, 0.004] },
  aphid: { headPitch: 0.3, sss: 1.0, clearcoat: 0.4, hairColor: [0.5, 0.6, 0.35], ant: [0.9, 0.5, 2.6, 0.35], ranges: [10, 30, 1e9], colA: [0.05, 0.07, 0.015], colB: [0.27, 0.46, 0.07] },
});
