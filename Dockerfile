FROM node:20-slim

# Install runtime dependencies (OpenSSL, curl, and unzip)
RUN apt-get update && apt-get install -y \
    curl \
    unzip \
    libssl-dev \
    && rm -rf /var/lib/apt/lists/*

# Download pre-compiled zsign v1.1.1 binary directly
RUN curl -L https://github.com/zhlynn/zsign/releases/download/v1.1.1/zsign-linux-x86_64.tar.gz -o /tmp/zsign.tar.gz \
    && tar -xzf /tmp/zsign.tar.gz -C /usr/local/bin/ \
    && chmod +x /usr/local/bin/zsign \
    && rm /tmp/zsign.tar.gz

WORKDIR /app

# Install app dependencies
COPY package*.json ./
RUN npm install --production

# Copy application source code
COPY . .

# Expose Railway PORT
EXPOSE 3000

CMD ["npm", "start"]
