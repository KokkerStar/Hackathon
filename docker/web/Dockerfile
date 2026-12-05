FROM php:8.3-apache

# PHP extensions (mbstring is already built in) + Apache config for docroot public/
RUN docker-php-ext-install pdo_mysql \
 && a2enmod rewrite \
 && sed -ri 's#/var/www/html#/var/www/html/public#g' /etc/apache2/sites-available/*.conf \
 && printf '<Directory /var/www/html/public>\n    AllowOverride All\n</Directory>\n' > /etc/apache2/conf-enabled/swapit.conf

# Composer for installing the PHP autoloader inside the container
COPY --from=composer:2 /usr/bin/composer /usr/bin/composer
COPY docker/web/entrypoint.sh /usr/local/bin/swapit-entrypoint
RUN chmod +x /usr/local/bin/swapit-entrypoint

WORKDIR /var/www/html
ENTRYPOINT ["swapit-entrypoint"]
CMD ["apache2-foreground"]
