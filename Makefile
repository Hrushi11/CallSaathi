.PHONY: mobile-install mobile-lint mobile-test mobile-check mobile-start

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
