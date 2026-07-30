# Next.js needs its own Node server at runtime (unlike the old Vite build, which was
# static files served by nginx) - it's client-rendered here, but `next start` is still
# the simplest correct way to serve it.
FROM node:20-alpine AS build
WORKDIR /app
COPY frontend/package*.json ./
RUN npm install
COPY frontend/ .
# These become part of the built JS bundle (Next.js inlines NEXT_PUBLIC_* at build
# time) - the browser calls these directly, so localhost + the published Docker ports
# is correct even when the backend/ai-service run in other containers.
ENV NEXT_PUBLIC_API_URL=http://localhost:5001/api
ENV NEXT_PUBLIC_AI_SERVICE_URL=http://localhost:8000
RUN npm run build

FROM node:20-alpine
WORKDIR /app
COPY --from=build /app ./
EXPOSE 3000
CMD ["npm", "run", "start"]
