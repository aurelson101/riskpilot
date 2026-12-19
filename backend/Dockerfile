ARG PHP_IMAGE=php:8.4.29-fpm-alpine3.25
FROM ${PHP_IMAGE} AS base

ARG PHP_BUILD_JOBS=1

RUN php -r 'if (PHP_VERSION_ID < 80429 || PHP_VERSION_ID >= 80500) { fwrite(STDERR, "PHP 8.4.29+ (8.4 branch) required\n"); exit(1); }'

RUN apk add --no-cache fcgi git icu-libs libpq libxml2 libzip oniguruma libldap \
    && apk add --no-cache --virtual .build-deps $PHPIZE_DEPS icu-dev libpq-dev libxml2-dev libzip-dev oniguruma-dev openldap-dev \
    && docker-php-ext-configure ldap \
    && docker-php-ext-install -j"${PHP_BUILD_JOBS}" dom intl ldap mbstring opcache pdo_pgsql zip \
    && pecl install redis \
    && docker-php-ext-enable redis \
    && apk del .build-deps \
    && wget -qO /usr/local/bin/php-fpm-healthcheck https://raw.githubusercontent.com/renatomefi/php-fpm-healthcheck/master/php-fpm-healthcheck \
    && chmod +x /usr/local/bin/php-fpm-healthcheck

COPY --from=composer:2 /usr/bin/composer /usr/bin/composer
WORKDIR /app
COPY composer.json composer.lock symfony.lock* ./

FROM base AS development
ENV APP_ENV=dev
COPY . .
RUN composer install --prefer-dist --no-interaction --no-progress \
    && mkdir -p var/isms-documents \
    && chown -R www-data:www-data var
CMD ["php-fpm", "-F"]

FROM base AS production
ENV APP_ENV=prod APP_DEBUG=0
RUN apk upgrade --no-cache busybox busybox-binsh ssl_client
# Ne pas annoncer la version de PHP dans les réponses (en-tête X-Powered-By).
RUN printf 'expose_php=Off\n' > "$PHP_INI_DIR/conf.d/zz-hardening.ini"
COPY . .
RUN composer install --no-dev --classmap-authoritative --no-interaction --no-progress \
    && chmod -R u=rwX,go=rX . \
    && mkdir -p var/cache var/log var/isms-documents \
    && chown -R www-data:www-data var
USER www-data
CMD ["php-fpm", "-F"]
