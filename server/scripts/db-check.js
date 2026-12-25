import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const demoMatch = await prisma.match.findUnique({
    where: { id: 'demo' },
  });

  const [users, matches, innings, balls, predictions, chatMessages] =
    await Promise.all([
      prisma.user.count(),
      prisma.match.count(),
      prisma.innings.count(),
      prisma.ball.count(),
      prisma.prediction.count(),
      prisma.chatMessage.count(),
    ]);

  console.log('Demo match:', demoMatch);
  console.log('Table counts:', {
    users,
    matches,
    innings,
    balls,
    predictions,
    chatMessages,
  });
}

main()
  .catch((error) => {
    console.error('Database check failed:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
