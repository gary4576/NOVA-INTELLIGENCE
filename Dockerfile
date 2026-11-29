# Un contenedor para Node (público) y FastAPI (solo localhost), sin exponer Python.
FROM node:24-bookworm-slim AS node_runtime
FROM python:3.14-slim-bookworm
COPY --from=node_runtime /usr/local/bin/node /usr/local/bin/node
COPY --from=node_runtime /usr/local/lib/node_modules/npm /opt/npm
RUN ln -s /opt/npm/bin/npm-cli.js /usr/local/bin/npm && \
    apt-get update && apt-get install -y --no-install-recommends libgomp1 ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY analytics/requirements.txt analytics/requirements.txt
RUN python -m pip install --no-cache-dir -r analytics/requirements.txt
COPY server/package.json server/package.json
RUN cd server && npm install --omit=dev --no-audit --no-fund
COPY . .
RUN useradd -m -u 10001 nova && mkdir -p /app/uploads && chown -R nova:nova /app && chmod +x /app/scripts/serve.sh
USER nova
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3000 PYTHONUNBUFFERED=1
EXPOSE 3000
CMD ["/app/scripts/serve.sh"]
