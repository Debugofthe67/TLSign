FROM node:20-slim

# Install system dependencies
RUN apt-get update && apt-get install -y \
    curl \
    unzip \
    libssl-dev \
    && rm -rf /var/lib/apt/lists/*

# Download pre-compiled zsign v1.1.1 binary
RUN curl -L https://github.com/zhlynn/zsign/releases/download/v1.1.1/zsign-linux-x86_64.tar.gz -o /tmp/zsign.tar.gz \
    && tar -xzf /tmp/zsign.tar.gz -C /usr/local/bin/ \
    && chmod +x /usr/local/bin/zsign \
    && rm /tmp/zsign.tar.gz

WORKDIR /app

# Copy full repository content into container
COPY . .

# Detect if package.json is in a subfolder and move files up to /app
RUN if [ ! -f package.json ]; then \
      FOUND=$(find . -maxdepth 3 -name "package.json" -not -path "*/node_modules/*" | head -n 1); \
      if [ -n "$FOUND" ]; then \
        DIR=$(dirname "$FOUND"); \
        echo "--> Auto-detected package.json in subfolder: $DIR. Moving files to /app..."; \
        cp -r "$DIR"/* . ; \
      fi \
    fi

# Verify package.json is now present before npm runs
RUN if [ ! -f package.json ]; then \
      echo "ERROR: package.json missing! Check if it is committed to Git." && exit 1; \
    fi

# Install dependencies
RUN npm install --omit=dev

EXPOSE 3000

CMD ["node", "server.js"]
