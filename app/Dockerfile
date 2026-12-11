# Dockerfile — RX DentoMax (Flutter Web)
# Etapa 1: compila la app Flutter para web. Etapa 2: la sirve con Nginx en el puerto 8085.

FROM ghcr.io/cirruslabs/flutter:stable AS build
WORKDIR /app

# URLs del backend FastAPI y del CMS (archivos subidos), vistas desde el navegador del host
ARG API_URL=http://localhost:8001/api
ARG MEDIA_URL=http://localhost:3001

# Resolver dependencias primero para aprovechar la caché de capas
COPY pubspec.yaml ./
RUN flutter pub get

# Copiar el código y compilar (sin service worker PWA para evitar caché obsoleta en rebuilds)
COPY . .
RUN flutter pub get && \
    flutter build web --release \
      --pwa-strategy=none \
      --dart-define=API_URL=${API_URL} \
      --dart-define=MEDIA_URL=${MEDIA_URL}

FROM nginx:alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/build/web /usr/share/nginx/html

# Puerto interno = puerto expuesto en el host
EXPOSE 8085
CMD ["nginx", "-g", "daemon off;"]
