.PHONY: dev tunnel build test lint mobile-install mobile-lint mobile-test mobile-check mobile-start

# Backend: the one Go binary. PKGS keeps Go tools out of mobile/node_modules.
PKGS = ./cmd/... ./internal/... ./migrations/...
dev:
	go run ./cmd/saathi

# A public URL for Exotel to reach this machine. Copy the address it prints
# into .env as PUBLIC_URL.
tunnel:
	cloudflared tunnel --url http://localhost:3000

build:
	go build -o bin/saathi ./cmd/saathi

test:
	go test $(PKGS)

lint:
	go vet $(PKGS) && golangci-lint run $(PKGS)

mobile-install:
	cd mobile && npm ci

mobile-lint:
	cd mobile && npx expo lint && npx prettier --check . && npx tsc --noEmit

mobile-test:
	cd mobile && npx jest

mobile-check: mobile-lint mobile-test

# Starts the dev server and prints a QR code to open in Expo Go.
mobile-start:
	cd mobile && npx expo start
