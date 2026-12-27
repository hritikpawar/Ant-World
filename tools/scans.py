#!/usr/bin/env python3
"""Packs CC0 photo scans (Poly Haven, via the aframe-enviropacks npm package) into the game's texture layout.
Usage: python3 tools/scans.py <folder that holds forrest_ground_03_2k_jpg etc.>"""
import os, sys, numpy as np
from PIL import Image
from scipy import ndimage as nd
SRC = sys.argv[1]; OUT = os.path.join(os.path.dirname(__file__), '..', 'public', 'assets')
def load(p, n, g=False): return np.asarray(Image.open(os.path.join(SRC, p)).convert('L' if g else 'RGB').resize((n, n), Image.LANCZOS)).astype(np.float32) / 255
def save(name, a, q): Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)).save(os.path.join(OUT, name), quality=q, **({'subsampling': 0} if name.endswith('jpg') else {'method': 6}))
def flat(c, s, keep=.35):  # take out the broad light and dark areas so that tiling does not show
    l = c.mean(-1); b = nd.gaussian_filter(l, s, mode='wrap'); return c * ((b.mean() / b) ** (1 - keep))[..., None]
def nrm(n, ao): n = n.copy(); n[..., 2] = ao; return n
n = 1536
save('litter_c.webp', flat(load('forrest_ground_03_2k_jpg/forrest_ground_03_diff_2k.jpg', n), 90), 80)
save('litter_n.jpg', nrm(load('forrest_ground_03_2k_jpg/forrest_ground_03_nor_2k.jpg', 1024), load('forrest_ground_03_2k_jpg/forrest_ground_03_AO_2k.jpg', 1024, 1)), 82)
save('moss_c.webp', flat(load('aerial_grass_rock_2k_jpg/aerial_grass_rock_diff_2k.jpg', 1024), 120, .6), 80)
save('moss_n.jpg', nrm(load('aerial_grass_rock_2k_jpg/aerial_grass_rock_nor_2k.jpg', 1024), load('aerial_grass_rock_2k_jpg/aerial_grass_rock_ao_2k.jpg', 1024, 1)), 80)
save('bark_c.webp', load('bark_brown_02_2k_jpg/bark_brown_02_diff_2k.jpg', n), 82)
save('bark_n.jpg', nrm(load('bark_brown_02_2k_jpg/bark_brown_02_nor_2k.jpg', 1024), load('bark_brown_02_2k_jpg/bark_brown_02_ao_2k.jpg', 1024, 1)), 84)
