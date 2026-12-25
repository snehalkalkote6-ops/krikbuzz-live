import { PrismaClient } from '@prisma/client';
import { hashPassword } from '../src/auth/passwords.js';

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

  const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD;

  if (adminEmail && adminPassword) {
    const adminName = process.env.ADMIN_NAME?.trim() || 'Admin';
    const passwordHash = await hashPassword(adminPassword);

    await prisma.user.upsert({
      where: { email: adminEmail },
      update: {
        name: adminName,
        passwordHash,
        role: 'ADMIN',
      },
      create: {
        email: adminEmail,
        name: adminName,
        passwordHash,
        role: 'ADMIN',
      },
    });

    console.log(`Seeded admin user: ${adminEmail}`);
  } else {
    console.log(
      'ADMIN_EMAIL or ADMIN_PASSWORD not set; no admin user created.'
    );
  }
}

main()
  .catch((error) => {
    console.error('Seed failed:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
