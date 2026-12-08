import { PrismaClient, RoleName } from '@prisma/client';
import argon2 from 'argon2';

const prisma = new PrismaClient();

async function main() {
  const roles = await Promise.all(Object.values(RoleName).map(name => prisma.role.upsert({ where: { name }, update: {}, create: { name } })));
  const email = (process.env.ADMIN_EMAIL || 'admin@example.invalid').toLowerCase();
  const password = process.env.ADMIN_PASSWORD || 'change-me-admin-password';
  const adminRole = roles.find(role => role.name === RoleName.ADMIN)!;
  const user = await prisma.user.upsert({
    where: { email },
    update: {},
    create: { email, displayName: 'TAYO Administrator', passwordHash: await argon2.hash(password) }
  });
  await prisma.userRole.upsert({ where: { userId_roleId: { userId: user.id, roleId: adminRole.id } }, update: {}, create: { userId: user.id, roleId: adminRole.id } });
  await prisma.streamProfile.upsert({
    where: { name: 'Copy - HLS' }, update: {},
    create: { name: 'Copy - HLS', copyVideo: true, copyAudio: true, segmentSeconds: 4, playlistSize: 6 }
  });
  console.log(`Seeded administrator ${email}. Change the password after first login.`);
}

main().finally(() => prisma.$disconnect());
