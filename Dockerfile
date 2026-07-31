FROM node:20-slim

# Install system dependencies
RUN apt-get update && apt-get install -y \
    curl \
    unzip \
    libssl-dev \
    && rm -rf /var/lib/apt/lists/*

# Install pre-compiled zsign binary
RUN curl -L https://github.com/zhlynn/zsign/releases/download/v1.1.1/zsign-linux-x86_64.tar.gz -o /tmp/zsign.tar.gz \
    && tar -xzf /tmp/zsign.tar.gz -C /usr/local/bin/ \
    && chmod +x /usr/local/bin/zsign \
    && rm /tmp/zsign.tar.gz

WORKDIR /app

# Copy repo content
COPY . .

# DEBUG: Print all files copied into /app so we can inspect Railway's context
RUN echo "=== FILES IN /app ===" && ls -la /app

# Install dependencies
RUN npm install --omit=dev

EXPOSE 3000

CMD ["node", "server.js"]
