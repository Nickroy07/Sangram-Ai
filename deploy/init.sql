-- Only on first initialization of a new PostgreSQL volume.
\getenv app_password APP_DB_PASSWORD
CREATE ROLE sangram LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE PASSWORD :'app_password';
GRANT CONNECT ON DATABASE sangram TO sangram;
GRANT USAGE, CREATE ON SCHEMA public TO sangram;
