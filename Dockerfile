FROM node:20-slim

# Install system dependencies
RUN apt-get update && apt-get install -y \
    curl \
    unzip \
    libssl-dev \
    && rm -rf /var/lib/apt/lists/*

# Install precompiled zsign binary
RUN curl -L https://github.com/zhlynn/zsign/releases/download/v1.1.1/zsign-linux-x86_64.tar.gz -o /tmp/zsign.tar.gz \
    && tar -xzf /tmp/zsign.tar.gz -C /usr/local/bin/ \
    && chmod +x /usr/local/bin/zsign \
    && rm /tmp/zsign.tar.gz

WORKDIR /app

# Copy files from current build context
COPY . .

# If package.json ended up inside a subfolder (e.g. Tlsigndev/ or tlsign/app/), 
# move everything up to /app root automatically before running npm
RUN if [ ! -f package.json ]; then \
      cp -r ./*/* . 2>/dev/null || true; \
    fi

# Install dependencies
RUN npm install --omit=dev

EXPOSE 3000

CMD ["node", "server.js"]
