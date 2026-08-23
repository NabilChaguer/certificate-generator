const { PrismaClient } = require('../node_modules/.prisma/client');

(async () => {
  try {
    const p = new PrismaClient();
    const list = await p.certificate.findMany();
    console.log('SQL certificates count:', list.length);
    await p.$disconnect();
    process.exit(0);
  } catch (e) {
    console.error('SQL test failed:', e);
    process.exit(1);
  }
})();
