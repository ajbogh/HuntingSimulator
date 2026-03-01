export const WinterHighlands = {
  name: 'Winter Highlands',
  seed: 420,
  heightScale: 150,
  noiseFreq: 0.003,
  ridgeEffect: true,
  octaves: 6,
  waterLevel: 0,
  riverEffect: false,
  
  treeCount: 550,
  treeTypes: ['conifer'], // Mostly conifers for winter
  rockCount: 150,
  
  fogColor: 0xd0e0ff,
  fogDensity: 0.0035,
  sunColor: 0xffffff,
  sunIntensity: 1.1,
  ambientLight: 0x8090a0,
  
  animalSpawns: {
    deer: 25,
    elk: 8,
    bear: 2,
    rabbit: 12,
    moose: 4
  },

  isWinter: true,
  isRutting: true // Custom flag for the rutting behavior
};
