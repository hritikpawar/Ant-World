export const QUALITY = {
  low: { cap: 3, name: 'Low', scale: 0.7, msaa: 0, shadow: 1024, ao: 6, vol: 8, volScale: 4, dof: 18, dofStep: 1.8, maxR: 7, density: 0.4, dew: 0, lod: 1.9 },
  medium: { cap: 6, name: 'Medium', scale: 0.85, msaa: 2, shadow: 2048, ao: 8, vol: 12, volScale: 4, dof: 34, dofStep: 1.35, maxR: 9, density: 0.7, dew: 700, lod: 1.35 },
  high: { cap: 12, name: 'High', scale: 1, msaa: 4, shadow: 3072, ao: 12, vol: 18, volScale: 3, dof: 64, dofStep: 1.1, maxR: 11, density: 1, dew: 2200, lod: 1 },
  ultra: { cap: 24, name: 'Ultra', scale: 1.25, msaa: 4, shadow: 4096, ao: 18, vol: 28, volScale: 2, dof: 120, dofStep: 0.85, maxR: 14, density: 1, dew: 3600, lod: 0.75 },
};
