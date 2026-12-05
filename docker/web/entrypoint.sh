#!/bin/sh
set -e
# Install the PHP autoloader on first start (the project folder is mounted from the host).
if [ ! -f vendor/autoload.php ]; then
  composer install --no-interaction --no-dev --prefer-dist
fi
exec "$@"
