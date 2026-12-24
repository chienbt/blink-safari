// SmartSpectra measures faces with Vulkan and stops with error 8 on a PC without a Vulkan device.
// Electron brings a software Vulkan driver (SwiftShader). It is used only when nothing better exists.
import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { KEY_NAME } from './settings.js';

const PROBE = fileURLToPath(new URL('./vulkan-probe.cjs', import.meta.url));

// Asks the Vulkan loader that comes with the SDK, in a separate process, how many devices it finds.
// A crash or a hang there means a broken driver: 'none'. If we could not ask at all: 'unknown'.
export function probeVulkan({ env = process.env, execPath = process.execPath, script = PROBE, timeoutMs = 10_000 } = {}) {
  let args;
  try {
    const sdk = createRequire(createRequire(import.meta.url).resolve('@smartspectra/node-sdk/main'));
    const runtime = path.dirname(sdk.resolve(`@smartspectra/node-sdk-${process.platform}-${process.arch}/package.json`));
    args = [script, sdk.resolve('koffi'), path.join(runtime, 'vulkan-1.dll')];
  } catch { return Promise.resolve('unknown'); }
  const childEnv = { ...env, ELECTRON_RUN_AS_NODE: '1' };
  delete childEnv[KEY_NAME];
  return new Promise((done) => {
    execFile(execPath, args, { env: childEnv, timeout: timeoutMs, windowsHide: true }, (error, stdout) => {
      if (typeof error?.code === 'string') return done('unknown');   // the process never started
      let answer;
      try { answer = JSON.parse(stdout); } catch { return done('none'); }
      done(answer.error ? 'unknown' : answer.devices > 0 ? 'found' : 'none');
    });
  });
}

// Must be finished before the SDK starts to measure. Returns one line for the log, or ''.
export async function chooseVulkan({
  env = process.env, platform = process.platform, exists = existsSync, probe = probeVulkan,
  icd = path.join(path.dirname(process.execPath), 'vk_swiftshader_icd.json'),
} = {}) {
  if (platform !== 'win32') return '';                              // the SDK has other drivers there
  if (env.VK_DRIVER_FILES || env.VK_ICD_FILENAMES) return '';       // the player has chosen a driver
  if (!exists(icd) || await probe() !== 'none') return '';
  env.VK_DRIVER_FILES = icd;
  return 'No working Vulkan graphics driver found. Using the software driver that comes with Electron, which is slower, and a smaller camera picture.';
}
