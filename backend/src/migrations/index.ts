import * as migration_20261128_164322_phase04_catalog from './20261128_164322_phase04_catalog';
import * as migration_20261128_165341_phase05_enrollments from './20261128_165341_phase05_enrollments';

export const migrations = [
  {
    up: migration_20261128_164322_phase04_catalog.up,
    down: migration_20261128_164322_phase04_catalog.down,
    name: '20261128_164322_phase04_catalog',
  },
  {
    up: migration_20261128_165341_phase05_enrollments.up,
    down: migration_20261128_165341_phase05_enrollments.down,
    name: '20261128_165341_phase05_enrollments'
  },
];
