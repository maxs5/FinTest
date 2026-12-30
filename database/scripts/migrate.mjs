console.error("Direct DATABASE_URL migrations are disabled. Use pnpm db:qa:bootstrap --confirm-empty-qa after verifying the dedicated QA instance.");
process.exitCode=1
