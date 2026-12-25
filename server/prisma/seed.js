import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  // Upsert makes the seed safe to run multiple times without creating duplicates
  await prisma.match.upsert({
    where: { id: 'demo' },
    update: {
      title: 'Demo Match (Simulated)',
      teamA: 'Midnight XI',
      teamB: 'Teal Strikers',
      oversPerInnings: 20,
      status: 'LIVE',
      isSimulated: true,
    },
    create: {
      id: 'demo',
      title: 'Demo Match (Simulated)',
      teamA: 'Midnight XI',
      teamB: 'Teal Strikers',
      oversPerInnings: 20,
      status: 'LIVE',
      isSimulated: true,
    },
  });

  await prisma.innings.upsert({
    where: {
      matchId_number: {
        matchId: 'demo',
        number: 1,
      },
    },
    update: {
      battingTeam: 'Midnight XI',
      bowlingTeam: 'Teal Strikers',
    },
    create: {
      matchId: 'demo',
      number: 1,
      battingTeam: 'Midnight XI',
      bowlingTeam: 'Teal Strikers',
    },
  });

  console.log('Seeded demo match');
}

main()
  .catch((error) => {
    console.error('Seed failed:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
