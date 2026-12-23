// Installs the app on a running emulator and uses it the way a person would.
//   node test/emulator.mjs <debug.apk> <preview.apk> <folder for screenshots>
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const { _android } = createRequire(process.env.PLAYWRIGHT_FROM || import.meta.url)('playwright');
const [debugApk, previewApk, out = 'shots'] = process.argv.slice(2), PKG = 'app.my2027.planner.debug', ACT = 'app.my2027.planner.MainActivity';
mkdirSync(out, { recursive: true });
const adb = (...a) => execFileSync('adb', a, { encoding: 'utf8', maxBuffer: 1 << 28 }), sh = c => adb('shell', c), wait = ms => new Promise(r => setTimeout(r, ms));
let api = '?'; const facts = {};
let n = 0; const shot = name => writeFileSync(`${out}/${String(++n).padStart(2, '0')}-${name}.png`, execFileSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 1 << 28 }));
const note = (kind, title, text) => process.env.GITHUB_ACTIONS && console.log(`::${kind} title=${title.replace(/[,:\n]/g, ' ')}::${(text || title).slice(0, 3000).replace(/%/g, '%25').replace(/\r?\n/g, '%0A')}`);
const results = [], ok = (name, pass, info = '') => { results.push([name, !!pass]); console.log(pass ? '  ok  ' : ' FAIL ', name, pass ? '' : info); if (!pass) note('error', name, String(info)); };
const until = async (f, ms = 15000) => { const t = Date.now(); for (;;) { try { const v = await f(); if (v) return v; } catch (e) { if (Date.now() - t > ms) throw e; } if (Date.now() - t > ms) return null; await wait(300); } };
const front = () => (sh('dumpsys activity activities').match(/(?:topResumedActivity|mResumedActivity).*/) || [''])[0];
const launch = pkg => sh(`am start -W -n ${pkg}/${ACT}`), pid = pkg => { try { return sh(`pidof ${pkg}`).trim(); } catch { return ''; } };
const alarms = pkg => (sh('dumpsys alarm').match(new RegExp(`tag=\\*walarm\\*:${pkg.replaceAll('.', '\\.')}/`, 'g')) || []).length;
// Taps something outside the web page, found by its id or text
const dump = () => sh('rm -f /sdcard/u.xml; uiautomator dump /sdcard/u.xml >/dev/null 2>&1; cat /sdcard/u.xml 2>/dev/null; true'), middle = node => { const m = node?.match(/bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/); return m && `${(+m[1] + +m[3]) >> 1} ${(+m[2] + +m[4]) >> 1}`; };
// The emulator draws in software and is slow at it, so Android may ask whether to wait: say yes. Every freeze is still judged at the end.
const screen = () => { const t = dump(), at = middle((t.match(/<node [^>]*android:id\/aerr_wait[^>]*>/) || [])[0]); if (at) { sh('input tap ' + at); return dump(); } return t; };
const tapNative = async re => { const node = await until(() => (screen().match(/<node [^>]*>/g) || []).find(x => re.test(x)), 20000), at = middle(node); if (!at) throw Error('not on screen: ' + re); sh('input tap ' + at); };
const shade = () => sh('dumpsys notification --noredact');

const [device] = await _android.devices(); device.setDefaultTimeout(20000);
const page = async () => (await device.webView({ pkg: PKG })).page();
let p;
const part = async (name, f) => { console.log('\n' + name); try { await f(); } catch (e) { ok(name + ' ran to the end', false, e.stack); try { shot('stopped-' + name.replace(/\W+/g, '-')); } catch { } } };
await part('Opening', async () => {
  api = sh('getprop ro.build.version.sdk').trim(); console.log('API', api);
  // a fresh emulator is busy for a while: let it settle. The older ones get the smaller screen of a budget phone, just as wide in the layout.
  if (+api < 37) sh('wm size 720x1600; wm density 280'); await until(() => parseFloat(sh('cat /proc/loadavg')) < 5, 120000); sh('input keyevent KEYCODE_HOME'); await wait(1000); screen(); facts.load = sh('cat /proc/loadavg').split(' ')[0];
  adb('install', '-r', debugApk); launch(PKG); await wait(250); shot('opening'); await wait(600); shot('growing');
  p = await page(); await p.waitForSelector('.hab'); await wait(2500); shot('today');
  const info = await p.evaluate(() => ({ ua: navigator.userAgent.match(/Chrome\/\d+/)?.[0], cap: !!CAP, sat: parseFloat(getComputedStyle(document.body, '::before').height), wide: document.documentElement.scrollWidth <= innerWidth, w: innerWidth, h: innerHeight, plugins: ['LocalNotifications', 'App', 'Haptics', 'SplashScreen', 'SystemBars', 'Filesystem', 'Share', 'Screen'].filter(k => !Capacitor.isPluginAvailable(k)) }));
  Object.assign(facts, info); console.log(info); ok('runs as the app', info.cap); ok('every plugin is there', !info.plugins.length, info.plugins); ok('fits the screen', info.wide);

});
await part('Reminders', async () => {
  await p.locator('text=Keep them').click(); await p.locator('text=Turn on reminders').click();
  if (await until(() => /permissioncontroller/.test(front()), 6000)) { await wait(700); shot('permission'); await tapNative(/permission_allow_button/); }
  ok('reminders turn on', await until(() => p.evaluate(() => S.settings.notify && nst.perm === 'granted')));
  ok('on the minute without another setting', await until(() => p.evaluate(() => nst.exact === 'granted'), 5000), await p.evaluate(() => nst.exact));
  await p.evaluate(() => { closeSheet(); addTask({ title: 'Emulator call', date: addDays(today(), 1), time: '19:30' }); }); let took = Date.now();
  const pend = () => p.evaluate(async () => (await LN.getPending()).notifications.map(x => x.title)); ok('Android holds the reminder', await until(async () => (await pend()).includes('Emulator call'), 30000), (await pend()).length); facts.scheduledIn = Date.now() - took; ok('as real alarms', alarms(PKG) > 0, alarms(PKG));
  await p.evaluate(() => { location.hash = 'prefs'; }); await wait(900); await p.locator('text=Send a test').scrollIntoViewIfNeeded(); await wait(300); shot('settings');
  await p.evaluate(() => A.nttest()); sh('input keyevent KEYCODE_HOME'); await wait(400); sh(`am kill ${PKG}`); await wait(500); const gone = !pid(PKG);
  ok('arrives with the app closed', await until(() => /Reminders reach you/.test(shade()), 25000), gone ? '' : 'the app was still running'); console.log('  app process was gone:', gone);
  sh('cmd statusbar expand-notifications'); await wait(1500); shot('notification'); await tapNative(/Reminders reach you/); await wait(3500);
  ok('tapping opens the planner', front().includes(PKG), front()); p = await page(); await p.waitForSelector('.hab, .page'); await until(() => p.evaluate(() => route === 'today')); ok('on Today', await p.evaluate(() => route === 'today')); await wait(1500);

});
await part('Back button', async () => {
  launch(PKG); await wait(800); p = await page(); await p.evaluate(() => { closeSheet(); go('today'); }); await wait(700);
  await p.evaluate(() => { document.querySelector('.tabs [data-to=more]').click(); }); await wait(700); await p.evaluate(() => { document.querySelector('.tile[data-to=budget]').click(); }); await wait(900); shot('budget'); await p.evaluate(() => A.new({ dataset: { c: 'tx' } })); await wait(700); shot('sheet');
  const back = async () => { sh('input keyevent KEYCODE_BACK'); await wait(900); };
  await p.locator('#sheet input').first().click(); await wait(1500); shot('keyboard'); if (/mInputShown=true/.test(sh('dumpsys input_method'))) { ok('the field stays above the keyboard', await p.evaluate(() => document.activeElement.getBoundingClientRect().bottom < innerHeight)); await back(); }
  await back(); ok('back closes the sheet', await p.evaluate(() => !$('#sheet').classList.contains('on') && route === 'budget'), await p.evaluate(() => route)); await back(); ok('back to More', await p.evaluate(() => route === 'more'), await p.evaluate(() => route)); await back(); ok('back to Today', await p.evaluate(() => route === 'today'), await p.evaluate(() => route)); await back(); ok('back leaves from Today', !front().includes(PKG), front());

});
await part('Timer', async () => {
  launch(PKG); await wait(1200); p = await page(); await p.evaluate(() => { startTimer({ kind: 'focus', min: .4, label: 'Emulator focus' }); ui.over = true; keepAwake(true); drawOver(); }); await wait(1200); shot('focus'); ok('screen stays on', /KEEP_SCREEN_ON/.test(sh('dumpsys window windows').split(PKG).slice(1).join('')));
  sh('input keyevent KEYCODE_HOME'); ok('timer rings from outside', await until(() => /Focus time is over/.test(shade()), 45000));

});
await part('Backup and offline', async () => {
  launch(PKG); await wait(1500); p = await page(); await p.evaluate(() => { A.fend(); A.export(); }); await p.waitForSelector('text=Save to Documents'); await wait(500); await p.locator('text=Save to Documents').click(); await wait(1500); ok('backup in Documents', /my-2027-backup/.test(sh('ls /sdcard/Documents')), sh('ls /sdcard/Documents'));
  await p.evaluate(() => { location.hash = 'today'; }); await wait(700); const before = await p.evaluate(() => { const h = S.habits.find(x => !x.log[today()]); document.querySelector(`.hab[data-id="${h.id}"]`).click(); return h.id; }); await wait(900); shot('tick'); await wait(600);
  // the web view writes its own storage seconds late, so stop the app straight after a second tick
  sh('cmd connectivity airplane-mode enable'); const last = await p.evaluate(() => { const h = S.habits.find(x => !x.log[today()]); document.querySelector(`.hab[data-id="${h.id}"]`).click(); return h.id; }); await wait(150); sh(`am force-stop ${PKG}`); await wait(500); launch(PKG); await wait(1500); p = await page(); await p.waitForSelector('.hab'); ok('opens without internet, tick kept', await p.evaluate(id => !!S.habits.find(x => x.id === id).log[today()], before)); ok('nothing lost when stopped at once', await p.evaluate(id => !!S.habits.find(x => x.id === id).log[today()], last)); await wait(1500); shot('offline');
  const errors = sh('logcat -d -v brief').split('\n').filter(l => /Process: app\.my2027|Capacitor\/Console.*(Uncaught|TypeError|ReferenceError)/.test(l) && !/Error injecting safe area CSS/.test(l)); ok('no crashes or script errors', !errors.length, errors.slice(0, 5).join('\n'));

});
// How long the app's main thread stood still, longest first, in ms
const stalls = pkg => { const id = pid(pkg); return (sh('logcat -d -v brief').match(new RegExp(`Choreographer\\( *${id}\\): Skipped \\d+`, 'g')) || []).map(l => Math.round(+l.match(/\d+$/) * 16.7)).sort((a, b) => b - a).slice(0, 5); };
await part('Test APK', async () => {
  facts.stallsDebug = stalls(PKG); writeFileSync(`${out}/logcat-1.txt`, sh('logcat -d').slice(-900000));
  const T = 'app.my2027.planner.test'; sh('cmd statusbar collapse'); sh(`am force-stop ${PKG}`); adb('uninstall', PKG); adb('install', '-r', previewApk); await wait(4000); sh('logcat -c');
  if (+api < 36) sh('settings put global animator_duration_scale 0');   // the screen reader used here cannot read a moving page on older versions. This also tries the app the way people who turn animations off see it.
 
  const t0 = Date.now(); launch(T); shot('test-apk-first'); let tree = ''; const open = await until(() => /habits done/.test(tree = screen()), 60000); facts.testApkOpenedIn = Date.now() - t0; ok('test APK opens', open, tree.replace(/<[^>]*text=""[^>]*>/g, '').slice(0, 1500)); await wait(1500); shot('test-apk');
  // the shrunk build must still reach the phone: turn reminders on by hand and look for the alarms
  await tapNative(/text="Keep them"/); await tapNative(/text="Turn on reminders"/); await tapNative(/permission_allow_button/); ok('test APK sets reminders', await until(() => alarms(T) > 0, 40000), alarms(T)); shot('test-apk-reminders');
  sh(`am force-stop ${T}`); launch(T); await until(() => /habits done/.test(screen()), 30000); await wait(2500); const x = screen(); ok('test APK keeps what you did', /habits done/.test(x) && !/Keep them|Turn on reminders/.test(x)); shot('test-apk-again');
  facts.stallsTest = stalls(T); const crash = sh('logcat -d').match(/.*Process: app\.my2027.*/g) || []; ok('test APK does not crash', !crash.length, crash.join('\n'));
  sh('input keyevent KEYCODE_HOME'); await wait(800); sh('input swipe 360 1300 360 400 200'); await wait(2500); shot('launcher');
});
writeFileSync(`${out}/logcat.txt`, sh('logcat -d').slice(-900000));
await part('Freezes', async () => {
  // Waiting for the emulator to draw is the emulator's doing. Anything else that holds the app up for five seconds is ours.
  adb('root'); await wait(3000); adb('wait-for-device'); const ours = []; facts.slowDrawing = 0;
  for (const f of sh('ls /data/anr').split(/\s+/).filter(Boolean)) { const t = sh(`cat /data/anr/${f}`), main = t.match(/"main" prio[\s\S]*?\n\n/)?.[0] || ''; if (!/^Cmd line: app\.my2027/m.test(t.split('"main" prio')[0])) continue; writeFileSync(`${out}/anr-${f}.txt`, t); if (/nSyncAndDrawFrame/.test(main)) facts.slowDrawing++; else ours.push(main); }
  ok('nothing of ours freezes the app', !ours.length, ours.join('\n').slice(0, 2500));
});
const bad = results.filter(r => !r[1]); console.log(`${results.length - bad.length} passed, ${bad.length} failed`); note('notice', `Android ${api}`, `${results.length - bad.length} passed, ${bad.length} failed. ${JSON.stringify(facts)}`); writeFileSync(`${out}/result.txt`, results.map(r => `${r[1] ? 'ok' : 'FAIL'} ${r[0]}`).join('\n') + '\n');
await device.close().catch(() => { }); process.exit(bad.length ? 1 : 0);
