FROM node:22-bookworm-slim

# Python for selfie verification; the compilers are needed to build dlib
RUN apt-get update \
 && apt-get install -y --no-install-recommends python3 python3-venv python3-dev build-essential cmake \
 && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Building dlib is slow and memory hungry, so limit parallel jobs
ENV CMAKE_BUILD_PARALLEL_LEVEL=2
COPY requirements.txt .
RUN python3 -m venv /opt/venv && /opt/venv/bin/pip install --no-cache-dir -r requirements.txt

COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY . .

# Photos live on a persistent volume mounted at /data
RUN rm -rf uploads private && ln -s /data/uploads uploads && ln -s /data/private private

ENV NODE_ENV=production PYTHON_BIN=/opt/venv/bin/python
CMD ["sh", "-c", "mkdir -p /data/uploads /data/private/selfies && exec node app.js"]
