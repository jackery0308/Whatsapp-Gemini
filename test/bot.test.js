// Loads index.js against stand-ins for WhatsApp and Gemini: no phone, key, network or npm install needed.
const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');

const handlers = {};
let prompts = [];
let generate;

const fakes = {
  'whatsapp-web.js': { Client: class { on(event, fn) { handlers[event] = fn; } initialize() {} } },
  'qrcode-terminal': { generate() {} },
  dotenv: { config() {} },
  '@google/generative-ai': {
    GoogleGenerativeAI: class {
      getGenerativeModel() {
        return { generateContent: async prompt => { prompts.push(prompt); return generate(); } };
      }
    },
  },
};
const load = Module._load;
Module._load = function (request, ...rest) { return fakes[request] || load.call(this, request, ...rest); };
require('../index.js');

async function send(body) {
  const replies = [];
  await handlers.message({ body, reply: async text => replies.push(text) });
  return replies;
}

test.beforeEach(t => {
  prompts = [];
  generate = () => ({ response: { text: () => 'answer' } });   // as the real API: no promptFeedback
  t.mock.method(console, 'log', () => {});
  t.mock.method(console, 'error', () => {});
});

test('normal chats never get an automatic reply', async () => {
  for (const body of ['see you at 8', 'issue #4 is fixed', '', '#', '#   ']) assert.deepEqual(await send(body), []);
  assert.equal(prompts.length, 0);
});

test('a message starting with # is answered, without the #', async () => {
  assert.deepEqual(await send('#  what is 2+2?'), ['answer']);
  assert.deepEqual(prompts, ['what is 2+2?']);
});

test('errors are not sent into the chat', async () => {
  generate = () => { throw new Error('API key SECRET is invalid'); };
  const [reply] = await send('#hi');
  assert.ok(!reply.includes('SECRET'));
});
