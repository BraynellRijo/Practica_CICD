const { test } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const app = require('../app');

test('HTTP routes respond correctly', async (t) => {
    const server = app.listen(0, '127.0.0.1');
    t.after(() => new Promise((resolve, reject) => {
        server.close((error) => error ? reject(error) : resolve());
    }));
    await once(server, 'listening');
    const base = `http://127.0.0.1:${server.address().port}`;

    await t.test('home preserves the original message and author', async () => {
        const response = await fetch(base);
        assert.equal(response.status, 200);
        const html = await response.text();
        assert.match(html, /Hola Mundo/);
        assert.match(html, /By Braynell Rijo/);
    });
    await t.test('health endpoint returns JSON', async () => {
        const response = await fetch(`${base}/health`);
        assert.equal(response.status, 200);
        assert.deepEqual(await response.json(), { status: 'ok' });
    });
    await t.test('unknown route returns 404', async () => {
        const response = await fetch(`${base}/missing`);
        assert.equal(response.status, 404);
    });
});
