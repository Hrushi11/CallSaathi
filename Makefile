.PHONY: mobile-install mobile-lint mobile-test mobile-check mobile-android

mobile-install:
	cd mobile && npm ci

mobile-lint:
	cd mobile && npx eslint . && npx prettier --check . && npx tsc --noEmit

mobile-test:
	cd mobile && npx jest

mobile-check: mobile-lint mobile-test

mobile-android:
	cd mobile && npx react-native run-android
