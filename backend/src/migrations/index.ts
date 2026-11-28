import * as migration_20261128_160000_phase03_identity_foundation from './20261128_160000_phase03_identity_foundation';
import * as migration_20261128_164322_phase04_catalog from './20261128_164322_phase04_catalog';
import * as migration_20261128_165341_phase05_enrollments from './20261128_165341_phase05_enrollments';
import * as migration_20261128_170500_phase06_bunny_lessons from './20261128_170500_phase06_bunny_lessons';
import * as migration_20261128_171159_phase07_commerce from './20261128_171159_phase07_commerce';
import * as migration_20261128_193928_phase10_learning_progress from './20261128_193928_phase10_learning_progress';
import * as migration_20261128_195923_phase11_gift_commerce from './20261128_195923_phase11_gift_commerce';
import * as migration_20261129_120000_phase115_transactional_hardening from './20261129_120000_phase115_transactional_hardening';
import * as migration_20261128_230000_phase12b_production_foundation from './20261128_230000_phase12b_production_foundation';

export const migrations = [
  {
    up: migration_20261128_160000_phase03_identity_foundation.up,
    down: migration_20261128_160000_phase03_identity_foundation.down,
    name: '20261128_160000_phase03_identity_foundation',
  },
  {
    up: migration_20261128_164322_phase04_catalog.up,
    down: migration_20261128_164322_phase04_catalog.down,
    name: '20261128_164322_phase04_catalog',
  },
  {
    up: migration_20261128_165341_phase05_enrollments.up,
    down: migration_20261128_165341_phase05_enrollments.down,
    name: '20261128_165341_phase05_enrollments',
  },
  {
    up: migration_20261128_170500_phase06_bunny_lessons.up,
    down: migration_20261128_170500_phase06_bunny_lessons.down,
    name: '20261128_170500_phase06_bunny_lessons',
  },
  {
    up: migration_20261128_171159_phase07_commerce.up,
    down: migration_20261128_171159_phase07_commerce.down,
    name: '20261128_171159_phase07_commerce',
  },
  {
    up: migration_20261128_193928_phase10_learning_progress.up,
    down: migration_20261128_193928_phase10_learning_progress.down,
    name: '20261128_193928_phase10_learning_progress',
  },
  {
    up: migration_20261128_195923_phase11_gift_commerce.up,
    down: migration_20261128_195923_phase11_gift_commerce.down,
    name: '20261128_195923_phase11_gift_commerce',
  },
  {
    up: migration_20261129_120000_phase115_transactional_hardening.up,
    down: migration_20261129_120000_phase115_transactional_hardening.down,
    name: '20261129_120000_phase115_transactional_hardening',
  },
  {
    up: migration_20261128_230000_phase12b_production_foundation.up,
    down: migration_20261128_230000_phase12b_production_foundation.down,
    name: '20261128_230000_phase12b_production_foundation',
  },
];
