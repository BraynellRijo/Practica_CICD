import { appendFileSync } from 'node:fs';
import { setTimeout as delay } from 'node:timers/promises';

const required = ['RENDER_API_KEY', 'RENDER_WORKSPACE_ID', 'IMAGE_URL'];
for (const name of required) {
    if (!process.env[name]) throw new Error(`Falta configurar ${name} en GitHub Actions.`);
}
const { RENDER_API_KEY, RENDER_SERVICE_ID, RENDER_SERVICE_URL, RENDER_WORKSPACE_ID, IMAGE_URL } = process.env;
const serviceName = 'practica-cicd';
const api = 'https://api.render.com/v1';
if (!/^tea-[a-z0-9]+$/.test(RENDER_WORKSPACE_ID)) throw new Error('Workspace de Render inválido.');
if (!/^docker\.io\/braynellr\/hola-mundo-web@sha256:[a-f0-9]{64}$/.test(IMAGE_URL)) {
    throw new Error('Se requiere el digest de la imagen de esta práctica.');
}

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

let service;
let deploy;
if (RENDER_SERVICE_ID) {
    if (!/^srv-[a-z0-9]+$/.test(RENDER_SERVICE_ID)) throw new Error('RENDER_SERVICE_ID inválido.');
    service = await request(`/services/${RENDER_SERVICE_ID}`);
} else {
    const query = new URLSearchParams({ ownerId: RENDER_WORKSPACE_ID, name: serviceName, limit: '100' });
    const matches = (await request(`/services?${query}`))
        .map((item) => item.service)
        .filter((item) => item.ownerId === RENDER_WORKSPACE_ID && item.name === serviceName);
    if (matches.length > 1) throw new Error('Hay varios servicios coincidentes en Render.');
    service = matches[0];
    if (!service) {
        const created = await request('/services', {
            method: 'POST',
            body: JSON.stringify({
                type: 'web_service', name: serviceName, ownerId: RENDER_WORKSPACE_ID,
                autoDeployTrigger: 'off',
                image: { ownerId: RENDER_WORKSPACE_ID, imagePath: IMAGE_URL },
                envVars: [{ key: 'NODE_ENV', value: 'production' }, { key: 'PORT', value: '10000' }],
                serviceDetails: {
                    runtime: 'image', plan: 'free', region: 'virginia',
                    numInstances: 1, healthCheckPath: '/health',
                },
            }),
        });
        service = created.service;
        if (created.deployId) deploy = { id: created.deployId };
        console.log(`Servicio gratuito creado: ${service?.id}`);
    }
}
if (!/^srv-[a-z0-9]+$/.test(service?.id || '')) throw new Error('Render no devolvió un servicio válido.');
if (service.ownerId !== RENDER_WORKSPACE_ID) throw new Error('El servicio pertenece a otro workspace.');
if (service.type !== 'web_service' || service.serviceDetails?.runtime !== 'image') {
    throw new Error('El servicio de Render debe usar una imagen existente (runtime image).');
}
if (!service.imagePath?.startsWith('docker.io/braynellr/hola-mundo-web:') &&
    !service.imagePath?.startsWith('docker.io/braynellr/hola-mundo-web@')) {
    throw new Error('El servicio usa otra imagen de contenedor.');
}
const publicUrl = new URL(service.serviceDetails.url);
if (publicUrl.protocol !== 'https:') throw new Error('La URL de Render debe usar HTTPS.');
if (RENDER_SERVICE_URL && new URL(RENDER_SERVICE_URL).origin !== publicUrl.origin) {
    throw new Error('RENDER_SERVICE_URL no corresponde al servicio configurado.');
}
console.log(`Servicio: ${service.id}; URL: ${publicUrl.origin}`);
deploy ??= await request(`/services/${service.id}/deploys`, {
    method: 'POST',
    body: JSON.stringify({ imageUrl: IMAGE_URL }),
});
if (!/^dep-[a-z0-9]+$/.test(deploy.id || '')) throw new Error('Render no devolvió un ID de despliegue válido.');
console.log(`Despliegue iniciado: ${deploy.id}`);

const deadline = Date.now() + 15 * 60 * 1000;
const failures = new Set(['build_failed', 'update_failed', 'pre_deploy_failed', 'canceled', 'deactivated']);
let live = false;
while (Date.now() < deadline) {
    const current = await request(`/services/${service.id}/deploys/${deploy.id}`);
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
