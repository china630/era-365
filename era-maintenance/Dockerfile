FROM node:22-alpine
WORKDIR /app
COPY era-maintenance/server.mjs ./server.mjs
ENV PORT=8080
EXPOSE 8080
CMD ["node", "server.mjs"]