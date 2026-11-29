// Fails fast with a clear message on Node versions Next.js 16 does not support.
const [major] = process.versions.node.split('.').map(Number);
if (major < 20 || major >= 27) {
  console.error(`\n  StudyStreak needs Node.js 20.9–26 (you have ${process.version}).`);
  if (major >= 27) console.error('  Node 27 breaks Next.js 16 ("headers.hasOwnProperty is not a function").');
  console.error('  Install Node 24 LTS from https://nodejs.org (or run: nvm install 24 && nvm use 24).\n');
  process.exit(1);
}
