# Práctica CI/CD — Braynell Rijo

Aplicación sencilla con Express y Docker. Cada push a `main` ejecuta GitHub Actions para crear y subir la imagen a Docker Hub y desplegarla en Render.

- Aplicación: https://practica-cicd.onrender.com
- Docker Hub: https://hub.docker.com/r/braynellr/hola-mundo-web
- GitHub Actions: https://github.com/BraynellRijo/Practica_CICD/actions

## Configuración

En GitHub, **Settings → Secrets and variables → Actions**, guardar:

- `DOCKERHUB_TOKEN`: token de Docker Hub con escritura.
- `RENDER_API_KEY`: API key de Render.

El servicio de Render ya está creado y configurado en el flujo. La aplicación respeta `PORT` y ofrece `/health` para verificar el despliegue.

## Ejecutar localmente

```sh
npm ci
npm start
```

Abrir http://localhost:3000.
