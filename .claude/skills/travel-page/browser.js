/* 화면 확인용 브라우저(Playwright)를 찾아 준다. NODE_PATH를 따로 주지 않아도 된다 */
const { execSync } = require('child_process');
module.exports = () => {
  const spots = ['playwright', '/opt/node-tools/node_modules/playwright'];
  for (const s of spots) try { return require(s).chromium; } catch (_) {}
  try { return require(execSync('npm root -g').toString().trim() + '/playwright').chromium; } catch (_) { return null; }
};
