# Image pour Coolify (VPS 1), 30/12/2026 : servie par TechFlow OS sous os.techflow-agency.com/leave/ (alias réseau techflow-conges).
# Même domaine que TechFlow OS : la session Supabase (localStorage) n'est plus effacée par Safari dans l'iframe de l'OS.
FROM node:22-alpine AS build
WORKDIR /app
ARG VITE_SUPABASE_URL
ARG VITE_SUPABASE_PUBLISHABLE_KEY
ARG VITE_BASE=/leave/
ENV VITE_SUPABASE_URL=$VITE_SUPABASE_URL VITE_SUPABASE_PUBLISHABLE_KEY=$VITE_SUPABASE_PUBLISHABLE_KEY VITE_BASE=$VITE_BASE
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build

FROM nginx:1.27-alpine
COPY ops/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html/leave
EXPOSE 80
HEALTHCHECK CMD wget -qO- http://127.0.0.1/leave/ >/dev/null || exit 1
