FROM node:20-slim

# Install C++ toolchain, OpenSSL, and unzip
RUN apt-get update && apt-get install -y \
    git \
    build-essential \
    libssl-dev \
    zip \
    unzip \
    curl \
    && rm -rf /var/lib/apt/lists/*

# Clone and compile zsign
RUN git clone https://github.com/zhlynn/zsign.git /tmp/zsign \
    && cd /tmp/zsign \
    && g++ *.cpp common/*.cpp -lcrypto -O3 -o zsign \
    && mv zsign /usr/local/bin/ \
    && rm -rf /tmp/zsign

WORKDIR /app

# Install app dependencies
COPY package*.json ./
RUN npm install --production

# Copy source code
COPY . .

# Expose Railway PORT
EXPOSE 3000

CMD ["npm", "start"]
