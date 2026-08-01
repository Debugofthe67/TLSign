FROM node:20-slim

# Install system dependencies
# NOTE: libplist-utils installs the 'plistutil' binary
RUN apt-get update && apt-get install -y \
    curl \
    unzip \
    libssl-dev \
    libplist-utils \
    && rm -rf /var/lib/apt/lists/*

# Download pre-compiled zsign v1.1.1 binary
RUN curl -L https://github.com/zhlynn/zsign/releases/download/v1.1.1/zsign-linux-x86_64.tar.gz -o /tmp/zsign.tar.gz \
    && tar -xzf /tmp/zsign.tar.gz -C /usr/local/bin/ \
    && chmod +x /usr/local/bin/zsign \
    && rm /tmp/zsign.tar.gz

WORKDIR /app

COPY . .

RUN npm install --omit=dev

EXPOSE 3000

CMD ["node", "server.js"]
