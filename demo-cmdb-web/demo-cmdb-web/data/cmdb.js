window.CMDB_DATA = {
  "items": [
    {"id": "app-crm", "type": "application", "environment": "prod", "status": "active", "owner": "equipe-ventes", "description": "CRM interne"},
    {"id": "app-crm-stg", "type": "application", "environment": "staging", "status": "active", "owner": "equipe-ventes"},
    {"id": "app-portail-client", "type": "application", "environment": "prod", "status": "active", "owner": "equipe-digital", "description": "Portail client"},
    {"id": "db-crm-prod", "type": "database", "environment": "prod", "status": "active", "owner": "equipe-dba", "description": "Base PostgreSQL du CRM"},
    {"id": "srv-db-01", "type": "server", "environment": "prod", "status": "active", "owner": "equipe-dba", "description": "Serveur de bases de données"},
    {"id": "srv-legacy-01", "type": "server", "environment": "prod", "status": "retired", "owner": "equipe-infra", "description": "Ancien serveur, décommissionné"},
    {"id": "srv-web-01", "type": "server", "environment": "prod", "status": "active", "owner": "equipe-infra", "description": "Serveur web applicatif"},
    {"id": "srv-web-02", "type": "server", "environment": "prod", "status": "active", "owner": "equipe-infra", "description": "Serveur web applicatif (secours)"},
    {"id": "srv-web-stg-01", "type": "server", "environment": "staging", "status": "active", "owner": "equipe-infra"},
    {"id": "svc-auth", "type": "service", "environment": "prod", "status": "active", "owner": "equipe-securite", "description": "Authentification SSO"},
    {"id": "svc-mail", "type": "service", "environment": "prod", "status": "active", "owner": "equipe-infra", "description": "Relais d'envoi d'e-mails"}
  ],
  "relations": [
    {"source": "app-crm-stg", "type": "hosted_on", "target": "srv-web-stg-01"},
    {"source": "app-crm", "type": "connects_to", "target": "svc-mail"},
    {"source": "app-crm", "type": "depends_on", "target": "db-crm-prod"},
    {"source": "app-crm", "type": "depends_on", "target": "svc-auth"},
    {"source": "app-crm", "type": "hosted_on", "target": "srv-web-01"},
    {"source": "app-crm", "type": "hosted_on", "target": "srv-web-02"},
    {"source": "app-portail-client", "type": "connects_to", "target": "app-crm"},
    {"source": "app-portail-client", "type": "depends_on", "target": "svc-auth"},
    {"source": "app-portail-client", "type": "hosted_on", "target": "srv-web-02"},
    {"source": "db-crm-prod", "type": "hosted_on", "target": "srv-db-01"}
  ]
};
