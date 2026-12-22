FROM node:24-alpine

WORKDIR /app

# Install dependencies using npmmirror registry.
# better-sqlite3@13.2.0 ships prebuilds/linuxmusl-x64.node ("gypfile": false),
# so python3/make/g++ are not required; verify the native addon loads cleanly on musl.
COPY package.json package-lock.json* ./
RUN (npm ci --ignore-scripts --registry=https://registry.npmmirror.com \
      || npm install --ignore-scripts --registry=https://registry.npmmirror.com) \
    && node -e "const DB=require('better-sqlite3'); const db=new DB(':memory:'); console.log('better-sqlite3 ok:', db.prepare('SELECT 1 AS ok').get()); db.close();"

# Copy application source
COPY . .

# Ensure persistent SQLite data directory exists and is writable
RUN mkdir -p /app/data && chmod 777 /app/data

# Build production Next.js bundle
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build

ENV NODE_ENV=production \
    PORT=3000 \
    HOSTNAME=0.0.0.0

EXPOSE 3000

CMD ["npm", "run", "start", "--", "-H", "0.0.0.0", "-p", "3000"]
