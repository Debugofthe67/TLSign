FROM node:20-slim

# Install system dependencies (curl and unzip)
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

# Copy all files into container
COPY . .

# Print directory contents in Railway build logs for verification
RUN ls -la

# Install dependencies
RUN npm install --omit=dev

# Dynamic Railway Port
EXPOSE 3000

CMD ["node", "server.js"]
