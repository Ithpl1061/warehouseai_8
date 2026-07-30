FROM node:20-alpine
WORKDIR /app
COPY backend/package*.json ./
RUN npm install --omit=dev
COPY backend/ .
RUN npx prisma generate
EXPOSE 5001
CMD ["sh", "-c", "npx prisma migrate deploy && node src/server.js"]
