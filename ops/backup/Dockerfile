# The major version must not be older than the live database's (PostgreSQL 18).
FROM postgres:18-alpine
RUN apk add --no-cache rclone curl
COPY backup.sh /usr/local/bin/urj-backup
RUN chmod 755 /usr/local/bin/urj-backup
# PostgreSQL refuses to start as root, and the job restores each backup to check it.
USER postgres
WORKDIR /tmp
ENTRYPOINT []
CMD ["urj-backup"]
