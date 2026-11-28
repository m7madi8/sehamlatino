import * as migration_20261128_164322_phase04_catalog from './20261128_164322_phase04_catalog';

export const migrations = [
  {
    up: migration_20261128_164322_phase04_catalog.up,
    down: migration_20261128_164322_phase04_catalog.down,
    name: '20261128_164322_phase04_catalog'
  },
];
