# Práctica CI/CD — Braynell Rijo

Aplicación Express de la práctica anterior: **Hola Mundo / By Braynell Rijo**.

## Objetivo

Cada push a `main` ejecuta GitHub Actions para validar la aplicación, probar un contenedor, publicar la imagen en Docker Hub y desplegar esa misma imagen en Render por su digest inmutable. Los pull requests solo validan; no publican ni despliegan.

## Configuración de GitHub

Repositorio: https://github.com/BraynellRijo/Practica_CICD

En **Settings → Secrets and variables → Actions**, configurar:

| Tipo | Nombre | Valor |
| --- | --- | --- |
| Secret | `DOCKERHUB_TOKEN` | Token de Docker Hub con permiso de escritura sobre `braynellr/hola-mundo-web`. |
| Secret | `RENDER_API_KEY` | API key de Render con acceso al servicio. |
| Variable | `RENDER_SERVICE_ID` | ID real del servicio, comienza con `srv-`. |
| Variable | `RENDER_SERVICE_URL` | URL pública HTTPS real de la aplicación. |

Los tokens se guardan en GitHub Secrets. Nunca se escriben en este repositorio.

## Servicio en Render

Crear una sola vez un **Web Service → Existing Image** con `docker.io/braynellr/hola-mundo-web:latest`. Usar el plan gratuito si está disponible, configurar `NODE_ENV=production`, `PORT=10000` y Health Check Path `/health`. La imagen debe ser pública; para una imagen privada configurar también las credenciales del registro en Render.

El flujo publica primero en Docker Hub. Después llama a la API de Render con la imagen por digest, espera el estado `live` y comprueba `/health`. El servicio debe ser de tipo **imagen existente**, no un servicio que reconstruye el repositorio.

En la primera ejecución, si todavía no existe el servicio, el trabajo `publish` puede completarse y `deploy` fallará por configuración pendiente. Crear entonces el servicio con la imagen recién publicada, completar las dos variables y volver a ejecutar el flujo.

## Ejecución local

```sh
npm install
npm run check
npm test
npm start
```

Abrir http://localhost:3000. El puerto respeta la variable `PORT`.

```sh
docker build -t hola-mundo-web .
docker run --rm -p 3000:3000 hola-mundo-web
```

## Evidencia de la práctica

1. GitHub → Actions → último flujo con `verify`, `publish` y `deploy` en verde.
2. Docker Hub → https://hub.docker.com/r/braynellr/hola-mundo-web/tags con `latest` y `sha-<commit>`.
3. Render → despliegue `live` y URL pública mostrando Hola Mundo.
4. URL pública `/health` devolviendo `{"status":"ok"}`.

GitHub Actions incluye en el resumen del trabajo la imagen exacta, el ID de despliegue y la URL verificada.

## Recuperación

Para volver a una versión anterior, usar en Render **Deploy a specific image** con `docker.io/braynellr/hola-mundo-web:sha-<commit-anterior>` o su digest. También se puede revertir el commit en GitHub: el siguiente push a `main` vuelve a ejecutar el flujo completo.

## Referencias oficiales

- https://docs.docker.com/build/ci/github-actions/
- https://render.com/docs/deploying-an-image
- https://api-docs.render.com/reference/create-deploy
- https://api-docs.render.com/reference/retrieve-deploy
