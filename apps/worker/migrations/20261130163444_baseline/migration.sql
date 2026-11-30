-- The first migration. It creates nothing: it fixes the folder layout and
-- starts D1's record of applied migrations, so that the path from drizzle-kit
-- to Wrangler to a deployed database is proven before the first table needs it.
-- The first tables arrive with T0.7 (members) and T0.8 (the authorization layer).
SELECT 1;
