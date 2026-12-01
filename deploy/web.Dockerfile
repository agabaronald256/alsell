FROM node:22-alpine AS marketplace-build
WORKDIR /app
COPY client/package.json client/package-lock.json ./
RUN npm ci
COPY client/ ./
ARG VITE_API_URL=/api
ARG VITE_SOCKET_URL=https://alsel.netivon.com
ARG VITE_DASHBOARD_URL=https://alsel.netivon.com/dashboard
ENV VITE_API_URL=${VITE_API_URL} \
    VITE_SOCKET_URL=${VITE_SOCKET_URL} \
    VITE_DASHBOARD_URL=${VITE_DASHBOARD_URL}
RUN npm run build

FROM node:22-alpine AS dashboard-build
WORKDIR /app
COPY dashboard/package.json dashboard/package-lock.json ./
RUN npm ci
COPY dashboard/ ./
ARG VITE_API_URL=/api
ARG VITE_BASE_PATH=/dashboard/
ARG VITE_CLIENT_URL=https://alsel.netivon.com
ENV VITE_API_URL=${VITE_API_URL} \
    VITE_BASE_PATH=${VITE_BASE_PATH} \
    VITE_CLIENT_URL=${VITE_CLIENT_URL}
RUN npm run build

FROM nginx:1.29-alpine
COPY deploy/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=marketplace-build /app/dist/ /usr/share/nginx/html/
COPY --from=dashboard-build /app/dist/ /usr/share/nginx/html/dashboard/

EXPOSE 8080
