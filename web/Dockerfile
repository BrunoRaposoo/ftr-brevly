FROM node:24.14.1-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts
ARG VITE_BACKEND_URL=http://localhost:3333
ENV VITE_BACKEND_URL=$VITE_BACKEND_URL
COPY . .
RUN npm run build

FROM nginx:1.27.4-alpine AS release
LABEL org.opencontainers.image.title="brevly-web" \
      org.opencontainers.image.description="Brev.ly frontend (React + Vite served by nginx)" \
      org.opencontainers.image.source="https://github.com/BrunoRaposoo/ftr-brevly"
COPY --from=build /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/nginx.conf
EXPOSE 80
STOPSIGNAL SIGQUIT
HEALTHCHECK CMD wget -qO- http://127.0.0.1/ || exit 1
USER nginx
CMD ["nginx", "-g", "daemon off;"]
