// Runs in a short-lived process of its own, because a broken graphics driver can crash it.
//   node vulkan-probe.cjs <koffi> <vulkan-1.dll>
// Prints how many Vulkan devices the loader finds: {"devices":1}
const [, , koffiPath, loaderPath] = process.argv;
const answer = (value) => { process.stdout.write(JSON.stringify(value)); process.exit(0); };

let create, enumerate;
try {
  const loader = require(koffiPath).load(loaderPath);
  create = loader.func('int32_t vkCreateInstance(const void *info, const void *allocator, _Out_ void **instance)');
  enumerate = loader.func('int32_t vkEnumeratePhysicalDevices(void *instance, _Inout_ uint32_t *count, void *devices)');
} catch (e) { answer({ error: e.message }); }

const info = Buffer.alloc(64);   // an empty VkInstanceCreateInfo (64 bit)
info.writeUInt32LE(1, 0);        // VK_STRUCTURE_TYPE_INSTANCE_CREATE_INFO
const instance = [null], count = [0];
const result = create(info, null, instance) || enumerate(instance[0], count, null);
answer({ devices: result === 0 ? count[0] : 0, result });
