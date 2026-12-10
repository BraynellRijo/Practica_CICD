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
| Variable opcional | `RENDER_SERVICE_ID` | Permite elegir un servicio existente, comienza con `srv-`. |
| Variable opcional | `RENDER_SERVICE_URL` | Verificación adicional de la URL pública HTTPS. |

Los tokens se guardan en GitHub Secrets. Nunca se escriben en este repositorio.

## Servicio en Render

El flujo busca el servicio `practica-cicd` en **Braynell's workspace** (`tea-dcd1hfh42hec738ogsdg`). Si todavía no existe, lo crea automáticamente con la imagen recién publicada, plan `free`, región Virginia, `NODE_ENV=production`, `PORT=10000` y Health Check Path `/health`. Si Render no permite el plan gratuito, la ejecución falla sin seleccionar un plan de pago. La imagen debe ser pública.

El flujo publica primero en Docker Hub. Después llama a la API de Render con la imagen por digest, espera el estado `live` y comprueba `/health`. El servicio debe ser de tipo **imagen existente**, no un servicio que reconstruye el repositorio.

Solo se requieren los dos secretos. El ID y la URL del servicio se descubren automáticamente y aparecen en el registro y resumen del despliegue. Las siguientes ejecuciones reutilizan el mismo servicio.

## Ejecución local

```sh
npm ci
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
