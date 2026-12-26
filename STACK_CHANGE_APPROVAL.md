# Change request: technology stack

Documentation section 8.2 recommends Next.js, Spring Boot and Spring Security. The contract specifies Ionic React, Supabase (authentication and backend) and PostgreSQL.

**Effect:** PostgreSQL is unchanged. Business rules run in database functions and row-level security instead of a Java API, so the REST endpoints in section 18 are not provided as written. The Cyber Range will still need a separate lab service and hosts.

**Decision:** approve / reject

Client name: ________  Signature: ________  Date: ________
