import { appendFileSync } from 'node:fs';
import { setTimeout as delay } from 'node:timers/promises';

const required = ['RENDER_API_KEY', 'RENDER_SERVICE_ID', 'RENDER_SERVICE_URL', 'IMAGE_URL'];
for (const name of required) {
    if (!process.env[name]) throw new Error(`Falta configurar ${name} en GitHub Actions.`);
}
const { RENDER_API_KEY, RENDER_SERVICE_ID, RENDER_SERVICE_URL, IMAGE_URL } = process.env;
if (!/^srv-[a-z0-9]+$/.test(RENDER_SERVICE_ID)) throw new Error('RENDER_SERVICE_ID inválido.');
const publicUrl = new URL(RENDER_SERVICE_URL);
if (publicUrl.protocol !== 'https:') throw new Error('RENDER_SERVICE_URL debe usar HTTPS.');
const api = `https://api.render.com/v1/services/${RENDER_SERVICE_ID}`;

async function request(path, options = {}) {
    const response = await fetch(`${api}${path}`, {
        ...options,
        headers: {
            Authorization: `Bearer ${RENDER_API_KEY}`,
            'Content-Type': 'application/json',
        },
        signal: AbortSignal.timeout(30000),
    });
    // Do not log response bodies: they can contain sensitive configuration.
    if (!response.ok) throw new Error(`Render API respondió HTTP ${response.status}.`);
    return response.json();
}

const service = await request('');
if (service.serviceDetails?.runtime !== 'image') {
    throw new Error('El servicio de Render debe usar una imagen existente (runtime image).');
}
const configuredUrl = service.serviceDetails?.url;
if (configuredUrl && new URL(configuredUrl).origin !== publicUrl.origin) {
    throw new Error('RENDER_SERVICE_URL no corresponde al servicio configurado.');
}
const deploy = await request('/deploys', {
    method: 'POST',
    body: JSON.stringify({ imageUrl: IMAGE_URL }),
});
if (!/^dep-[a-z0-9]+$/.test(deploy.id || '')) throw new Error('Render no devolvió un ID de despliegue válido.');
console.log(`Despliegue iniciado: ${deploy.id}`);

const deadline = Date.now() + 15 * 60 * 1000;
const failures = new Set(['build_failed', 'update_failed', 'pre_deploy_failed', 'canceled', 'deactivated']);
let live = false;
while (Date.now() < deadline) {
    const current = await request(`/deploys/${deploy.id}`);
    console.log(`Estado de Render: ${current.status}`);
    if (current.status === 'live') { live = true; break; }
    if (failures.has(current.status)) throw new Error(`Falló el despliegue: ${current.status}`);
    await delay(10000);
}
if (!live) throw new Error('Render no completó el despliegue en 15 minutos.');

const response = await fetch(new URL('/health', publicUrl), {
    signal: AbortSignal.timeout(60000),
});
if (!response.ok || (await response.json()).status !== 'ok') {
    throw new Error('Falló la comprobación HTTP de producción.');
}
console.log(`Producción verificada: ${publicUrl.origin}`);
if (process.env.GITHUB_STEP_SUMMARY) {
    appendFileSync(process.env.GITHUB_STEP_SUMMARY,
        `## Despliegue verificado\n\n- Imagen: \`${IMAGE_URL}\`\n- Render: \`${deploy.id}\`\n- Aplicación: ${publicUrl.origin}\n- Salud: HTTP 200, status ok\n`);
}
