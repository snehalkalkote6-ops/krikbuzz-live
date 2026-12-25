import { hashPassword } from './auth/passwords.js';
import { prisma } from './db/prisma.js';

export async function ensureDemoMatch() {
  // Upsert metadata without touching lastSeq or existing balls/innings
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

  const existingInnings = await prisma.innings.count({
    where: { matchId: 'demo' },
  });

  if (existingInnings === 0) {
    await prisma.innings.create({
      data: {
        matchId: 'demo',
        number: 1,
        battingTeam: 'Midnight XI',
        bowlingTeam: 'Teal Strikers',
      },
    });
  }
}

export async function ensureAdminUser() {
  const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD;

  if (!adminEmail || !adminPassword) {
    console.log(
      'ADMIN_EMAIL or ADMIN_PASSWORD not set; no admin user created.'
    );
    return;
  }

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
}
