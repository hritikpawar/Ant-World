export const QUALITY = {
  low: { cap: 3, name: 'Low', scale: 0.85, msaa: 0, shadow: 1536, ao: 6, vol: 8, volScale: 4, dof: 24, dofStep: 2.6, maxR: 11, density: 0.55, dew: 0, lod: 1.6 },
  medium: { cap: 6, name: 'Medium', scale: 1, msaa: 2, shadow: 2048, ao: 8, vol: 12, volScale: 4, dof: 40, dofStep: 3.4, maxR: 16, density: 0.75, dew: 900, lod: 1.25 },
  high: { cap: 12, name: 'High', scale: 1, msaa: 4, shadow: 3072, ao: 12, vol: 18, volScale: 3, dof: 72, dofStep: 3.4, maxR: 22, density: 1, dew: 2200, lod: 1 },
  ultra: { cap: 24, name: 'Ultra', scale: 1.25, msaa: 4, shadow: 4096, ao: 18, vol: 28, volScale: 2, dof: 130, dofStep: 3.0, maxR: 28, density: 1, dew: 3600, lod: 0.75 },
};
