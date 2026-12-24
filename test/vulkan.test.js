import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chooseVulkan, probeVulkan } from '../src/main/vulkan.js';

const ICD = 'C:\\game\\vk_swiftshader_icd.json';
async function choose({ found = 'none', env = {}, platform = 'win32', there = true } = {}) {
  let probes = 0;
  const line = await chooseVulkan({ env, platform, icd: ICD, exists: (f) => there && f === ICD, probe: async () => { probes++; return found; } });
  return { line, env, probes };
}

test('no Vulkan device: the software driver of Electron is chosen, and one line says so', async () => {
  const r = await choose();
  assert.equal(r.env.VK_DRIVER_FILES, ICD);
  assert.match(r.line, /software/i); assert.doesNotMatch(r.line, /\n/);
});

test('a real Vulkan device is left alone, and so is a PC where the question could not be asked', async () => {
  for (const found of ['found', 'unknown']) {
    const r = await choose({ found });
    assert.deepEqual(r.env, {}); assert.equal(r.probes, 1);
  }
});

test('a driver the player chose stays, under both names the loader knows, and is not probed', async () => {
  for (const name of ['VK_DRIVER_FILES', 'VK_ICD_FILENAMES']) {
    const r = await choose({ env: { [name]: 'D:\\mine.json' } });
    assert.deepEqual(r.env, { [name]: 'D:\\mine.json' }); assert.equal(r.probes, 0); assert.equal(r.line, '');
  }
});

test('Mac and Linux are not touched', async () => {
  for (const platform of ['darwin', 'linux']) {
    const r = await choose({ platform }); assert.deepEqual(r.env, {}); assert.equal(r.probes, 0);
  }
});

test('without the software driver file nothing is promised', async () => {
  const r = await choose({ there: false }); assert.deepEqual(r.env, {}); assert.equal(r.line, '');
});

test('the probe reads the answer of its child, and a crash or a hang counts as no Vulkan', async (t) => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'blink-vulkan-')); t.after(() => rmSync(dir, { recursive: true, force: true }));
  const cases = {
    found: 'process.stdout.write(JSON.stringify({ devices: 2 }))',
    none: 'process.stdout.write(JSON.stringify({ devices: 0, result: -3 }))',
    unknown: 'process.stdout.write(JSON.stringify({ error: "no koffi" }))',
    'none (crash)': 'process.exit(-1073741819)',
    'none (hang)': 'setInterval(() => {}, 1000)',
  };
  for (const [name, code] of Object.entries(cases)) {
    const script = path.join(dir, 'probe.cjs'); writeFileSync(script, code);
    assert.equal(await probeVulkan({ script, timeoutMs: name.includes('hang') ? 400 : 10_000 }), name.split(' ')[0], name);
  }
  assert.equal(await probeVulkan({ script: 'x', execPath: path.join(dir, 'nothing.exe') }), 'unknown');
});

test('the probe process never gets the key', async (t) => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'blink-vulkan-')); t.after(() => rmSync(dir, { recursive: true, force: true }));
  const script = path.join(dir, 'probe.cjs');
  writeFileSync(script, 'process.stdout.write(JSON.stringify({ devices: process.env.SMARTSPECTRA_API_KEY ? 0 : 1 }))');
  assert.equal(await probeVulkan({ script, env: { ...process.env, SMARTSPECTRA_API_KEY: 'not-a-real-key' } }), 'found');
});

test('the real probe answers on this computer, with the loader the SDK brings', { skip: process.platform !== 'win32' }, async () => {
  const software = path.resolve('node_modules/electron/dist/vk_swiftshader_icd.json');
  assert.match(await probeVulkan(), /^(found|none)$/);
  // Electron is downloaded at the first start, so on a fresh copy the software driver is not here yet.
  if (existsSync(software)) assert.equal(await probeVulkan({ env: { ...process.env, VK_DRIVER_FILES: software } }), 'found');
  assert.equal(await probeVulkan({ env: { ...process.env, VK_DRIVER_FILES: 'C:\\nothing.json' } }), 'none');
});
