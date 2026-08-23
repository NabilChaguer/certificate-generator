const fs = require('fs');
const path = require('path');

(async () => {
  try {
    const dbPath = path.join(process.cwd(), 'data', 'nosql.json');
    await fs.promises.mkdir(path.dirname(dbPath), { recursive: true });
    let arr = [];
    try {
      const raw = await fs.promises.readFile(dbPath, 'utf8');
      arr = JSON.parse(raw || '[]');
    } catch {}
    arr.push({ id: 't-' + Date.now(), commonName: 'test', createdAt: new Date().toISOString() });
    await fs.promises.writeFile(dbPath, JSON.stringify(arr, null, 2));
    const final = JSON.parse(await fs.promises.readFile(dbPath, 'utf8'));
    console.log('NoSQL (file) certificates count:', final.length);
    process.exit(0);
  } catch (e) {
    console.error('NoSQL test failed:', e);
    process.exit(1);
  }
})();
