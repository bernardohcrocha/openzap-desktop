FROM node:20-alpine AS builder
ARG DATABASE_URL
ARG OPENZAP_API_URL
ARG OPENZAP_API_KEY
ARG JWT_SECRET
ENV DATABASE_URL=$DATABASE_URL
ENV OPENZAP_API_URL=$OPENZAP_API_URL
ENV OPENZAP_API_KEY=$OPENZAP_API_KEY
ENV JWT_SECRET=$JWT_SECRET
WORKDIR /app
COPY package*.json ./
RUN npm install
COPY . .
RUN npm run build

FROM node:20-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV HOSTNAME=0.0.0.0
ENV PORT=3000
COPY --from=builder /app/public ./public
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
EXPOSE 3000
CMD ["node", "server.js"]
