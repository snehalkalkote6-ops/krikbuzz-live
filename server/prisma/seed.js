import { ensureAdminUser, ensureDemoMatch } from '../src/bootstrap.js';
import { prisma } from '../src/db/prisma.js';

async function main() {
  await ensureDemoMatch();
  console.log('Seeded demo match');
  await ensureAdminUser();
}

main()
  .catch((error) => {
    console.error('Seed failed:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
