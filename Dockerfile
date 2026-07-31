FROM node:20-slim

# Install system build dependencies
RUN apt-get update && apt-get install -y \
    git \
    build-essential \
    pkg-config \
    libssl-dev \
    zip \
    unzip \
    && rm -rf /var/lib/apt/lists/*

# Compile zsign natively
RUN git clone https://github.com/zhlynn/zsign.git /tmp/zsign \
    && cd /tmp/zsign/build/linux \
    && make \
    && mv zsign /usr/local/bin/ \
    && rm -rf /tmp/zsign

WORKDIR /app

# COPY ALL FILES FIRST so package.json is guaranteed to exist
COPY . .

# Install dependencies quietly
RUN npm install --omit=dev

# Expose server port
EXPOSE 3000

CMD ["node", "server.js"]
