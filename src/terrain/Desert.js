import * as THREE from 'three';

/**
 * Specialized rendering and shaping logic for Desert biomes.
 */
export const Desert = {
  /**
   * Transforms raw noise height into flat-topped mesas.
   */
  shape(h, heightScale) {
    const normalized = h / heightScale;
    
    // Create plateaus: keep low areas (dunes) as they are, 
    // but flatten anything above a certain height (the mesa tops).
    const plateauStart = 0.55;
    if (normalized > plateauStart) {
      // Flatten the top significantly while allowing very slight variation
      const overshoot = normalized - plateauStart;
      const flattened = plateauStart + (Math.pow(overshoot, 2) * 0.1);
      return flattened * heightScale;
    }
    
    return h;
  },

  /**
   * Provides the layered "painted" cliff colors and sandy dunes.
   */
  getColor(h, slope, heightScale, noise) {
    // Threshold for "cliff" face vs sand
    const cliffThreshold = 1.8;
    
    // Dune sand base
    if (slope <= cliffThreshold) {
      const t = Math.min(h / heightScale, 1.0);
      // Sandy color with some height variation
      return new THREE.Color().setHSL(0.08, 0.45, 0.65 + t * 0.1);
    }

    // Layered "Painted" Rock Strata
    // We use height + noise to create natural, wavy bands
    const layerNoise = (noise.perlin2(h * 0.5, 0) + 1) * 0.5;
    // Scale h to create distinct bands every ~5-10 meters
    const layerIndex = Math.floor((h * 0.15 + layerNoise * 0.8) % 5);
    
    // Color Strata Definitions
    switch (layerIndex) {
      case 0: return new THREE.Color(0x8B4513); // Saddle Brown
      case 1: return new THREE.Color(0xA0522D); // Sienna (Deep Red)
      case 2: return new THREE.Color(0x6B5B95); // Muddy Purple (Dusky Lavender)
      case 3: return new THREE.Color(0xBC8F8F); // Rosy Brown (Terracotta)
      case 4: return new THREE.Color(0xDAA520); // Goldenrod (Ochre)
      default: return new THREE.Color(0x8B4513);
    }
  }
};
