FROM node:20-slim

# Install runtime dependencies (OpenSSL, curl, and unzip)
RUN apt-get update && apt-get install -y \
    curl \
    unzip \
    libssl-dev \
    && rm -rf /var/lib/apt/lists/*

# Download and extract the official pre-compiled zsign binary directly to /usr/local/bin
RUN curl -L https://github.com/zhlynn/zsign/releases/download/v1.1.1/zsign-linux-x86_64.tar.gz -o /tmp/zsign.tar.gz \
    && tar -xzf /tmp/zsign.tar.gz -C /usr/local/bin/ \
    && chmod +x /usr/local/bin/zsign \
    && rm /tmp/zsign.tar.gz

WORKDIR /app

# Copy package files first to leverage Docker layer caching
COPY package*.json ./

# Install npm dependencies (using --omit=dev to quiet npm warnings)
RUN npm install --omit=dev

# Copy the rest of your application code
COPY . .

# Expose Railway PORT
EXPOSE 3000

CMD ["npm", "start"]
