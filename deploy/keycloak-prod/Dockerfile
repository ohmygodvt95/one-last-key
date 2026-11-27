# Keycloak prebuilt for MySQL, served under /auth, with the production realm and the login theme baked in.
FROM keycloak/keycloak:26.4 AS builder
ENV KC_DB=mysql KC_HEALTH_ENABLED=true KC_HTTP_RELATIVE_PATH=/auth
RUN /opt/keycloak/bin/kc.sh build

FROM keycloak/keycloak:26.4
COPY --from=builder /opt/keycloak/ /opt/keycloak/
COPY themes/ /opt/keycloak/themes/
COPY realm-my-password.json /opt/keycloak/data/import/realm-my-password.json
ENTRYPOINT ["/opt/keycloak/bin/kc.sh"]
CMD ["start", "--optimized", "--import-realm"]
